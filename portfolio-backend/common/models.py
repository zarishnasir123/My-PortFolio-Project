from django.db import models


class TimeStampedModel(models.Model):
    """
    Adds created_at and updated_at to a model.

    It is abstract, so Django creates no table for it.
    """

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
