import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import '../style.css';
import InfoBox from '../InfoBox';
import './Cost.css';
import { handleApiError } from '../handleApiError'

const CostTable = () => {
  const [rows, setRows] = useState([
    { item: '', quantity: '', price: '', total: 0 }
  ]);
  const navigate = useNavigate();
  const { id } = useParams();
  const [error, setError] = useState(null);
  const makeNav = (path) => () => navigate(path);
  const makeNavProject = () => () => navigate(`/project/${id}/`);
  const handleChange = (index, field, value) => {
    const newRows = [...rows];
    newRows[index][field] = value;

    const quantity = parseFloat(newRows[index].quantity);
    const price = parseFloat(newRows[index].price);
    newRows[index].total = !isNaN(quantity) && !isNaN(price) ? parseFloat((quantity * price).toFixed(2)) : 0;

    setRows(newRows);
  };

  const addRow = () => {
    setRows([...rows, { item: '', quantity: '', price: '', total: 0 }]);
  };

  const removeRow = () => {
    if (rows.length > 1) {
      setRows(rows.slice(0, -1));
    }
  };

  const handleSave = async () => {
    const token = localStorage.getItem('access');
    if (!token) {
      setError('Brak autoryzacji.');
      return;
    }

    try {
      const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/costs/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({cost_estimate: rows })
      });
      const handled = await handleApiError(res, navigate);
      if (handled) return;
      if (!res.ok) {
        throw new Error('Błąd zapisu.');
      }

      alert('Kosztorys zapisany pomyślnie.');
    } catch (err) {
      setError(err.message);
    }
  };

  const totalSum = rows.reduce((sum, row) => sum + row.total, 0).toFixed(2);

useEffect(() => {
    const token = localStorage.getItem("access");
    if (!token) return;

    const fetchEstimate = async () => {
      try {
        const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/costs/`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );
        const handled = await handleApiError(res, navigate);
        if (handled) return;
        if (!res.ok) throw new Error("Nie udało się pobrać danych");
        const data = await res.json();

        if (data.cost_estimate && Array.isArray(data.cost_estimate)) {
          setRows(data.cost_estimate);
        }
      } catch (err) {
        setError(err.message);
      }
    };

    fetchEstimate();
  }, [id]);

  const downloadCSV = async () => {
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/export_cost_estimate/`, {
      headers: {
        "Authorization": `Bearer ${token}`,
      },
    });
    const handled = await handleApiError(res, navigate);
    if (handled) return;

    if (!res.ok) {
      throw new Error("Nie udało się pobrać pliku CSV");
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `kosztorys_projekt_${id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert("Błąd podczas pobierania pliku CSV");
  }
};
const [deviceModels,setDeviceModels] = useState([]);
useEffect(() => {
  const token = localStorage.getItem("access");
  if (!token) return;

  const fetchModels = async () => {
    try {
      const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/devices/`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("Błąd pobierania modeli urządzeń");
      const data = await res.json();
      setDeviceModels(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    }
  };

  fetchModels();
}, [id]);

const addAllModelsToCost = () => {
  const newRows = deviceModels.map(model => ({
    item: model.name,   // tylko nazwa
    quantity: "",       // puste
    price: "",          // puste
    total: 0            // 0
  }));

  setRows(prev => [...prev, ...newRows]);
};

  return (
    <div className="page">
    <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNavProject()} >Cofnij</button>
    </header>
    <InfoBox>
        Twórz szczegółowe kosztorysy dla swoich projektów sieciowych.
        Dodawaj ceny urządzeń, obliczaj całkowity koszt inwestycji oraz eksportuj zestawienia do plików CSV, aby łatwo zarządzać budżetem.
    </InfoBox>
    <main className="main-content">
    <div className="container-cost">
      <h2>Kosztorys projektu</h2>
      <table className='table' border="1" cellPadding="10">
        <thead>
          <tr>
            <th className="device">Urządzenie / Usługa</th>
            <th className="quantity">Ilość [szt.] / Długość [m]</th>
            <th className="cost">Cena jednostkowa / za metr [zł]</th>
            <th className="total">Suma [zł]</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <td><input value={row.item} onChange={(e) => handleChange(index, 'item', e.target.value)} /></td>
              <td><input type="number" min="0"
                value={row.quantity}
                onKeyDown={(e) => {
                  if (e.key === '-' || e.key === 'e') {
                    e.preventDefault();}
                }}
                onChange={(e) => handleChange(index, 'quantity', e.target.value)} /></td>
              <td><input type="number" min="0"
                value={row.price}
                onKeyDown={(e) => {
                  if (e.key === '-' || e.key === 'e') {
                    e.preventDefault();}
                }}
               onChange={(e) => handleChange(index, 'price', e.target.value)} /></td>
              <td>{row.total}</td>
            </tr>
          ))}
          <tr>
            <td colSpan="3"><strong>SUMA:</strong></td>
            <td><strong>{totalSum}</strong></td>
          </tr>
        </tbody>
      </table>

      <div className="button-row-cost">
        <button onClick={addRow}>➕ Dodaj wiersz</button>
        <button onClick={removeRow}>➖ Usuń ostatni</button>
        <button onClick={addAllModelsToCost}>Wczytaj Modele Urządzeń</button>
        <button onClick={handleSave}>Zapisz</button>
        <button onClick={downloadCSV}>Pobierz kosztorys CSV</button>
      </div>

      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
    </main>
    <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
    </footer>
    </div>
  );
};

export default CostTable;
