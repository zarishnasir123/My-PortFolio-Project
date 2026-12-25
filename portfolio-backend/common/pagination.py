from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """
    Pages for the lists that keep growing: projects and contact messages.

    ?page=2 asks for the second page, and ?page_size=25 for larger pages, up to 50.
    """

    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 50

    def get_paginated_response_schema(self, schema):
        """For the documentation. DRF writes "nullable", which OpenAPI 3.1 no longer knows."""
        page = super().get_paginated_response_schema(schema)
        for link in ("next", "previous"):
            page["properties"][link] = {"type": ["string", "null"], "format": "uri"}
        return page
