import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api } from "../../api/client";
import { useApiError } from "../../hooks/useApiError";
import "./Ai.css";

const MAX_MESSAGE_LENGTH = 500;

const Ai = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const handleError = useApiError();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sendTopology, setSendTopology] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    api.get(`/api/projects/${id}/ai/`)
      .then(setMessages)
      .catch((err) => setError(handleError(err)));
  }, [id, handleError]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const addMessage = (role, content) => setMessages((prev) => [...prev, { role, content }]);

  const handleSend = async () => {
    const message = input.trim();
    if (!message || isLoading) return;

    addMessage("user", message);
    setInput("");
    setError(null);
    setIsLoading(true);

    try {
      const body = { message };
      if (sendTopology) {
        const topology = await api.get(`/api/projects/${id}/topology/`);
        if (Object.keys(topology).length > 0) {
          body.topology = topology;
          addMessage("system", t("ai:topologyAttached"));
        }
      }

      const { reply } = await api.post(`/api/projects/${id}/ai/`, body);
      addMessage("assistant", reply);
    } catch (err) {
      const errorText = handleError(err);
      if (errorText) {
        setError(errorText);
        addMessage("assistant", t("ai:connectionError"));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <PageLayout backTo={`/project/${id}`} info={["ai:info_p1", "ai:info_p2", "ai:info_p3"]}>
      <main className="main-content">
        <div className="card chat-card">
          <div className="chat-header">
            <span className="chat-avatar" aria-hidden="true">AI</span>
            <h2>{t("ai:assistant")}</h2>
          </div>

          <div className="chat-box">
            {messages.length === 0 && (
              <div className="welcome-message">
                <p>{t("ai:welcomeMessage")}</p>
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`msg ${msg.role}`}>
                <div className="bubble">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="msg assistant">
                <div className="bubble loading-bubble">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <div className="chat-composer">
            <div className="input-row">
              <input
                value={input}
                maxLength={MAX_MESSAGE_LENGTH}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t("ai:placeholder")}
                disabled={isLoading}
              />
              <button className="btn-primary" onClick={handleSend} disabled={!input.trim() || isLoading}>
                {isLoading ? t("ai:sending") : t("ai:send")}
              </button>
            </div>

            <label className="check">
              <input
                type="checkbox"
                checked={sendTopology}
                onChange={(e) => setSendTopology(e.target.checked)}
                disabled={isLoading}
              />
              {t("ai:checkbox")}
            </label>
          </div>

          {error && <p className="error-text">{error}</p>}
        </div>
      </main>
    </PageLayout>
  );
};

export default Ai;
