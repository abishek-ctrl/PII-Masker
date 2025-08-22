import React from 'react';

const ErrorMessage = ({ message }) => {
  return (
    <div className="error-container">
      <div className="error-message">{message}</div>
    </div>
  );
};

export default ErrorMessage;