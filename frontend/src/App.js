import React, { useState } from 'react';
import axios from 'axios';
import './App.css';

// Components
import Upload from './components/Upload';
import Results from './components/Results';
import Loader from './components/Loader';
import ErrorMessage from './components/ErrorMessage';

function App() {
  const [file, setFile] = useState(null);
  const [entities, setEntities] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [originalFileUrl, setOriginalFileUrl] = useState('');
  const [redactedFileUrl, setRedactedFileUrl] = useState('');
  const [analysisPerformed, setAnalysisPerformed] = useState(false);


  const handleFileSelect = (selectedFile) => {
    setFile(selectedFile);
    setEntities([]);
    setAnalysisPerformed(false);
    setRedactedFileUrl('');
    if (originalFileUrl) {
      URL.revokeObjectURL(originalFileUrl);
    }
    setOriginalFileUrl(URL.createObjectURL(selectedFile));
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError('Please select a file to analyze.');
      return;
    }

    setIsLoading(true);
    setError('');
    setAnalysisPerformed(false);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await axios.post('/analyze', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setEntities(response.data.entities);
      setAnalysisPerformed(true);
    } catch (err) {
      setError(err.response?.data?.detail || 'An error occurred during analysis.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRedact = async (selectedEntities) => {
    if (!file || selectedEntities.length === 0) {
      setError('Please select at least one entity to redact.');
      return;
    }

    setIsLoading(true);
    setError('');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('entities_to_redact_json', JSON.stringify(selectedEntities));


    try {
      const response = await axios.post('/redact', formData, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: response.headers['content-type'] });
      if (redactedFileUrl) {
          URL.revokeObjectURL(redactedFileUrl);
      }
      setRedactedFileUrl(URL.createObjectURL(blob));

    } catch (err) {
      setError(err.response?.data?.detail || 'An error occurred during redaction.');
    } finally {
      setIsLoading(false);
    }
  };

  // Add this new function
  const handleReset = () => {
    setFile(null);
    setEntities([]);
    setError('');
    setOriginalFileUrl('');
    setRedactedFileUrl('');
    setAnalysisPerformed(false);
  };


  return (
    <div className="container">
      <header className="header">
        <div className="logo-circle">🔒</div>
        <h1>PII Redactor</h1>
        <p className="subtitle">Securely analyze, preview, and redact sensitive information from your documents.</p>
      </header>

      {isLoading ? (
        <Loader />
      ) : error ? (
        <ErrorMessage message={error} />
      ) : null}


      {!analysisPerformed ? (
        <Upload onFileSelect={handleFileSelect} onAnalyze={handleAnalyze} />
      ) : (
        <Results
          entities={entities}
          onRedact={handleRedact}
          originalFileUrl={originalFileUrl}
          redactedFileUrl={redactedFileUrl}
          fileName={file.name}
          isLoading={isLoading}
          onReset={handleReset}
        />
      )}
    </div>
  );
}

export default App;