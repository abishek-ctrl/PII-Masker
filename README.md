# PII Masker for Docs

A Web Application to detect and redact Personally Identifiable Information (PII) from PDF and DOCX documents using a BERT-based NER model.

## Features
- Upload PDF or DOCX files for PII detection
- Redact detected PII in documents
- Simple frontend for file upload and download

## Project Structure
- `main.py`: FastAPI app entry point
- `app/models.py`: Pydantic models
- `app/document_utils.py`: Document processing utilities
- `app/api.py`: API endpoints
- `frontend/`: Static frontend files

## Requirements
- Python 3.8+
- pip install -r requirements.txt (FastAPI, transformers, PyMuPDF, python-docx, etc.)

## Usage
1. Start the server:
   ```sh
   python main.py
   ```
2. Open your browser at `http://localhost:8000/` for the frontend.

## Update
- Simple frontend added for file upload and download.
