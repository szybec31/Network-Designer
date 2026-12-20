"""Podział sieci IPv4 na podsieci metodą VLSM (od największej do najmniejszej)."""
import ipaddress
import math


def required_prefix(hosts):
    """Najdłuższy prefiks, który pomieści `hosts` hostów (+ adres sieci i broadcast)."""
    host_bits = math.ceil(math.log2(hosts + 2))
    return 32 - host_bits


def generate_subnets(network, subnets):
    """
    Dzieli `network` (np. "192.168.0.0/24") na podsieci.

    `subnets` to lista słowników {"hosts": int, "vlan": str} – `vlan` to nazwa grupy
    roboczej VLAN (lub pusty string). Zwraca listę wierszy tabeli adresacji.
    Zgłasza ValueError, gdy dane są niepoprawne lub podsieci się nie mieszczą.
    """
    net = ipaddress.ip_network(network, strict=False)
    if net.version != 4:
        raise ValueError("Obsługiwane są tylko adresy IPv4.")

    requested = []
    for item in subnets:
        try:
            hosts = int(item.get("hosts"))
        except (TypeError, ValueError, AttributeError):
            raise ValueError("Liczba hostów musi być liczbą całkowitą.")
        if hosts < 1:
            raise ValueError("Liczba hostów musi być większa od zera.")
        requested.append({"hosts": hosts, "vlan": str(item.get("vlan") or "")})

    requested.sort(key=lambda item: item["hosts"], reverse=True)

    end = int(net.broadcast_address) + 1
    current = int(net.network_address)
    table = []

    for number, item in enumerate(requested, start=1):
        prefix = required_prefix(item["hosts"])
        size = 2 ** (32 - prefix)
        if prefix < net.prefixlen or current + size > end:
            raise ValueError(f"Brak miejsca w sieci {net} dla {item['hosts']} hostów.")

        subnet = ipaddress.ip_network((current, prefix))
        table.append({
            "number": number,
            "hosts": size - 2,
            "network": str(subnet.network_address),
            "first_host": str(subnet.network_address + 1),
            "last_host": str(subnet.broadcast_address - 1),
            "broadcast": str(subnet.broadcast_address),
            "mask": str(subnet.netmask),
            "prefix": f"/{prefix}",
            "vlan": item["vlan"],
        })
        current += size

    return table
