import React, {useEffect, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import '../style.css';
import './VLAN.css';
import { handleApiError } from '../handleApiError'

const VLAN = () => {
    const [rows, setRows] = useState ([
        {id:'', work_group:'',hosts:''}
        ])
    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);
    const handleChange = (index,field,value) => {
        const newRows = [...rows]
        newRows[index][field] = value;
        const id = parseFloat(newRows[index].id);
        const work_group = parseFloat(newRows[index].work_group);
        const hosts = parseFloat(newRows[index].hosts);
        setRows(newRows);
    };
    const addRow = () => {
        setRows([...rows, {id:'', work_group:'',hosts:''}]);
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
          const response = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/vlan/`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({vlan: rows })
          });

          const handled = await handleApiError(response, navigate);
          if (handled) return;

          if (!response.ok) {
            throw new Error('Błąd zapisu.');
          }

          alert('Vlan zapisany pomyślnie.');
        } catch (err) {
          setError(err.message);
        }
    };
    useEffect(() => {
        const token = localStorage.getItem("access");
        if (!token) return;

        const fetchVlans = async () => {
          try {
            const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/vlan/`,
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

            if (data.vlan && Array.isArray(data.vlan)) {
              setRows(data.vlan);
            }
          } catch (err) {
            setError(err.message);
          }
        };

        fetchVlans();
      }, [id]);

  const downloadCSV = async () => {
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/export_vlan/`, {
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
    a.download = `vlan_projekt_${id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    console.error(err);
    alert("Błąd podczas pobierania pliku CSV");
  }
};
    return(
        <div className="page">
        <header className="header">
            <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
            <button onClick={makeNavProject()} >Cofnij</button>
        </header>
        <InfoBox>
          Definiuj Virtual LAN (VLAN) w swojej sieci. VLANy pozwalają na logiczne wydzielenie
          i izolację grup urządzeń (np. dział HR, goście, serwery) w obrębie jednej fizycznej infrastruktury.
        </InfoBox>
        <main className="main-content">

            <div className="container-vlan">
              <h2>Grupy Robocze</h2>
              <table className="table" border="1" cellPadding="10">
                <thead>
                  <tr>
                    <th>VLAN ID</th>
                    <th>Nazwa Grupy Roboczej</th>
                    <th>Ilość hostów</th>
                  </tr>
                </thead>
                 <tbody>
                 {rows.map((row, index) => (
                    <tr key={index}>
                      <td><input type="number" min="0"
                        value={row.id}
                        onKeyDown={(e) => {
                          if (e.key === '-' || e.key === 'e') {
                            e.preventDefault();}
                        }}
                        onChange={(e) => handleChange(index, 'id', e.target.value)} /></td>
                      <td><input value={row.work_group} onChange={(e) => handleChange(index, 'work_group', e.target.value)} /></td>
                      <td><input type="number" min="0"
                        value={row.hosts}
                        onKeyDown={(e) => {
                          if (e.key === '-' || e.key === 'e') {
                            e.preventDefault();}
                        }}
                       onChange={(e) => handleChange(index, 'hosts', e.target.value)} /></td>
                    </tr>
                 ))}
                 </tbody>
              </table>

               <div className="button-row-vlan">
                <button onClick={addRow}>➕ Dodaj wiersz</button>
                <button onClick={removeRow}>➖ Usuń ostatni</button>
                <button onClick={handleSave}>Zapisz</button>
                <button onClick={downloadCSV}>Pobierz plik CSV</button>
              </div>

            </div>
        </main>

        <footer className="footer">
            <p>Semestr Zimowy 2025/2026 - Network Designer</p>
            <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
        </footer>
        </div>
        )
    }
export default VLAN;