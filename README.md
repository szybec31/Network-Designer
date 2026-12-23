# Aplikacja webowa do projektowania sieci komputerowych, wspomagana przez sztuczną inteligencję

Aplikacja ma formę webową - back-end został zrealizowany w Django, a front-end w React.
Gotowa wersja aplikacji jest dostępna publicznie pod linkiem:

## Podstawowe funkcje aplikacji:
- Ręczna rejestracja i logowanie użytkownika 
  - Aktywacja konta przez link wysłany w automatycznym e-mailu
  - Co trzecie logowanie system wysyła kod weryfikujący na pocztę użytkownika
  - Zastosowanie własnej polityki haseł
    - długość hasła min. 8 znaków
    - conajmniej 1 cyfra
    - conajmniej 1 duża i mała litera
    - conajmniej 1 znak specjalny (z wyłączeniem spacji i cyfr)
- Logowanie/Rejestracja przez konto Google
- Wyświetlenie danych o użytkowniku, zmaina emaila, hasła i loginu
- Tworzenie nowego projektu sieci

## Funkjonalności do tworzenia projektu sieci:
- Stworzenie schematu logicznego sieci
  - Dodawanie urządzeń z palety (kliknięcie lub przeciągnięcie), przyciąganie do siatki
  - Przesuwanie widoku, powiększanie kółkiem myszy, „Dopasuj” do zawartości
  - Zaznaczanie wielu elementów (Shift + klik, Shift + przeciągnięcie, Ctrl+A), przesuwanie, powielanie (Ctrl+D) i usuwanie grupy
  - Cofanie i ponawianie zmian (Ctrl+Z / Ctrl+Y)
  - Połączenia 8 rodzajów (skrętka, światłowód, VPN, Wi-Fi…) z portami po obu stronach i opisem; kilka połączeń między tymi samymi urządzeniami
  - Strefy rysowane myszą, ze zmianą rozmiaru i koloru; notatki z wyborem koloru i rozmiaru tekstu
  - Panel właściwości: nazwa, VLAN (z modułu VLAN), adres IP z podpowiedzią wolnego adresu w podsieci (z modułu IPv4), model z katalogu urządzeń, opis
  - Kontrola schematu: urządzenia bez połączeń, powtórzone nazwy i adresy IP, adresy spoza podsieci VLAN-u, nieznane VLAN-y, Wi-Fi bez punktu dostępowego
  - Eksport do PNG z legendą użytych rodzajów połączeń
  - Zapis automatyczny i edycja na żywo z innymi członkami projektu
- Stworzenie VLANów
  - W formie tabeli (id VLAN, nazwa WorkGroup, ilość hostów)
  - Zapis do bazy danych
  - Eksport do CVS
- Wykonanie podziału adresacji
  - Podanie adresu sieci do podziału np. 192.168.0.0/16
  - Zaznaczenie rozmiaru i ilości podsieci
  - Uwzględnienie VLANów w adresacji
  - Zapis schematu adresacji do bazy danych
  - Zapis schematu adresacji do CSV
- Asystent AI (Deepseek V3) pośrednik OpenRouer.ai
  - Wysyłanie zapytań do LLM wraz z historią chatu
  - Zapis i odczyt historii rozmowy z AI
  - Ograniczenie modelu tylko do tematyki sieci teleinformatycznych
  - Analiza utworzonego schematu sieci (struktury JSON)
- Bezpieczeństwo
  - Odczyt informacji na temat typowych zagrożeń w sieciach
- Modele rzeczywistych urządzeń
  - Katalog modeli z parametrami: typ, producent, cena, porty i ich prędkości, PoE, Wi-Fi, wysokość w szafie, pobór mocy
  - Edycja, duplikowanie, wyszukiwanie i filtrowanie modeli; ogólne szablony na start
  - Przypisanie modeli do urządzeń na schemacie (pojedynczo i zbiorczo dla danego typu)
  - Zestawienie sprzętu: sztuki ze schematu i zapas, wartość, przeniesienie do kosztorysu
  - Analiza: porty a połączenia, uplinki światłowodowe, budżet PoE, porty dostępowe i Wi-Fi wobec grup roboczych, miejsce w szafie i pobór mocy
