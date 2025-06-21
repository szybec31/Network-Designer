import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../style.css';

const ConfirmCode = () => {
  const [formData, setFormData] = useState({
    code: "",
  });
  const navigate = useNavigate();

    const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/code/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok) {
        alert("Kod poprawny");
        localStorage.setItem("access", data.access);
        localStorage.setItem("refresh", data.refresh);
        navigate('/dashboard');
        return;
      } else {
        alert(data.detail || "Kod nieprawidłowy lub wygasł.");
      }
    } catch (error) {
      alert("Błąd sieci: " + error.message);
    }
  };
  return (
    <div className="page">
    <header className="header">
        <span className="logo">Network Designer</span>
    </header>

    <main className="main-content">
        <form onSubmit={handleSubmit} className="main-form">
            <h2>Podaj kod weryfikacyjny</h2>
            <label>
                Kod:
                <input
                  type="text"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  required
                  autoComplete="one-time-code"
                />
            </label>
            <button type="submit">potwierdź</button>
        </form>

    </main>
    <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
    </footer>
    </div>
);
};

export default ConfirmCode;