import io
import json
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import List, Dict

# Document processing libraries
import fitz  # PyMuPDF
from docx import Document
from docx.text.paragraph import Paragraph
from docx.text.run import Run

# ML Model libraries
from transformers import pipeline

# --- Application Setup ---

app = FastAPI(
    title="Automated Document Redaction Service",
    description="A professional API to detect and redact PII from PDF and DOCX documents.",
    version="2.0.0",
)

from fastapi.middleware.cors import CORSMiddleware

# ... after app = FastAPI(...)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

model_cache = {}

# --- Pydantic Models for API Data Structure ---

class Entity(BaseModel):
    text: str
    label: str
    location: List[Dict] = Field(..., description="Location data for each word in the entity.")
    # Example for PDF: [{"page": 0, "bbox": [x0, y0, x1, y1]}]
    # Example for DOCX: [{"p_idx": 5, "r_idx": 2}]

class AnalysisResponse(BaseModel):
    filename: str
    entities: List[Entity]

class RedactRequest(BaseModel):
    entities_to_redact: List[Entity]

# --- Model Loading (at startup) ---

@app.on_event("startup")
def load_model():
    """Load the NER model into memory at application startup for performance."""
    print("Loading NER model...")
    model_id = "abishekcodes/distil-new-ner"
    model_cache["ner_pipeline"] = pipeline("ner", model=model_id, aggregation_strategy="max")
    print("NER model loaded successfully.")

# --- Helper Functions for Document Processing ---

def process_pdf(file_stream: io.BytesIO):
    """Extracts text and builds a detailed character-to-word map for a PDF."""
    doc = fitz.open(stream=file_stream, filetype="pdf")
    full_text = ""
    char_map = []
    for page_num, page in enumerate(doc):
        words = page.get_text("words")
        for word in words:
            x0, y0, x1, y1, word_text = word[:5]
            location_info = {"page": page_num, "bbox": [x0, y0, x1, y1]}
            # Map each character in the word to its location
            for char in word_text:
                char_map.append(location_info)
            char_map.extend([None] * len(" ")) # Account for spaces
            full_text += word_text + " "
    doc.close()
    return full_text.strip(), char_map

def process_pdf(file_stream: io.BytesIO):
    """Extracts text and builds a detailed character-to-word map for a PDF."""
    doc = fitz.open(stream=file_stream, filetype="pdf")
    full_text = ""
    char_map = []
    for page_num, page in enumerate(doc):
        words = page.get_text("words")
        for word in words:
            x0, y0, x1, y1, word_text = word[:5]
            
            location_info = {"page": page_num, "bbox": (x0, y0, x1, y1)}
            
            for char in word_text:
                char_map.append(location_info)
            char_map.extend([None] * len(" ")) # Account for spaces
            full_text += word_text + " "
    doc.close()
    return full_text.strip(), char_map

def map_ner_results(ner_results, char_map):
    """Maps NER character indices to the detailed locations from the char_map."""
    entities = []
    for result in ner_results:
        start, end = result['start'], result['end']
        
        # Collect all unique locations for the characters in the entity
        unique_locations = {}
        for i in range(start, end):
            if i < len(char_map) and char_map[i]:
                loc_tuple = tuple(sorted(char_map[i].items()))
                if loc_tuple not in unique_locations:
                    unique_locations[loc_tuple] = char_map[i]

        if unique_locations:
            entities.append(Entity(
                text=result['word'],
                label=result['entity_group'],
                location=list(unique_locations.values())
            ))
    return entities


def process_docx(file_stream: io.BytesIO):
    """Extract text and build a character-to-location map for a DOCX.

    The returned full_text is a string concatenation of paragraph texts separated
    by newlines. The char_map is a list where each index corresponds to the
    character at the same index in full_text. Characters that don't have a
    meaningful location (spaces/newlines) are represented by None.
    """
    doc = Document(file_stream)
    full_text_parts = []
    char_map = []

    for p_idx, para in enumerate(doc.paragraphs):
        para_parts = []
        for r_idx, run in enumerate(para.runs):
            run_text = run.text or ""
            if not run_text:
                continue
            # Location for each character in this run
            loc = {"p_idx": p_idx, "r_idx": r_idx}
            for _ in run_text:
                char_map.append(loc)
            # We add a single space between runs when building the text
            para_parts.append(run_text)
            char_map.append(None)  # space between runs

        if para_parts:
            paragraph_text = " ".join(para_parts)
            full_text_parts.append(paragraph_text)
            char_map.append(None)

    full_text = "\n".join(full_text_parts).strip()
    # Trim any trailing char_map entries that don't correspond to characters
    if len(char_map) > len(full_text):
        char_map = char_map[:len(full_text)]

    return full_text, char_map

# --- API Endpoints ---

@app.post("/analyze", response_model=AnalysisResponse)
async def analyze_document(file: UploadFile = File(...)):
    """Analyzes a PDF or DOCX to find PII entities and their precise locations."""
    file_content = await file.read()
    file_stream = io.BytesIO(file_content)
    
    if file.filename.endswith(".pdf"):
        full_text, char_map = process_pdf(file_stream)
    elif file.filename.endswith(".docx"):
        full_text, char_map = process_docx(file_stream)
    else:
        raise HTTPException(status_code=415, detail="Unsupported file type. Please upload a .pdf or .docx file.")

    if not full_text.strip():
        return AnalysisResponse(filename=file.filename, entities=[])

    ner_results = model_cache["ner_pipeline"](full_text)
    entities = map_ner_results(ner_results, char_map)
    return AnalysisResponse(filename=file.filename, entities=entities)

@app.post("/redact")
async def redact_document(file: UploadFile = File(...), entities_to_redact_json: str = Form(...)):
    """Securely redacts a document based on the provided list of entity locations."""
    try:
        request_data = RedactRequest(entities_to_redact=json.loads(entities_to_redact_json))
    except (json.JSONDecodeError, TypeError):
        raise HTTPException(status_code=400, detail="Invalid JSON format for entities.")
    
    file_content = await file.read()
    file_stream = io.BytesIO(file_content)
    output_buffer = io.BytesIO()

    if file.filename.endswith(".pdf"):
        doc = fitz.open(stream=file_stream, filetype="pdf")
        for entity in request_data.entities_to_redact:
            for loc in entity.location:
                page = doc[loc['page']]
                page.add_redact_annot(loc['bbox'], fill=(0, 0, 0))
        doc.apply_redactions()
        doc.save(output_buffer)
        doc.close()
        media_type = "application/pdf"
        
    elif file.filename.endswith(".docx"):
        doc = Document(file_stream)
        redacted_runs = set()
        for entity in request_data.entities_to_redact:
            for loc in entity.location:
                p_idx, r_idx = loc['p_idx'], loc['r_idx']
                # Create a unique identifier for the run to avoid redacting it multiple times
                run_id = (p_idx, r_idx)
                if run_id not in redacted_runs:
                    run_to_redact = doc.paragraphs[p_idx].runs[r_idx]
                    # Replace text with block characters of the same length
                    run_to_redact.text = '█' * len(run_to_redact.text)
                    redacted_runs.add(run_id)
        doc.save(output_buffer)
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    else:
        raise HTTPException(status_code=415, detail="Unsupported file type.")
        
    output_buffer.seek(0)
    return StreamingResponse(
        output_buffer,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename=redacted_{file.filename}"}
    )