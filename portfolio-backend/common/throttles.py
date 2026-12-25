from ipaddress import ip_address

from rest_framework.throttling import ScopedRateThrottle


class AddressRateThrottle(ScopedRateThrottle):
    """
    ScopedRateThrottle that only ever counts by a real IP address.

    Behind a proxy the address comes from the X-Forwarded-For header, which is
    text that a client can write. Anything that is not an address, such as a
    NUL character or a very long text, would end up in the key of the counter,
    and PostgreSQL refuses such a key. Then the address of the connection counts.
    """

    def get_ident(self, request):
        ident = super().get_ident(request)
        try:
            return str(ip_address(ident))
        except ValueError:
            return request.META.get("REMOTE_ADDR", "")