- Kosztorys
  - W formie tabeli (nazwa, ilość, cena)
  - Automatyczne wyliczanie ceny i sumy całego kosztorysu
  - Zapis kosztorysu do CSV
  - Pobranie rzeczywistych modeli do kosztorysu (nazwa, cena, waluta)
  - Zapis do bazy danych
- Waluty w kosztorysie i modelach urządzeń
  - Cena w PLN, EUR albo USD; suma przeliczana na wybraną walutę podsumowania
  - Średnie kursy NBP pobierane przez backend (z pamięcią podręczną na godzinę) albo wpisane ręcznie
- Modyfikacja tytułu i opisu projektu
- Usunięcie projektu

## Rozwój aplikacji - obecny stan

- Wybór języka (polski lub angielski)
- Wysyłanie zaproszeń do znajomych innym użytkownikom
  - Akceptacja lub odrzucenie zaproszenia, wycofanie wysłanego zaproszenia
  - Usuwanie znajomych
- Wyświetlanie listy znajomych
  - Bieżące wyświetlanie statusu znajomego (Online/Offline)
- Mapa myśli (etap zbierania informacji)
  - Edytor na żywo: gałęzie, węzły podrzędne, przeciąganie, zwijanie, przybliżanie, automatyczne układanie
  - Rodzaje węzłów: pomysł, pytanie do klienta, wymaganie, ryzyko; notatki; lista otwartych pytań
  - Szablon wywiadu z klientem, eksport do PNG, tworzenie grup roboczych z gałęzi
- Grupy robocze (etap zbierania informacji)
  - Tabela grup: liczba użytkowników, szacowana liczba hostów, zasoby, dostęp, poufność danych, priorytet ruchu
  - Szablony typowych działów, ostrzeżenia o problemach, pytania pomocnicze
  - Przeniesienie grup do modułu VLAN i eksport do CSV
- Szacowanie ruchu sieciowego (etap zbierania informacji)
  - Ruch grup roboczych do i z Internetu, do i z serwerowni oraz w sieci lokalnej, liczony z liczby aktywnych użytkowników i zasobów
  - Edytowalne profile zasobów (kierunek, kb/s pobierania i wysyłania na użytkownika lub urządzenie), jednoczesność ogólna i dla grupy
  - Zalecane łącze internetowe, łącze serwerowni i uplinki grup z zapasem na rozwój i dopuszczalnym obciążeniem
  - Udział zasobów w ruchu, ostrzeżenia (np. za duży ruch Wi-Fi na jeden AP) i eksport do CSV
- Współpraca nad projektem na żywo
  - Udostępnianie projektu znajomym z rolą „Odczyt” albo „Edycja”
  - Członkowie mają dostęp do wszystkich modułów; narzędzia zarządzające projektem
    (asystent AI, tytuł i opis, członkowie, usuwanie) pozostają dla właściciela
  - Zmiany w kosztorysie, VLAN-ach, adresacji IPv4, modelach urządzeń, schemacie logicznym i okablowaniu pięter
    są widoczne u innych osób od razu (WebSocket), bez przycisku „Zapisz”
  - Widać, kto jest w projekcie i w którym module
- Budynki i plany pięter
  - Budynki z nazwą i opisem (adres, przeznaczenie), edycja i usuwanie
  - Piętra z nazwą, kondygnacją (parter, piętro, poziom podziemny) i obrazem planu PNG/JPG; przeciąganie pliku, podmiana planu
  - Skala planu: dwa punkty na planie i odległość w metrach – aplikacja zna wymiary i powierzchnię pięter
  - Podgląd planów z przechodzeniem między kondygnacjami i przejściem do torów kablowych
  - Budynki i piętra jako lokalizacje w grupach roboczych oraz wybór piętra w torach kablowych i planie Wi-Fi
