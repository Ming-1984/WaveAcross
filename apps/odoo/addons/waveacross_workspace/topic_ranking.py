"""Shared worker-local acceleration. Callers supply freshly authorized rows."""
from odoo.tools.lru import LRU

# BGE-M3 uses 1024 dimensions. At most 8 MiB of doubles per worker.
_vectors = LRU(1024)


def worker_cache(org):
    org.ensure_one()
    return _vectors, (org.env.cr.dbname, org.id)


def rank(org, text, items, **options):
    from answers import related_topic

    return related_topic(text, items, cache=worker_cache(org), **options)
