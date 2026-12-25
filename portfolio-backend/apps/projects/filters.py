import re

from django.db.models import Exists, OuterRef, Q
from django_filters import rest_framework as filters
from rest_framework.exceptions import ValidationError
from rest_framework.fields import CharField
from rest_framework.filters import OrderingFilter, SearchFilter


class PublicProjectFilter(filters.FilterSet):
    """?featured=true or ?featured=false."""

    featured = filters.BooleanFilter(field_name="is_featured")


class WordSearchFilter(SearchFilter):
    """
    ?search=, with every word looked for on its own.

    DRF puts all words into one filter(). For the technologies that means one
    technology whose name has every word, so "kafka redis" would find nothing
    in a project that uses both.
    """

    # Anyone may search, and every word is looked for in every search field.
    max_length = 100
    max_words = 8

    def get_search_terms(self, request):
        text = request.query_params.get(self.search_param, "")
        try:
            text = CharField(allow_blank=True, max_length=self.max_length).run_validation(text)
        except ValidationError as error:
            # Under the parameter's name, like the errors of every other field.
            raise ValidationError({self.search_param: error.detail}) from error
        # Blanks, commas and quotation marks only separate the words.
        return re.findall(r'[^\s,"]+', text)[: self.max_words]

    def filter_queryset(self, request, queryset, view):
        for word in self.get_search_terms(request):
            in_any_field = Q()
            for field in self.get_search_fields(view, request):
                found = Q(**{f"{field}__icontains": word})
                if "__" in field:
                    # EXISTS instead of a join. A project with two matching
                    # technologies comes once, and PostgreSQL does not read its
                    # long texts again for each of its technologies.
                    found = Exists(queryset.model.objects.filter(found, pk=OuterRef("pk")))
                in_any_field |= found
            queryset = queryset.filter(in_any_field)
        return queryset


class StableOrderingFilter(OrderingFilter):
    """
    ?ordering=, with the id added as the last field.

    Rows with the same value have no fixed order of their own, so a row could
    show up on two pages or on none.
    """

    def get_ordering(self, request, queryset, view):
        ordering = super().get_ordering(request, queryset, view)
        return [*ordering, "-id"] if ordering else ordering
