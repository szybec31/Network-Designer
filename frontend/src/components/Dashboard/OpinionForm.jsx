import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { notify } from "../../ui/notify";

// Ocena w gwiazdkach -> etykieta wydźwięku podana przez użytkownika
const ratingToLabel = (rating) => {
  if (rating <= 2) return "negative";
  if (rating === 3) return "neutral";
  return "positive";
};

const OpinionForm = () => {
  const { t, i18n } = useTranslation();
  const notifyError = useApiNotify();
  const [opinion, setOpinion] = useState("");
  const [rating, setRating] = useState(0);

  const submitOpinion = async (e) => {
    e.preventDefault();
    if (rating === 0) {
      notify.warning(t("dashboard:stars"));
      return;
    }

    try {
      const saved = await api.post("/api/opinions/", {
        opinion,
        ui_lang: i18n.resolvedLanguage,
        user_label: ratingToLabel(rating),
      });
      // wynik modelu NLP pokazywany na czas rozwijania modułu opinii
      notify.success(`${t("dashboard:success_message")}\n${t("dashboard:prediction", { label: saved.prediction, lang: saved.lang })}`);
      setOpinion("");
      setRating(0);
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <section className="card opinion-card">
      <h2>{t("dashboard:opinion_title")}</h2>
      <form onSubmit={submitOpinion} className="opinion-form">
        <div className="field">
          <label htmlFor="opinion">{t("dashboard:opinion_label")}</label>
          <textarea
            id="opinion"
            name="opinion"
            value={opinion}
            onChange={(e) => setOpinion(e.target.value)}
            rows={4}
            maxLength={500}
            required
          />
        </div>

        <div className="opinion-footer">
          <div className="stars" role="radiogroup">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={star === rating}
                aria-label={`${star}/5`}
                className={`star ${star <= rating ? "active" : ""}`}
                onClick={() => setRating(star)}
              >
                ★
              </button>
            ))}
          </div>
          <button type="submit" className="btn-primary">{t("dashboard:submit_btn")}</button>
        </div>
      </form>
    </section>
  );
};

export default OpinionForm;
