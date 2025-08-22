import React, { useState, useEffect } from 'react';

const Results = ({ entities, onRedact, originalFileUrl, redactedFileUrl, fileName, isLoading, onReset }) => {
    const [selectedEntities, setSelectedEntities] = useState([]);
    const [activeTab, setActiveTab] = useState('original');

    useEffect(() => {
        setSelectedEntities(entities);
    }, [entities]);

    useEffect(() => {
        if (redactedFileUrl) {
            setActiveTab('redacted');
        }
    }, [redactedFileUrl]);

    const handleCheckboxChange = (entity) => {
        setSelectedEntities(prev =>
            prev.some(e => e.text === entity.text && e.label === entity.label)
                ? prev.filter(e => e.text !== entity.text || e.label !== entity.label)
                : [...prev, entity]
        );
    };

    const handleRedactClick = () => {
        onRedact(selectedEntities);
    };

    const handleDownload = () => {
        const a = document.createElement('a');
        a.href = redactedFileUrl;
        a.download = `redacted_${fileName}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    return (
        <div className="results-grid">
            <div className="preview-section">
                <div className="preview-tabs">
                    <button
                        className={`tab-btn ${activeTab === 'original' ? 'active' : ''}`}
                        onClick={() => setActiveTab('original')}
                    >
                        Original
                    </button>
                    <button
                        className={`tab-btn ${activeTab === 'redacted' ? 'active' : ''}`}
                        onClick={() => setActiveTab('redacted')}
                        disabled={!redactedFileUrl}
                    >
                        Redacted
                    </button>
                </div>
                <div className="preview-content">
                    {activeTab === 'original' && (
                        <div className="preview-pane">
                            <iframe src={originalFileUrl} title="Original Document Preview"></iframe>
                        </div>
                    )}
                    {activeTab === 'redacted' && redactedFileUrl && (
                        <div className="preview-pane">
                            <iframe src={redactedFileUrl} title="Redacted Document Preview"></iframe>
                        </div>
                    )}
                </div>
            </div>
            <div className="entities-section">
                <h2>Detected PII Entities</h2>
                <div className="entities-list">
                    {entities.length > 0 ? (
                        entities.map((entity, index) => (
                            <div key={index} className="entity-item">
                                <input
                                    type="checkbox"
                                    className="entity-checkbox"
                                    id={`entity-${index}`}
                                    checked={selectedEntities.some(e => e.text === entity.text && e.label === entity.label)}
                                    onChange={() => handleCheckboxChange(entity)}
                                />
                                <label htmlFor={`entity-${index}`} className="entity-content">
                                    <span className="entity-label">{entity.label}</span>
                                    <span>{entity.text}</span>
                                </label>
                            </div>
                        ))
                    ) : (
                        <p>No PII entities were detected.</p>
                    )}
                </div>
                <button
                    onClick={handleRedactClick}
                    className="action-btn"
                    disabled={selectedEntities.length === 0 || isLoading}
                >
                    {isLoading ? 'Redacting...' : 'Redact Selected'}
                </button>
                {redactedFileUrl && (
                    <>
                        <button onClick={handleDownload} className="action-btn" disabled={isLoading}>
                            Download Redacted File
                        </button>
                        <button onClick={onReset} className="action-btn" disabled={isLoading}>
                           Upload Another Document
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

export default Results;