import React, {useEffect, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import '../style.css';
import './Device.css';
import { handleApiError } from '../handleApiError'

const Device_Models = () => {
    const token = localStorage.getItem("access");
    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);

    const [showForm, setShowForm] = useState(false);
    const [name, setName] = useState("");
    const [shopUrl, setShopUrl] = useState("");
    const [spec, setSpec] = useState("");
    const [specs, setSpecs] = useState([]);
    const [deviceModels, setDeviceModels] = useState([]);

const fetchDeviceModels = async () => {
  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/devices/`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const handled = await handleApiError(res, navigate);
    if (handled) return;

    const data = await res.json();
    setDeviceModels(Array.isArray(data) ? data : []);
  } catch (err) {
    console.error("Błąd pobierania:", err);
  }
};

useEffect(() => {
  fetchDeviceModels();
}, [id, token]);


const addSpec = () => {
if (spec.trim()) {
  setSpecs([...specs, spec.trim()]);
  setSpec("");
}
};


const handleSubmit = async (e) => {
  e.preventDefault();
  await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/devices/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ name, shop_url: shopUrl, specs }),
  });
  setName("");
  setShopUrl("");
  setSpecs([]);

  fetchDeviceModels();
  setShowForm(false); // zamknij formularz
};

const deleteDeviceModel = async (index) => {
  try {
    const res = await fetch(
      `${process.env.REACT_APP_API_URL}/api/projects/${id}/devices/?index=${index}`,
      {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`,
        },
      }
    );
    const handled = await handleApiError(res, navigate);
    if (handled) return;

    const data = await res.json();
    setDeviceModels(data);
  } catch (err) {
    console.error("Błąd usuwania:", err);
  }
};

const [devices, setDevices] = useState([]);
const [connections, setConnections] = useState([]);
const [zones, setZones] = useState([]);
const [notes, setNotes] = useState([]);

useEffect(() => {
    console.log(deviceModels)
  const fetchDiagram = async () => {
    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/topology/`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error("Nie udało się pobrać danych");
      const data = await res.json();

      setDevices(data.devices || []);
      setConnections(data.connections || []);
      setZones(data.zones || []);
      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message);
    }
  };

  fetchDiagram();
}, [id, token]);

const saveTopology = async (newTopology) => {
  try {
     await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/topology/`, {
      method: "POST", // lub PATCH, zależy od API
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(newTopology)
    });
  } catch (err) {
    console.error("Błąd zapisu topologii:", err);
  }
};
    return(
        <div className="page">
        <header className="header">
            <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
            <div className="header_buttons">
            <button onClick={() => setShowForm(true)}>Dodaj urządzenie</button>
            <button onClick={makeNavProject()} >Cofnij</button>
            </div>
        </header>
        <InfoBox>
            Dodawaj rzeczywiste modele urządzeń sieciowych (routery, przełączniki) do biblioteki i przypisuj je do ikon na schemacie.
            Dzięki temu Twój projekt będzie zawierał dokładne informacje o sprzęcie i jego specyfikacji.
        </InfoBox>
        <main className="main-content">

        {showForm && (
          <div className="modal-overlay">
            <div className="container-form">
              <form onSubmit={handleSubmit} className="device-form">
                <div className="button-row-form">
                  <button type="button" onClick={addSpec}>Dodaj punkt</button>
                  <button type="submit">Zapisz</button>
                  <button type="button" onClick={() => setShowForm(false)}>Zamknij</button>
                </div>

                <div className="form-row">
                <label>Nazwa Urządzenia:</label>
                <input value={name} onChange={(e) => setName(e.target.value)} required />
                </div>

                <div className="form-row">
                <label>Link do sklepu:</label>
                <input value={shopUrl} onChange={(e) => setShopUrl(e.target.value)} required />
                </div>


                <div className="form-row">
                <label>Specyfikacja:</label>
                <input
                  value={spec}
                  onChange={(e) => setSpec(e.target.value)}
                  placeholder="np. 24 porty 1GbE"
                />
                </div>
                <ul>
                  {specs.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </form>
            </div>
          </div>
        )}

            <div>
            <div className="container-model">
            <h2>Modele urządzeń</h2>
              {deviceModels.length === 0 ? (
                <p>Brak modeli urządzeń.</p>
              ) : (
                deviceModels.map((model, index) => (
                  <div key={index} className="model">
                    <h3>{model.name}</h3>
                    <a href={model.shop_url} target="_blank" rel="noopener noreferrer">Link do sklepu</a>
                    <ul>
                      {model.specs && model.specs.map((spec, i) => (
                        <li key={i}>{spec}</li>
                      ))}
                    </ul>
                    <button onClick={() => deleteDeviceModel(index)}>Usuń</button>
                  </div>
                ))
              )}

            </div>

            {devices.length > 0 && (
            <div className="container-model">
                <h2>Przypisanie urządzeń</h2>
                 <table className="table table-dashboard">
                      <thead>
                        <tr>
                          <th className="diagram">Oznaczenie na schemacie</th>
                          <th className="podpis">Podpis</th>
                          <th className="models">Model</th>
                        </tr>
                      </thead>
                      <tbody>
                        {devices.map((device, index) => (
                          <tr key={index}>
                            <td>{<img src={device.img} alt="IMAGE" />}</td>
                            <td>{device.name}</td>
                            <td>
                              <select
                                    value={device.model || ""}
                                    onChange={(e) => {
                                      const newDevices = [...devices];
                                      newDevices[index].model = e.target.value;
                                      setDevices(newDevices);
                                      saveTopology({
                                      devices: newDevices,
                                      connections,
                                      zones,
                                      notes
                                    });
                                    }}
                                  >
                                    <option value="">-- wybierz model --</option>
                                    {deviceModels.map((model, i) => (
                                      <option key={i} value={model.name}>
                                        {model.name}
                                      </option>
                                    ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
            </div>
            )}

            </div>
        </main>

        <footer className="footer">
            <p>Semestr Zimowy 2025/2026 - Network Designer</p>
            <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
        </footer>
        </div>
        )
    }
export default Device_Models;