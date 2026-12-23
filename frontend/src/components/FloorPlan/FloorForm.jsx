import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { mediaUrl } from "../../api/client";
import { notify } from "../../ui/notify";
import { levelLabel } from "./buildingsModel";

const ACCEPTED = ["image/png", "image/jpeg"];
const MAX_MB = 15;

// Okno dodawania lub edycji piętra: nazwa, kondygnacja i obraz planu (przy edycji opcjonalny).
const FloorForm = ({ initial, isNew, buildingName, onSave, onClose }) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState(initial.title ?? "");
  const [level, setLevel] = useState(String(initial.level ?? 0));
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(initial.image ? mediaUrl(initial.image) : null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  // podgląd wybranego pliku
  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickFile = (candidate) => {
    if (!candidate) return;
    if (!ACCEPTED.includes(candidate.type)) {
      notify.warning(t("floorplan:image_type"));
      return;
    }
    if (candidate.size > MAX_MB * 1024 * 1024) {
      notify.warning(t("floorplan:image_size", { mb: MAX_MB }));
      return;
    }
    setFile(candidate);
    // nazwa pliku jako podpowiedź nazwy piętra
    if (!title.trim()) setTitle(candidate.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      notify.warning(t("floorplan:floorTitleRequired"));
      return;
    }
    if (isNew && !file) {
      notify.warning(t("floorplan:floorImageRequired"));
      return;
    }
    const levelNumber = parseInt(level, 10);
    setSaving(true);
    try {
      await onSave({ title: title.trim(), level: Number.isFinite(levelNumber) ? levelNumber : 0, image: file });
    } finally {
      setSaving(false);
    }
  };

  const levelNumber = parseInt(level, 10);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal floor-form" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <button type="button" className="btn-ghost btn-icon modal-close" onClick={onClose} aria-label={t("common:close")}>
          ✕
        </button>
        <h3>{isNew ? t("floorplan:add_floor_title", { building: buildingName }) : t("floorplan:edit_floor_title")}</h3>

        <div
          className={`plan-drop ${dragging ? "dragging" : ""} ${preview ? "has-image" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        >
          {preview ? <img src={preview} alt="" /> : <span className="plan-drop-icon">⤒</span>}
          <span className="plan-drop-text">
            {preview ? t("floorplan:image_change") : t("floorplan:image_drop")}
          </span>
          <span className="muted plan-drop-hint">{t("floorplan:image_hint", { mb: MAX_MB })}</span>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(",")}
            hidden
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </div>
        {!isNew && file && <p className="field-hint floor-form-note">{t("floorplan:image_replace_note")}</p>}

        <div className="floor-form-fields">
          <div className="field">
            <label htmlFor="floor-title">{t("floorplan:floor_name")}</label>
            <input id="floor-title" value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder={t("floorplan:floorPlaceholder")} maxLength={150} autoFocus />
          </div>
          <div className="field floor-level-field">
            <label htmlFor="floor-level">{t("floorplan:floor_level")}</label>
            <input id="floor-level" type="number" step="1" min="-10" max="200" value={level}
              onChange={(e) => setLevel(e.target.value)} />
            <span className="field-hint">{Number.isFinite(levelNumber) ? levelLabel(levelNumber, t) : ""}</span>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>{t("common:cancel")}</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {isNew ? t("floorplan:addFloorBtn") : t("common:save")}
          </button>
        </div>
      </form>
    </div>
  );
};

export default FloorForm;
