import React from "react";
import "./InfoBox.css";

const InfoBox = ({ isOpen, onClose, title, children }) => {
  return (
    <>
      {isOpen && <div className="info-overlay" onClick={onClose} />}

      <aside className={`info-panel ${isOpen ? "open" : ""}`}>
        <div className="info-header">
          <h3>{title}</h3>
          <button className="btn-ghost btn-icon" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="info-content">
          {children}
        </div>
      </aside>
    </>
  );
};

export default InfoBox;