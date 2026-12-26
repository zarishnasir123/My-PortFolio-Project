from ipaddress import IPv6Network, ip_address

from django.conf import settings
from django.utils.crypto import constant_time_compare
from rest_framework.settings import api_settings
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
        try:
            address = ip_address(self.get_visitor(request))
        except ValueError:
            return request.META.get("REMOTE_ADDR", "")
        if address.version == 6 and address.ipv4_mapped:
            address = address.ipv4_mapped
        if address.version == 4:
            return str(address)
        # A provider gives every customer a whole /64 network. Counted one by one,
        # its addresses would give one computer a new allowance for every request.
        return str(IPv6Network((int(address), 64), strict=False))

    def get_visitor(self, request):
        """The address that counts, still as a text that may be anything."""
        # The dashboard logs in from its own server. Counted by that address, a stranger
        # could use up the tries of the owner. So the server says for whom it asks, and a
        # key that only the two servers know proves that it is the dashboard.
        key = request.headers.get("X-Dashboard-Key", "")
        if settings.DASHBOARD_KEY and constant_time_compare(key, settings.DASHBOARD_KEY):
            return request.headers.get("X-Visitor-Address", "")
        # Every proxy adds one address. With more of them the client has written some
        # itself, and then the address of the connection counts.
        forwarded = request.headers.get("X-Forwarded-For", "").split(",")
        if len(forwarded) > max(api_settings.NUM_PROXIES, 1):
            return request.META.get("REMOTE_ADDR", "")
        return super().get_ident(request)


class JSONPostThrottleMixin:
    """
    For a view that only takes JSON by POST: nothing else counts for its limits.

    DRF checks the limits first of all, so a GET or a plain form would count too,
    although the view refuses it. A page on another site can make somebody's
    browser send twenty of those, and that person could not log in for an hour.
    """

    def get_throttles(self):
        # The parser decides, and not the text "application/json", because DRF
        # reads a few other content types as JSON too.
        parser = self.get_content_negotiator().select_parser(self.request, self.get_parsers())
        if self.request.method != "POST" or parser is None:
            return []
        return super().get_throttles()
