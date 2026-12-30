"""Shared worker-local acceleration. Callers supply freshly authorized rows."""
import re
import unicodedata

from odoo.tools.lru import LRU

# BGE-M3 uses 1024 dimensions. At most 8 MiB of doubles per worker.
_vectors = LRU(1024)


def worker_cache(org):
    org.ensure_one()
    return _vectors, (org.env.cr.dbname, org.id)


def rank(org, text, items, **options):
    from waveacross_runtime.inference import related_topic

    return related_topic(text, items, cache=worker_cache(org), **options)


def named_topics(question, rows):
    def normalized(text):
        return unicodedata.normalize("NFKC", text).strip().casefold()

    text = normalized(question)

    def mentioned(title):
        # Avoid treating "AI" inside "explain" as a change of topic.
        if not title or title not in text:
            return False
        if not title.isascii():
            return True
        return re.search(r"(?<![a-z0-9])" + re.escape(title) + r"(?![a-z0-9])", text)

    return [row for row in rows if mentioned(normalized(row["title"]))]


def rank_evidence(org, text, rows, deadline, *, nearby=None):
    """Explicit mentions always take precedence over a similarity sort."""
    named = named_topics(text, rows)
    if len(named) > 1 or not rows:
        return None, named
    index = rank(org, text, rows, deadline=deadline, evidence=True, nearby=None if named else nearby)
    if index is None or (named and rows[index] != named[0]):
        return None, named
    return index, []
