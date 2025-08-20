import io
import json
import os
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from .models import Entity, AnalysisResponse, RedactRequest
from .document_utils import process_pdf, process_docx, map_ner_results
from fastapi import FastAPI
from transformers import pipeline
from docx import Document
import fitz

router = APIRouter()

model_cache = {}

@router.on_event("startup")
def load_model():
    model_id = "abishekcodes/pii_model"
    model_cache["ner_pipeline"] = pipeline("ner", model=model_id, aggregation_strategy="max")

@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_document(file: UploadFile = File(...)):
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
    entities = map_ner_results(ner_results, char_map, Entity)
    return AnalysisResponse(filename=file.filename, entities=entities)

@router.post("/redact")
async def redact_document(file: UploadFile = File(...), entities_to_redact_json: str = Form(...)):
    import logging
    try:
        entities_data = json.loads(entities_to_redact_json)
    except (json.JSONDecodeError, TypeError) as e:
        logging.error(f"JSON decode error: {e}. Received: {entities_to_redact_json}")
        raise HTTPException(status_code=400, detail="Invalid JSON format for entities.")
    if not isinstance(entities_data, list):
        logging.error(f"entities_to_redact_json is not a list: {entities_data}")
        raise HTTPException(status_code=422, detail="entities_to_redact_json must be a list of entities.")
    try:
        request_data = RedactRequest(entities_to_redact=entities_data)
    except Exception as e:
        logging.error(f"RedactRequest validation error: {e}. Data: {entities_data}")
        raise HTTPException(status_code=422, detail=f"RedactRequest validation error: {str(e)}")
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
