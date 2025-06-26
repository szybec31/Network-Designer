import React, {useEffect, useState} from 'react';
import { useNavigate, useParams  } from 'react-router-dom';
import '../style.css';
import './IPv4.css';

const Adresacja = () => {
    const token = localStorage.getItem('access');
    const [rows, setRows] = useState ([
    {id:'', work_group:'',hosts:''}
    ])
    const hosty = [2, 6, 14, 30, 62, 126, 254, 510, 1022];
    const [data, setdata] = useState({
        wektor:[],
        adres:'',
        });


    const [liczby, setLiczby] = useState(Array(hosty.length).fill(0));
    const [wynikiAdresacji, setWynikiAdresacji] = useState([]);

    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);

    const handleChange = (index, value) => {
    const nowe = [...liczby];
    nowe[index] = Math.max(0, parseInt(value) || 0); // nie pozwól na liczby ujemne
    setLiczby(nowe);
    };

    const utworzWektor = async  () => {
      const wynik = [];
      hosty.forEach((adres, i) => {
        for (let j = 0; j < liczby[i]; j++) {
          wynik.push(adres);
        }
      });

    const nowyObiekt = {
      adres: data.adres,
      wektor: wynik,
    };
    setdata(nowyObiekt);
       console.log(nowyObiekt)
       try {
    const response = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/ipv4/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(nowyObiekt)
    });

    if (!response.ok) {
      throw new Error(`Błąd: ${response.status}`);
    }

    const responseData = await response.json();
    setWynikiAdresacji(responseData);
    console.log('Dane przesłane:', responseData);

  } catch (err) {
    console.error('Błąd zapisu:', err);
    setError('Nie udało się wysłać danych.');
  }
};
  const downloadCSV = async () => {

  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/export_ipv4/`, {
      method: 'GET',
      headers: {
        "Authorization": `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      throw new Error("Nie udało się pobrać pliku CSV");
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `adresacja_projekt_${id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert("Błąd podczas pobierania pliku CSV");
  }
};
useEffect(() => {
  if (!token) return;

  const fetchIP = async () => {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/api/projects/${id}/ipv4/`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) throw new Error('Nie udało się pobrać danych');
      const data = await res.json();

      // Zakładam, że API zwraca { ipv4: [...] }
      if (data.ipv4 && Array.isArray(data.ipv4)) {
        setRows(data.ipv4);
        setWynikiAdresacji(data.ipv4);  // <-- teraz wynikiAdresacji też dostaje dane
      }
    } catch (err) {
      setError(err.message);
    }
  };

  fetchIP();
}, [id, token]);

    return(
        <div className="page">
        <header className="header">
            <span className="logo">Network Designer</span>
            <button onClick={makeNavProject()} >Cofnij</button>
        </header>

        <main className="main-content">
            <div className="container2">
                <form>
                    <label>Adres Sieci</label>
                    <input
                        type="text"
                        value={data.adres}
                        placeholder="150.48.128.0/18"
                        onChange={(e) => setdata(prev => ({ ...prev, adres: e.target.value }))}
                        required
                    />
                  {hosty.map((adres, index) => (
                    <div key={index} className="adres-row">
                      <div className="ilosc">{adres}</div>
                      <input
                        type="number"
                        className="quantity-adres-row"
                        min="0"
                        max="10000"
                        value={liczby[index]}
                        onChange={(e) => handleChange(index, e.target.value)}
                      />
                    </div>
                  ))}
                  <button type="button" className="adres-button" onClick={utworzWektor}>
                    Dokonaj adresacji
                  </button>
                </form>
            </div>
            <div className="container3">
            <button onClick={downloadCSV}>Pobierz adresacje CSV</button>
            {wynikiAdresacji.length > 0 && (
            <table className="adresacja-tabela">
              <thead>
                <tr>
                  <th>Numer</th>
                  <th>Hosty</th>
                  <th>Adres sieci</th>
                  <th>Pierwszy host</th>
                  <th>Ostatni host</th>
                  <th>Broadcast</th>
                  <th>Maska</th>
                  <th>Prefiks</th>
                </tr>
              </thead>
              <tbody>
                {wynikiAdresacji.map((r, index) => (
                  <tr key={index}>
                    <td>{r.Numer}</td>
                    <td>{r.Hosty}</td>
                    <td>{String(r["Adres sieci"])}</td>
                    <td>{String(r["Pierwszy host"])}</td>
                    <td>{String(r["Ostatni host"])}</td>
                    <td>{String(r.Broadcast)}</td>
                    <td>{String(r.Maska)}</td>
                    <td>{r.Prefiks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

            </div>
        </main>

        <footer className="footer">
            <p>Semestr Zimowy 2025/2026 - Network Designer</p>
            <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
        </footer>
        </div>
    );
};
export default Adresacja;