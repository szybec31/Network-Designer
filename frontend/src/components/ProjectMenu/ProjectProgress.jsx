import { useTranslation } from "react-i18next";
import { PROJECT_STAGES } from "./menuConfig";
import "./ProjectProgress.css";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ALL_STEPS = PROJECT_STAGES.flatMap((stage) => stage.steps);

// Całkowity postęp projektu: odsetek modułów oznaczonych jako wykonane.
const ProjectProgress = ({ completed = [] }) => {
  const { t } = useTranslation();
  const done = ALL_STEPS.filter((step) => completed.includes(step)).length;
  const percent = ALL_STEPS.length ? Math.round((done / ALL_STEPS.length) * 100) : 0;

  return (
    <div className={`project-progress ${percent === 100 ? "complete" : ""}`}>
      <svg viewBox="0 0 128 128" className="ring" role="img" aria-label={`${t("menu:Project_progress")}: ${percent}%`}>
        <defs>
          <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--accent)" }} />
            <stop offset="100%" style={{ stopColor: "var(--secondary)" }} />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx="64" cy="64" r={RADIUS} />
        <circle
          className="ring-value"
          cx="64"
          cy="64"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          transform="rotate(-90 64 64)"
        />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="ring-text">
          {percent}%
        </text>
      </svg>
      <div className="progress-caption">
        <strong>{t("menu:Project_progress")}</strong>
        <span className="muted">{t("menu:steps_done", { done, total: ALL_STEPS.length })}</span>
      </div>
    </div>
  );
};

export default ProjectProgress;
