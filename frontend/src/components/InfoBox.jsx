// InfoBox.jsx
import React from 'react';

const InfoBox = ({ children }) => {
  return (
    <div style={{
      backgroundColor: '#e3f2fd',
      borderLeft: '4px solid #2196f3',
      padding: '1rem',
      marginBottom: '1.5rem',
      borderRadius: '4px',
      textAlign:'center',
      margin: '0 auto',
      width: '95%',
      maxWidth: '1000px'
    }}>
      <p style={{ margin: 0, fontSize: '16px' }}>{children}</p>
    </div>
  );
};
export default InfoBox;