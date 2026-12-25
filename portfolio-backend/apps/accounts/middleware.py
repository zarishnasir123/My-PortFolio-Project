from math import ceil

from django.http import HttpResponse

from common.throttles import AddressRateThrottle


class AdminLoginThrottleMiddleware:
    """
    Gives Django admin's login form the limit of the API login.

    That form is not a DRF view, so no throttle class reaches it. Without this,
    someone who is refused at /api/v1/auth/login/ could go on guessing here.
    Both logins count together, per address.
    """

    throttle_scope = "login"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_view(self, request, view_func, view_args, view_kwargs):
        # Django calls this after the CSRF check. So a form that a page on another
        # site sends from the owner's browser is refused there and does not count.
        if request.method != "POST" or request.resolver_match.view_name != "admin:login":
            return None
        throttle = AddressRateThrottle()
        if throttle.allow_request(request, self):
            return None
        # wait() knows no answer right after the limit was lowered.
        seconds = ceil(throttle.wait() or throttle.duration)
        return HttpResponse(
            "Too many login attempts. Try again later.",
            content_type="text/plain",
            status=429,
            headers={"Retry-After": seconds},
        )
