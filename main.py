import os
from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from app.api import router as api_router
from app.models import Entity, AnalysisResponse, RedactRequest
import io

app = FastAPI(
    title="Document Redaction Thru BERT",
    description="API to detect and redact PII from PDF and DOCX documents.",
    version="1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

frontend_path = os.path.join(os.path.dirname(__file__), "frontend")
if os.path.exists(frontend_path):
    app.mount("/static", StaticFiles(directory=frontend_path), name="static")

    @app.get("/", include_in_schema=False)
    async def serve_index():
        return FileResponse(os.path.join(frontend_path, "index.html"))

app.include_router(api_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
@app.on_event("startup")
def load_model():
    print("Loading NER model...")
    model_id = "abishekcodes/pii_model"
    model_cache["ner_pipeline"] = pipeline("ner", model=model_id, aggregation_strategy="max")
    print("NER model loaded successfully.")

def process_pdf(file_stream: io.BytesIO):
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
            char_map.extend([None] * len(" "))
            full_text += word_text + " "
    doc.close()
    return full_text.strip(), char_map

def process_docx(file_stream: io.BytesIO):
    doc = Document(file_stream)
    full_text = ""
    char_map = []
    for p_idx, para in enumerate(doc.paragraphs):
        for r_idx, run in enumerate(para.runs):
            location_info = {"p_idx": p_idx, "r_idx": r_idx}
            for _ in run.text:
                char_map.append(location_info)
            full_text += run.text
        char_map.append(None)
        full_text += "\n"
    return full_text.strip(), char_map

def map_ner_results(ner_results, char_map):
    entities = []
    for result in ner_results:
        start, end = result['start'], result['end']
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
        
        for page in doc:
            page.apply_redactions()
        
        doc.save(output_buffer)
        doc.close()
        media_type = "application/pdf"
        
    elif file.filename.endswith(".docx"):
        doc = Document(file_stream)
        redacted_runs = set()
        for entity in request_data.entities_to_redact:
            for loc in entity.location:
                p_idx, r_idx = loc['p_idx'], loc['r_idx']
                run_id = (p_idx, r_idx)
                if run_id not in redacted_runs and p_idx < len(doc.paragraphs) and r_idx < len(doc.paragraphs[p_idx].runs):
                    run_to_redact = doc.paragraphs[p_idx].runs[r_idx]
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

frontend_path = os.path.join(os.path.dirname(__file__), "frontend")
if os.path.exists(frontend_path):
    app.mount("/static", StaticFiles(directory=frontend_path), name="static")

    @app.get("/", include_in_schema=False)
    async def serve_index():
        return FileResponse(os.path.join(frontend_path, "index.html"))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)