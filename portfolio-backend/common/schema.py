"""What drf-spectacular cannot read from the code, written once for all endpoints."""
from django.urls import get_script_prefix
from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers

# The heading of an operation, for the actions that every ModelViewSet has.
ACTIONS = {
    "list": "List all",
    "create": "Add one",
    "retrieve": "Show one",
    "update": "Replace one",
    "partial_update": "Change one",
    "destroy": "Delete one",
}

ERRORS = {
    "400": "A value is missing or not allowed. The answer names each field.",
    "401": "The token is missing, expired or no longer valid.",
    "403": "The user is not an administrator.",
    "404": "Nothing is there.",
    "413": "The body is over 256 KB. The files of an upload do not count.",
}

# For the views that answer with a picture.
IMAGE_RESPONSES = {
    (200, "image/webp"): OpenApiTypes.BINARY,
    304: OpenApiResponse(description="The copy that the browser has is still right."),
}


class DetailSerializer(serializers.Serializer):
    """An answer that is one sentence. Most errors look like this."""

    detail = serializers.CharField()


class TokenScheme(SimpleJWTScheme):
    """Our own check of a token reads it from the same header as the one of SimpleJWT."""

    target_class = "apps.accounts.authentication.TokenAuthentication"


class APISchema(AutoSchema):
    def get_tags(self):
        # "admin: skills" for /api/v1/admin/skills/3/, and "skills" for the public list.
        parts = self.path.removeprefix("/api/").removeprefix("v1/").split("/")
        return [f"admin: {parts[1]}"] if parts[0] == "admin" else parts[:1]

    def get_summary(self):
        # Every other view and action says in the first line of its docstring what it does.
        action = ACTIONS.get(getattr(self.view, "action", None))
        return action or super().get_description().partition("\n")[0].rstrip(".")

    def get_description(self):
        # Without the line that is the summary already.
        text = super().get_description()
        first_line, _, rest = text.partition("\n")
        return rest.strip() if first_line.rstrip(".") == self.get_summary() else text


def add_errors(result, generator, request, public):
    """The errors that all endpoints have in common, so that no view has to repeat them."""
    for path, operations in result["paths"].items():
        for operation in operations.values():
            parameters = {parameter["name"] for parameter in operation.get("parameters", [])}
            codes = []
            if "requestBody" in operation:
                codes += ["400", "413"]
            if parameters & {"search", "status"}:
                codes.append("400")
            if {"jwtAuth": []} in operation.get("security", []):
                codes += ["401", "403"]
            if "{" in path or "page" in parameters:
                codes.append("404")
            for code in codes:
                body = {"$ref": "#/components/schemas/Detail"}
                if code == "400":
                    body = {"type": "object", "additionalProperties": {}}
                operation["responses"].setdefault(
                    code,
                    {
                        "description": ERRORS[code],
                        "content": {"application/json": {"schema": body}},
                    },
                )
            operation["responses"] = dict(sorted(operation["responses"].items()))
    return result


def add_server(result, generator, request, public):
    """The URL prefix under which the host serves the site, so that "Try it out" finds it."""
    result["servers"] = [{"url": get_script_prefix().rstrip("/") or "/"}]
    return result
