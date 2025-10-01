import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from 'react-router-dom';
import '../style.css';
import './Ai.css';
import InfoBox from '../InfoBox';

const Ai = () => {
  const token = localStorage.getItem("access");
  const navigate = useNavigate();
  const { id } = useParams();
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");

  const makeNavProject = () => () => navigate(`/project/${id}/`);

// pobierz całą historię przy starcie
useEffect(() => {
  const fetchHistory = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/ai/`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      if (!res.ok) throw new Error("Błąd pobierania historii czatu");

      const data = await res.json();

      // data.ai jest już tablicą
      setMessages(Array.isArray(data.ai) ? data.ai : []);
    } catch (err) {
      setError(err.message);
    }
  };

  fetchHistory();
}, [id, token]);



  const sendMessage = async () => {
    if (!input.trim()) return;

    const newMessages = [...messages, { role: "user", content: input }];
    setMessages(newMessages);
    setInput("");

    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/ai/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ message: input })
      });

      if (!res.ok) throw new Error("Błąd serwera");

      const data = await res.json();
      const aiReply = data.reply;

      const updatedMessages = [...newMessages, { role: "assistant", content: aiReply }];
      setMessages(updatedMessages);
    } catch (err) {
      setError(err.message);
      setMessages([...newMessages, { role: "assistant", content: "❌ Błąd połączenia z AI" }]);
    }
  };

  return (
    <div className="page">
      <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNavProject()}>Cofnij</button>
      </header>
        <InfoBox>
            Skorzystaj z asystenta AI, który pomoże Ci w projektowaniu i rozwiązywaniu problemów sieciowych.
            Zadawaj pytania dotyczące konfiguracji, optymalizacji lub bezpieczeństwa Twojej infrastruktury, aby otrzymać specjalistyczne porady i sugestie.
        </InfoBox>
      <main className="main-content">
        <div className="container-models">
          {/* Możesz tu dodać np. jakieś podpowiedzi tematów */}
        </div>

        <div className="container-Ai">
          <h2>Asystent AI</h2>
            <div className="chat-box">
                {Array.isArray(messages) && messages.map((msg, i) => (
                  <div key={i} className={`msg ${msg.role}`}>
                    <div className="bubble">{msg.content}</div>
                  </div>
                ))}
            </div>
          <div className="input-row">
            <input
              value={input}
              maxLength="200"
              onChange={(e) => setInput(e.target.value)}
              placeholder="Zadaj pytanie o sieci..."
            />
            <button onClick={sendMessage}>Wyślij</button>
          </div>
          {error && <p className="error">{error}</p>}
        </div>
      </main>

      <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
      </footer>
    </div>
  );
};

export default Ai;
