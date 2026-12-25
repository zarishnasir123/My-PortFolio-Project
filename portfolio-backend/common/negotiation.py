from rest_framework.negotiation import DefaultContentNegotiation


class JSONNegotiation(DefaultContentNegotiation):
    """
    Always answers in the first format of the view, which is JSON.

    There is nothing to choose, so the Accept header is not read. DRF would refuse a
    client that asks for something else, also one that asks an image view for an
    image, and some odd headers would crash it.
    """

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type
