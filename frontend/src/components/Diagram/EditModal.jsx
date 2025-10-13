// src/components/EditModal.jsx
import React, { useEffect, useState } from "react";

const EditModal = ({ item, onSave, onCancel }) => {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (!item) return;
    // prefijuj wartość zależnie od typu
    if (item.type === "device") setValue(item.name || "");
    else if (item.type === "zone") setValue(item.name || "");
    else if (item.type === "note") setValue(item.text || "");
  }, [item]);

  if (!item) return null;

  const title =
    item.type === "device" ? "Edycja urządzenia" :
    item.type === "zone" ? "Edycja strefy" :
    item.type === "note" ? "Edycja notatki" : "Edycja";

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: "white",
          padding: "20px",
          borderRadius: "8px",
          minWidth: "320px",
          textAlign: "center",
          boxShadow: "0 4px 10px rgba(0,0,0,0.3)",
        }}
      >
        <h3>{title}</h3>

        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          style={{
            width: "90%",
            padding: "8px",
            fontSize: "14px",
            marginBottom: "12px",
          }}
        />

        <div>
          <button
            onClick={() => onCancel && onCancel()}
            style={{
              padding: "6px 12px",
              marginRight: "10px",
              backgroundColor: "#f44336",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Anuluj
          </button>
          <button
            onClick={() => onSave && onSave(item, value)}
            style={{
              padding: "6px 12px",
              backgroundColor: "#4CAF50",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Zapisz
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditModal;
