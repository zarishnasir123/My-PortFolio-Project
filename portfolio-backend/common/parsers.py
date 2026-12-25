from rest_framework import parsers
from rest_framework.exceptions import ParseError


class JSONParser(parsers.JSONParser):
    """DRF's JSON parser, which also refuses data that is nested too deeply."""

    def parse(self, stream, media_type=None, parser_context=None):
        try:
            return super().parse(stream, media_type, parser_context)
        except RecursionError as error:
            # Thousands of opening brackets. Python gives up, and without this the
            # client would get a 500.
            raise ParseError("JSON parse error - the data is nested too deeply.") from error
