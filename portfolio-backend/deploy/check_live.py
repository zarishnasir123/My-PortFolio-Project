"""
Checks the running site from outside, without logging in and without changing anything.

    python deploy/check_live.py https://ACCOUNT.alwaysdata.net/portfolio

Run it after every deployment. It needs nothing but Python.
"""
import json
import re
import sys
from urllib.error import HTTPError
from urllib.parse import urljoin
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def ask(url, body=None, **headers):
    """Returns the status, the headers and the text of the answer."""
    headers = {name.replace("_", "-"): value for name, value in headers.items()}
    request = Request(url, data=body, headers=headers)
    try:
        response = build_opener(NoRedirect).open(request, timeout=60)
    except HTTPError as error:
        response = error
    return response.status, response.headers, response.read().decode("utf-8", "replace")


def main(base):
    base = base.rstrip("/")
    failed = 0

    def check(what, right, seen=""):
        nonlocal failed
        failed += not right
        print(("ok     " if right else "WRONG  ") + what + ("" if right else f"   <- {seen}"))

    def is_json(headers):
        return headers.get("Content-Type") == "application/json"

    # The first request may have to start the site, which takes some seconds.
    status, headers, text = ask(f"{base}/api/health/")
    check("the API runs and reaches the database", status == 200, (status, text[:200]))
    if base.startswith("https:"):
        plain = ask(base.replace("https:", "http:", 1) + "/api/health/")
        check("http:// is sent on to https://", plain[1].get("Location", "").startswith("https:"), plain[0])
        hsts = headers.get("Strict-Transport-Security")
        check("browsers are told to stay on https://", bool(hsts), hsts)

    status, headers, text = ask(f"{base}/api/v1/profile/")
    photo = json.loads(text).get("photo_url") if status == 200 else None
    check("the profile is there", status == 200, status)
    check("the address of the photo is complete", photo is None or photo.startswith(base), photo)

    status, headers, text = ask(f"{base}/api/v1/projects/?page_size=1")
    page = json.loads(text) if status == 200 else {}
    check("the projects come in pages", {"count", "next", "results"} <= set(page), (status, text[:200]))
    following = page.get("next")
    check("the address of the next page is complete", not following or following.startswith(base), following)

    for what, path in (
        ("an unknown address", "/api/v1/nothing/"),
        ("an address without its last slash", "/api/v1/projects"),
        ("a project that does not exist", "/api/v1/projects/no-such-project/"),
    ):
        status, headers, text = ask(base + path)
        check(f"{what} is a 404 in JSON", status == 404 and is_json(headers), (status, text[:80]))
    status, headers, _ = ask(f"{base}/api/v1/admin/messages/")
    check("the inbox is closed to visitors", status == 401 and is_json(headers), status)
    large = json.dumps({"refresh": "x" * 300_000}).encode()
    status, headers, text = ask(f"{base}/api/v1/auth/refresh/", large, Content_Type="application/json")
    check("a body over 256 KB is a 413 in JSON", status == 413 and is_json(headers), (status, text[:80]))
    for path in ("/media/", "/.env", "/portfolio-backend/.env"):
        status = ask(base + path)[0]
        check(f"{path} is not served", status == 404, status)

    for what, path in (("documentation", "/api/docs/"), ("Django admin", "/admin/login/")):
        status, headers, text = ask(base + path)
        check(f"the page of the {what} opens", status == 200, status)
        files = [name for name in re.findall(r'(?:src|href)="([^"]+)"', text) if "/static/" in name]
        broken = [name for name in files if ask(urljoin(f"{base}/", name))[0] != 200]
        check(f"its {len(files)} scripts and styles load", files and not broken, broken or "no files")
    status, headers, text = ask(f"{base}/api/schema/")
    prefix = re.sub(r"https?://[^/]+", "", base) or "/"
    servers = json.loads(text).get("servers") if status == 200 else status
    check("the documentation knows its address", servers == [{"url": prefix}], servers)

    print(f"\n{failed} wrong" if failed else "\nEverything is right.")
    return 1 if failed else 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
