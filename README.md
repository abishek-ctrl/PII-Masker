# PII Masker for Documents

A Web Application to detect and redact Personally Identifiable Information (PII) from PDF and DOCX documents using a DistilBERT-based NER model.
Check out the application @ **https://pii-masker.onrender.com/**

## Features
- Upload PDF or DOCX files for PII detection
- Redact detected PII in documents
- React frontend for file upload and download of redacted docs.

## Project Structure
- `main.py`: FastAPI app entry point
- `app/models.py`: Pydantic models
- `app/document_utils.py`: Document processing utilities
- `app/api.py`: API endpoints
- `frontend/`: Static frontend files

## Requirements
- Python 3.9+
- pip install -r requirements.txt (FastAPI, transformers, PyMuPDF, python-docx, etc.)

## Usage
1. Start the server:
   ```sh
   python main.py
   ```
2. Then go the frontend folder, and then:
   ```sh
   npm start
   ```

## Update
- Simple frontend added for file upload and download.
- ReactJS frontend added and modified with preview and download buttons as well.
- DistilBERT retrained with ID based extractions as well.
- Deployment done on Render.