- Okablowanie strukturalne pięter (tory kablowe)
  - Na planie piętra: szafy (punkty dystrybucyjne), gniazda abonenckie (1/2/4 porty), punkty dostępowe, kamery, drukarki, telefony i inne urządzenia
  - Trasy kablowe (koryta, listwy, kanały sufitowe i podłogowe) rysowane punkt po punkcie, z przyciąganiem do innych tras i liniami prostopadłymi (Shift); trasy łączą się w odgałęzieniach i na skrzyżowaniach
  - Kable prowadzone automatycznie po trasach do najbliższej (albo wybranej) szafy; długość w metrach ze skali piętra z zapasem stałym i procentowym; limit 90 m dla miedzi
  - Numeracja gniazd według szaf (np. PD1-03/04), zestawienie: metry i szpule kabla, porty i panele krosowe w szafach, długość tras
  - Kontrola: brak skali, brak szafy, punkty bez kabla, za długie kable, kable poza trasami
  - Cofanie i ponawianie zmian, eksport planu do PNG i listy kabli do CSV, edycja na żywo z innymi członkami projektu
  - Rozplanowanie z poprzedniej wersji edytora jest przenoszone automatycznie (dawne połączenia stają się trasami kablowymi)

## Instalacja i uruchomienie lokalne
1. Sklonuj repozytorium:
   ```
    git clone https://github.com/szybec31/Network-Designer.git
    cd Network-Designer
   ```
2. Stwórz wirtualne środowisko:
    ```
    python -m venv myenv
    myvenv\Scripts\activate       # Dla systemu operacyjnego Windows
    source myenv/bin/activate    # Linux/Mac 
    ```
3. Zainstaluj serwer bazy danych i klienta MySQL
4. Zainstaluj zależności:
    ```
    pip install -r requirements.txt
    ```
5. Wykonaj migrację danych:
    ```
    python manage.py makemigrations
    python manage.py migrate
    ```
6. Stwórz plik .env dla Backendu:
    ```
    DJANGO_SECRET_KEY=               # tajny klucz Django (bez niego używany jest niebezpieczny klucz domyślny)
    app_key=                         # klucz aplikacji do wysyłania poczty
    sender=                          # adres email z którego ma być wysyłany mail
    DEEPSEEK_API_KEY=                # klucz API z https://openrouter.ai
    GOOGLE_CLIENT_ID=                # client_id z Google Cloud Console
    GOOGLE_CLIENT_SECRET=            # secret z Google Cloud Console
    REDIS_URL=                       # opcjonalnie, np. redis://127.0.0.1:6379/0 (patrz niżej)
    ```
7. Stwórz plik .env dla Frontendu:
    ```
    REACT_APP_API_URL=http://127.0.0.1:8000    # adres backendu do endpointów
    REACT_APP_GOOGLE_CLIENT_ID=                # client_id Google Cloud Console
    ```
8. Uruchom Backend (runserver obsługuje też WebSockety – działa przez Daphne):
    ```
    python manage.py runserver
    ```
9. Uruchom Frontend w drugim terminalu:
    ```
    cd frontend
    npm start
    ```
## Współpraca na żywo na serwerze (WebSockety)

Backend jest aplikacją ASGI (`Network_Designer/asgi.py`): HTTP obsługuje Django, a połączenie
`ws/live/` – Django Channels. Na serwerze:

1. Uruchom backend serwerem ASGI zamiast WSGI, np.:
    ```
    daphne -b 127.0.0.1 -p 8000 Network_Designer.asgi:application
    ```
2. Przy więcej niż jednym procesie serwera zainstaluj Redis i ustaw `REDIS_URL` w `.env`
   (bez niego zdarzenia trafiają tylko do osób połączonych z tym samym procesem).
3. Dodaj adres frontendu do `CORS_ALLOWED_ORIGINS` w `settings.py` – ta sama lista określa,
   skąd wolno łączyć się z WebSocketem.
4. Przekaż WebSockety przez nginx:
    ```
    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
    }
    ```

Bez działających WebSocketów aplikacja nadal działa: moduły wczytują się i zapisują przez REST,
ale zmiany innych osób widać dopiero po odświeżeniu strony.

## Stos technologiczny:
- Python – framework Django, REST framework, Django Channels (WebSockety)
- HTML, CSS, React.js
- Baza danych MySQL

## Autor:
- Szymon Bęczkowski