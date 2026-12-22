"""
Widoki API pogrupowane według obszarów:

auth            – rejestracja, aktywacja, logowanie (hasło + 2FA, Google)
users           – profil zalogowanego użytkownika
projects        – projekty i etapy projektu
members         – członkowie projektu (udostępnianie z rolą viewer/editor)
modules         – moduły projektu: kosztorys, VLAN, IPv4, topologia, modele urządzeń
ai              – asystent AI
infrastructure  – budynki, piętra, schemat fizyczny
social          – znajomi (zaproszenia, usuwanie), opinie
misc            – zagrożenia, legenda

Domyślnie każdy widok wymaga zalogowania (JWT) – patrz REST_FRAMEWORK w settings.py.
Dostęp do projektu (read / write / owner) sprawdza get_project() z views/common.py.
Współpraca na żywo (WebSocket) – patrz api/live/.
Błędy mają format {"detail": ..., "code": ...} – patrz api/exceptions.py.
"""
