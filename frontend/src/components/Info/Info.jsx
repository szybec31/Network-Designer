import React, {useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import '../style.css';
import './Info.css';

const Info = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);
    const token = localStorage.getItem("access");

    const [threats, setThreats] = useState([]);
    const refs = useRef({});

    useEffect(() => {
    const fetchData = async () => {
        try {
            const res = await fetch(`https://network-designer.szybec31.pl/api/security/`, {
              headers: { Authorization: `Bearer ${token}` }
            });
                const data = await res.json();
                setThreats(Array.isArray(data) ? data : []);
        } catch (err) {
        console.error("Błąd pobierania:", err);
        }
    };

    fetchData();
    }, [token]);

    // Funkcja przewijania do wybranego elementu
    const scrollToThreat = (id) => {
    const element = refs.current[id];
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    };

    return(
        <div className="page">
        <header className="header">
            <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
            <button onClick={makeNavProject()} >Cofnij</button>
        </header>
        <main className="main-content">
            <div className="container-info">
                <div className="step">
                    <h2>Jak zaprojektować sieć komputerową za pomocą narzędzia Network Designer?</h2>
                    <div className="text">

                        Poniżej przedstawiono kroki zaproponowane przez developera, ułatwiające efektywne projektowanie sieci komputerowych z wykorzystaniem narzędzia Network Designer.

                    </div>
                </div>
                    <div className="step">
                    <h3>1. Zaprojektuj grupy robocze</h3>
                    <div className="text">
                        Strona pozwala wyznaczyć logiczne grupy VLAN, które ograniczają ruch rozgłoszeniowy i zwiększają wydajność sieci.
                        Zastosowanie VLAN-ów zwiększa bezpieczeństwo, ponieważ nie ma możliwości komunikacji między różnymi VLAN-ami w warstwie łącza danych.
                         Gotowa tabela przedstawia numer VLAN-u, nazwę grupy roboczej oraz przewidywaną liczbę hostów.
                         Gotowy podział można następnie wykorzystać w podziale adresacji.
                         Należy pamiętać o zapisaniu tabeli - w przeciwnym wypadku zmiany zostaną utracone. Gotową tabelę można pobrać w formacie CSV.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/VLAN.png" alt="VLAN"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Przykładowe grupy VLAN
                          </figcaption>
                        </figure>
                    </div>
                </div>
                <div className="step">
                    <h3>2. Zaprojektuj schemat projektowanej sieci</h3>
                    <div className="text">
                        Ta strona umożliwia utworzenie zaawansowanego schematu sieci komputerowej.
                        Strona została podzielona na trzy główne sekcje. Pierwsza z nich umożliwia dodawanie urządzeń na schemat.
                        Są to między innymi urządzenia sieciowe np. przełącznik, router oraz urządzenia końcowe np. laptop, kamera.
                        Główną sekcją jest widok schematu. To właśnie na nim pojawią się dodawane urządzenia, które można przeciągać po schemacie.
                        <br/><br/>
                        Ostatnia sekcja umożliwia dodawanie stref oraz możliwość połączenia urządzeń na schemacie.
                        Aby móc to zrobić, należy włączyć tryb rysowania lub analogicznie tryb łączenia.
                        Będąc w trybie rysowania stref, należy trzymając przycisk myszy, przeciągnąć ją w dowolnym kierunku.
                        W trybie łączenia należy wybrać odpowiedni typ połączenia, a następnie nacisnąć najpierw jedno urządzenie a następnie drugie.
                        Sekcja ta umożliwia również wyczyszczenie schematu lub usunięcie danego elementu. Aby usunąć dany element należy włączyć tryb usuwania i kliknąć na dany element schematu.
                        Po zakończeniu pracy należy pamiętać o wyłączeniu trybu rysowania lub łączenia.
                        Zarówno urządzenia, jak i strefy mają swoją domyślną nazwę, którą można zmienić klikając dwukrotnie myszą na nazwę lub strefę.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/Stan.png" alt="Włączenie/Wyłączenie trybu rysowania"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Włączenie/Wyłączenie trybu rysowania
                          </figcaption>
                        </figure>

                        Uwaga! Każdą zmianę wprowadzoną na schemacie należy zapisać. W przeciwnym wypadku zmiany zostaną utracone. Gotowy schemat można pobrać w formacie PNG wraz z legendą.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/Example_Diagram.png" alt="Diagram przykładowy"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Przykładowy diagram sieci
                          </figcaption>
                        </figure>

                    </div>
                </div>


                <div className="step">
                    <h3>3. Zaprojektuj adresację IPv4</h3>
                    <div className="text">
                        Aby urządzenia mogły się komunikować, należy wykonać podział adresacji dla projektowanej sieci.
                        Podział adresacji wykonywany jest na podstawie podanego przez użytkownika adresu sieciowego z maską oraz liczby sieci o danej pojemności.
                        Podział jest wykonany automatycznie z wykorzystaniem metody VLSM.
                        Jeżeli wcześniej zdefiniowano VLAN-y, można je uwzględnić przy podziale na podsieci.
                        Wynikiem jest tabela przedstawiająca szczegóły każdej podsieci. Należy pamiętać o zapisaniu tabeli.
                        W przeciwnym razie zmiany nie zostaną zapisane.
                        Gotową tabelę można pobrać do formatu CSV.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/Adresacja.png" alt="Adresacja"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Przykładowy podział na podsieci
                          </figcaption>
                        </figure>
                    </div>
                </div>

                <div className="step">
                    <h3>4. Wprowadź rzeczywiste modele urządzeń</h3>
                    <div className="text">
                        Ta strona pozwoli przechowywać dane dotyczące wybranych rzeczywistych modeli urządzeń,
                        wraz z hiperłączem do sklepu internetowego oraz najważniejszymi parametrami urządzenia.
                        Następnie można przypisać rzeczywiste modele urządzeń do odpowiednich urządzeń znajdujących się na schemacie sieci.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/PrzypisanieUrz.png" alt="Urządzenia"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Przykładowe przypisanie modelu do urządzenia na schemacie
                          </figcaption>
                        </figure>
                    </div>
                </div>

                <div className="step">
                    <h3>5. Skorzystaj z pomocy AI</h3>
                    <div className="text">
                        Ta strona jest skierowana zarówno dla użytkowników z, jak i bez doświadczenia w projektowaniu sieci.
                        Jeżeli użytkownik będzie miał jakiś problem, lub pytanie dotyczące sieci, asystent AI może zasugerować możliwe rozwiązania.
                        Moduł pozwala użytkownikom zadawać pytania z zakresu sieci oraz analizuje utworzone diagramy pod kątem błędów i usprawnień projektu.
                        Pamiętaj, że AI może popełniać błędy i każdą podaną informację należy weryfikować.
                    </div>
                </div>

                <div className="step">
                    <h3>6. Zapoznaj się z możliwymi zagrożeniami w sieciach komputerowych</h3>
                    <div className="text">
                        Ta strona pełni funkcję czysto informacyjną. Przedstawia opisy i możliwe rozwiązania związane z bezpieczeństwem w sieciach komputerowych.
                        Przedstawione treści pochodzą z materiałów Cisco <a target="_blank" href="https://www.netacad.com">Strona cisco netacad</a>
                    </div>
                </div>

                <div className="step">
                    <h3>7. Utwórz kosztorys projektu</h3>
                    <div className="text">
                        Strona pozwala utworzyć kosztorys, czyli podsumowanie kosztów wynikających z zastosowanych urządzeń, materiałów oraz licencji oprogramowania.
                        Dane o wcześniej zdefiniowanych modelach urządzeń można pobrać do kosztorysu za pomocą przycisku "Wczytaj Modele Urządzeń".
                        Kosztorys automatycznie oblicza sumę i całkowity koszt projektu.
                        Nie zapisanie tabeli spowoduje utratę zmian.
                        W przeciwnym wypadku zmiany zostaną utracone.
                        Gotową tabelę można pobrać do formatu CSV.
                        <br/><br/>
                        <figure style={{ textAlign: "center" }}>
                          <img src="/static/assets/Kosztorys.png" alt="Kosztorys"/>
                          <figcaption style={{ marginTop: "8px", fontSize: "14px" }}>
                            Przykładowy kosztorys projektu
                          </figcaption>
                        </figure>

                    </div>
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
export default Info;