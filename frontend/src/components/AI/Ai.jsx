import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from 'react-router-dom';
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import '../style.css';
import './Ai.css';
import InfoBox from '../InfoBox';
import { handleApiError } from '../handleApiError'

const Ai = () => {
  const token = localStorage.getItem("access");
  const navigate = useNavigate();
  const { id } = useParams();
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [devices, setDevices] = useState([]);
  const [connections, setConnections] = useState([]);
  const [zones, setZones] = useState([]);
  const [notes, setNotes] = useState([]);


  const makeNavProject = () => () => navigate(`/project/${id}/`);

// pobierz całą historię przy starcie
useEffect(() => {
  const fetchHistory = async () => {
    try {
      const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/ai/`, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      const handled = await handleApiError(res, navigate);
      if (handled) return;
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



const [sendTopology, setSendTopology] = useState(false);

const handleSend = async () => {
  if (!input.trim()) return;

  // dodajemy tylko wiadomość użytkownika do historii
  const newMessages = [...messages, { role: "user", content: input }];
  setMessages(newMessages);
  setInput("");

  try {
    const body = { message: input };

    if (sendTopology) {
      const resTopo = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/topology/`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!resTopo.ok) throw new Error("Nie udało się pobrać topologii projektu");

      const topology = await resTopo.json();

      if (topology && Object.keys(topology).length > 0) {
        body.topology = topology;

        // Dodaj komunikat lokalny, że topologia została wysłana
        setMessages(prev => [
          ...prev,
          { role: "system", content: "Topologia sieci została dołączona do pytania." }
        ]);
      }
    }

    const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/ai/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) throw new Error("Błąd serwera");

    const data = await res.json();
    const aiReply = data.reply;

    // do historii dodajemy tylko odpowiedź AI
    setMessages([...newMessages, { role: "assistant", content: aiReply }]);
  } catch (err) {
    setError(err.message);
    setMessages([...newMessages, { role: "assistant", content: "❌ Błąd połączenia z AI" }]);
  }
};
const chatEndRef = useRef(null);
useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);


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
                      <div className="bubble">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    </div>
                ))}
            <div ref={chatEndRef} />
            </div>
          <div className="input-row">
              <input
                value={input}
                maxLength="200"
                onChange={(e) => setInput(e.target.value)}
                placeholder="Zadaj pytanie o sieci..."
              />
              <button onClick={handleSend}>Wyślij</button>

              <label style={{ marginLeft: "10px", display: "inline-flex", alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={sendTopology}
                  onChange={(e) => setSendTopology(e.target.checked)}
                  style={{ marginRight: "5px" }}
                />
                Wyślij również topologię
              </label>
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
