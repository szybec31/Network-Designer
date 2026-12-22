# Aplikacja webowa do projektowania sieci komputerowych, wspomagana przez sztuczną inteligencję

Aplikacja ma formę webową - back-end został zrealizowany w Django, a front-end w React.
Gotowa wersja aplikacji jest dostępna publicznie pod linkiem:
[https://network-designer.szybec31.pl/login](https://network-designer.szybec31.pl/login)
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
- Stworzenie schematu sieci komputerowej
  - Dodanie urządzenia i przeciąganie go na schemacie
  - Łączenie urządzeń
  - Dodanie stref
  - Dodanie i modyfikacja notatek użytkownika
  - Zapis schematu i legendy do PNG
  - Usunięcie pojedynczego elementu diagramu
  - Wyczyszczenie całego schematu
  - Zmiana nazwy strefy, urządzenia
  - Zapis schematu do bazy danych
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
  - Dodanie rzeczywistych modeli urządzeń sieciowych
  - Przypisanie modeli do danych urządzeń na schemacie
- Kosztorys
  - W formie tabeli (nazwa, ilość, cena)
  - Automatyczne wyliczanie ceny i sumy całego kosztorysu
  - Zapis kosztorysu do CSV
  - Pobranie nazw rzeczywistych modeli do kosztorysu
  - Zapis do bazy danych
- Modyfikacja tytułu i opisu projektu
- Usunięcie projektu

## Rozwój aplikacji - obecny stan

- Wybór języka (polski lub angielski)
- Wysyłanie zaproszeń do znajomych innym użytkownikom
  - Akceptacja lub odrzucenie zaproszenia, wycofanie wysłanego zaproszenia
  - Usuwanie znajomych
- Wyświetlanie listy znajomych
  - Bieżące wyświetlanie statusu znajomego (Online/Offline)
- Współpraca nad projektem na żywo
  - Udostępnianie projektu znajomym z rolą „Odczyt” albo „Edycja”
  - Członkowie mają dostęp do wszystkich modułów; narzędzia zarządzające projektem
    (asystent AI, tytuł i opis, członkowie, usuwanie) pozostają dla właściciela
  - Zmiany w kosztorysie, VLAN-ach, adresacji IPv4, modelach urządzeń i schemacie logicznym
    są widoczne u innych osób od razu (WebSocket), bez przycisku „Zapisz”
  - Widać, kto jest w projekcie i w którym module
- Dodawanie planów Budynków/Pięter
  - Tworzenie budynków (podanie nazwy)
  - Tworzenie pięter w obrębie budynku (dodanie planów)
  - Usuwanie pięter lub budynków

## Instalacja i uruchomienie lokalne
1. Sklonuj repozytorium:
   ```
    git clone https://github.com/szybec31/Network-Designer.git
    cd Network-Designer
   ```
2. Stwórz wirtualne środowisko:
    ```
    python -m venv myenv
    myenv\Scripts\activate       # Dla systemu operacyjnego Windows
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