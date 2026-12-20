import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import "./Info.css";

// Przewodnik: kroki projektowania sieci w aplikacji (treść w locales/<język>/info.json).
const Info = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const steps = t("info:steps", { returnObjects: true });

  return (
    <PageLayout backTo={`/project/${id}`}>
      <main className="main-content">
        <div className="guide">
          <header className="guide-intro">
            <h1>{t("info:title")}</h1>
            <p className="muted">{t("info:intro")}</p>
          </header>

          {Array.isArray(steps) &&
            steps.map((step, index) => (
              <section key={step.title} className="card guide-step">
                <h2>
                  <span className="step-number">{index + 1}</span>
                  {step.title.replace(/^\d+\.\s*/, "")}
                </h2>
                <div className="text">
                  {step.paragraphs.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                  {step.link && (
                    <a target="_blank" rel="noopener noreferrer" href={step.link}>
                      {t("info:netacad_link")}
                    </a>
                  )}
                  {step.figures.map((figure) => (
                    <figure key={figure.src}>
                      <img src={figure.src} alt={figure.caption} />
                      <figcaption>{figure.caption}</figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            ))}
        </div>
      </main>
    </PageLayout>
  );
};

export default Info;
