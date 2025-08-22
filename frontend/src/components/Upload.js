import React, { useState, useCallback } from 'react';

const Upload = ({ onFileSelect, onAnalyze }) => {
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState('');

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      onFileSelect(file);
      setFileName(file.name);
    }
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      onFileSelect(file);
      setFileName(file.name);
    }
  }, [onFileSelect]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  return (
    <div>
      <div
        className={`upload-area ${dragOver ? 'dragover' : ''}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <p>{fileName || 'Drag & drop PDF or DOCX file here'}</p>
        <p>or</p>
        <label htmlFor="fileInput" className="file-label">
          Select File
        </label>
        <input
          type="file"
          id="fileInput"
          accept=".pdf,.docx"
          hidden
          onChange={handleFileChange}
        />
      </div>
      <button onClick={onAnalyze} className="action-btn" disabled={!fileName}>
        Analyze Document
      </button>
    </div>
  );
};

export default Upload;