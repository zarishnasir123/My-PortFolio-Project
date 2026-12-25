"""JSON answers for the errors that would otherwise come as an HTML page or in another shape."""
from django.core.exceptions import RequestDataTooBig
from django.http import Http404, JsonResponse, UnreadablePostError
from django.views import defaults
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, ParseError
from rest_framework.views import exception_handler as drf_exception_handler


class TooLarge(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "The request body is too large."
    default_code = "too_large"


def exception_handler(exc, context):
    """DRF's own handler for errors inside an API view, with three cases made uniform."""
    if isinstance(exc, RequestDataTooBig):
        # Django raises this while DRF reads a body over DATA_UPLOAD_MAX_MEMORY_SIZE.
        exc = TooLarge()
    elif isinstance(exc, UnreadablePostError):
        # The visitor hung up while sending. That is no crash of ours.
        exc = ParseError("The request body could not be read.")
    elif isinstance(exc, Http404):
        # get_object_or_404 would name the model: "No Project matches the given query."
        exc = NotFound()
    return drf_exception_handler(exc, context)


def is_api(request):
    # path_info leaves out the prefix under which the host may mount the whole site.
    return request.path_info.startswith("/api/")


def bad_request(request, exception):
    """Django refused the request before a view saw it, for example a wrong Host header."""
    if is_api(request):
        return JsonResponse({"detail": "Bad request."}, status=status.HTTP_400_BAD_REQUEST)
    return defaults.bad_request(request, exception)


def server_error(request):
    """A view crashed. The traceback goes to the log and nothing of it to the client."""
    if is_api(request):
        return JsonResponse(
            {"detail": "A server error occurred."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    return defaults.server_error(request)
