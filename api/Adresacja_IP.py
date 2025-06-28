import ipaddress
import math

def oblicz_wymagana_maske(liczba_hostow):
    potrzebne = liczba_hostow + 2  # adres sieci + broadcast
    bity_hosta = math.ceil(math.log2(potrzebne))
    return 32 - bity_hosta

def generuj_podsieci(adres_sieci, lista_hostow):
    siec = ipaddress.ip_network(adres_sieci, strict=False)
    lista_hostow.sort(key=lambda x: int(x["hosts"]) if isinstance(x, dict) else int(x), reverse=True)
    aktualny_adres = siec.network_address

    tabela = []

    for idx, element in enumerate(lista_hostow):
        if isinstance(element, dict):
            hosty = int(element.get("hosts", 0))
            vlan = element.get("vlan", False)
            work_group = element.get("work_group", "")
        else:
            hosty = int(element)
            vlan = False
            work_group = ""

        maska = oblicz_wymagana_maske(hosty)
        rozmiar_podsieci = 2 ** (32 - maska)
        ilosc_hostow_max = rozmiar_podsieci - 2
        if int(aktualny_adres) + rozmiar_podsieci > int(siec.network_address) + siec.num_addresses:
            raise ValueError(f"Brak miejsca w sieci {siec} dla {hosty} hostów.")

        podsiec = ipaddress.ip_network(f"{aktualny_adres}/{maska}", strict=False)

        tabela.append({
            "Numer": f"{idx + 1}",
            "Hosty": ilosc_hostow_max,
            "Adres sieci": podsiec.network_address,
            "Pierwszy host": list(podsiec.hosts())[0],
            "Ostatni host": list(podsiec.hosts())[-1],
            "Broadcast": podsiec.broadcast_address,
            "Maska": podsiec.netmask,
            "Prefiks":f"/{maska}",
            "VLAN": work_group,
        })

        # ustaw kolejny wolny adres
        aktualny_adres = ipaddress.IPv4Address(int(podsiec.network_address) + rozmiar_podsieci)

    return tabela


def wypisz_tabele(tabela):
    print(f"{'Numer':<5} {'Hosty':<5} {'Adres sieci':<15}  {'Pierwszy host':<15} {'Ostatni host':<15} {'Broadcast':<15} {'Maska':<15} {'Prefiks':<5} {'VLAN':<10}")
    print("-" * 100)
    for r in tabela:
        print(f"{r['Numer']:<5} {str(r['Hosty']):<5} {str(r['Adres sieci']):<15} {str(r['Pierwszy host']):<15} {str(r['Ostatni host']):<15} {str(r['Broadcast']):<15} {str(r['Maska']):<15} {r['Prefiks']:<5} {'VLAN':<10}")


def serialize_ipv4_table(tabela):
    return [
        {k: str(v) if isinstance(v, ipaddress.IPv4Address) else v for k, v in row.items()}
        for row in tabela
    ]