"""Works out which client a request came from, for rate limiting."""

import ipaddress

from fastapi import Request

from app.config import settings


def _normalize(value: str) -> str | None:
    """Canonical address, or None if the value is not a single IP address.

    An IPv6 user controls at least a whole /64, so that network counts as one client.
    """
    try:
        address = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped is not None:
            return str(address.ipv4_mapped)
        return str(ipaddress.ip_network((int(address), 64), strict=False))
    return str(address)


def client_ip(request: Request) -> str:
    """Address of the client, read from the hosting proxy's header when one is configured.

    A header is only believed when it holds exactly one address. Anything else (missing,
    repeated or a list) may include a value the client chose, so the connection's own
    address is used instead.
    """
    header = settings.trusted_client_ip_header
    if header:
        values = request.headers.getlist(header)
        if len(values) == 1 and (address := _normalize(values[0])):
            return address
    peer = request.client.host if request.client else ""
    return _normalize(peer) or peer
