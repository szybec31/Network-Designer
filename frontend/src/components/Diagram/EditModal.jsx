// src/components/EditModal.jsx
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const EditModal = ({ item, onSave, onCancel }) => {
  const [value, setValue] = useState("");
  const { t } = useTranslation("common","diagram");

  useEffect(() => {
    if (!item) return;
    // prefijuj wartość zależnie od typu
    if (item.type === "device") setValue(item.name || "");
    else if (item.type === "zone") setValue(item.name || "");
    else if (item.type === "note") setValue(item.text || "");
  }, [item]);

  if (!item) return null;

  const title =
    item.type === "device" ? t("diagram:device_edit") :
    item.type === "zone" ? t("diagram:zone_edit") :
    item.type === "note" ? t("diagram:note_edit") : "Edycja";

  // Ustaw maksymalną długość w zależności od typu
  let maxLength;
  let typeLabel;

  switch(item.type) {
    case "device":
      maxLength = 9;
      typeLabel = t("diagram:device_header");
      break;
    case "zone":
      maxLength = 50;
      typeLabel = t("diagram:zone_header");
      break;
    case "note":
      maxLength = 50;
      typeLabel = t("diagram:note_label");
      break;
    default:
      maxLength = undefined;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave && onSave(item, value);
  };

  return (
    <div className="modal-backdrop" onClick={() => onCancel && onCancel()}>
      <form className="modal edit-modal" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>

        <div className="field">
          <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} maxLength={maxLength} />
          {maxLength && (
            <div className={`field-hint ${value.length >= maxLength ? "limit" : ""}`}>
              {value.length}/{maxLength}
            </div>
          )}
        </div>

        <div className="actions">
          <button type="button" className="btn-ghost" onClick={() => onCancel && onCancel()}>
            {t("common:cancel")}
          </button>
          <button type="submit" className="btn-primary">
            {t("common:save")}
          </button>
        </div>
      </form>
    </div>
  );
};

export default EditModal;