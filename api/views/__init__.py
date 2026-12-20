"""
Widoki API pogrupowane według obszarów:

auth            – rejestracja, aktywacja, logowanie (hasło + 2FA, Google)
users           – profil zalogowanego użytkownika
projects        – projekty i etapy projektu
modules         – moduły projektu: kosztorys, VLAN, IPv4, topologia, modele urządzeń
ai              – asystent AI
infrastructure  – budynki, piętra, schemat fizyczny
social          – znajomi, opinie
misc            – zagrożenia, legenda

Domyślnie każdy widok wymaga zalogowania (JWT) – patrz REST_FRAMEWORK w settings.py.
Błędy mają format {"detail": ..., "code": ...} – patrz api/exceptions.py.
"""
