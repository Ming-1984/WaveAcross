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


def _normalized(text):
    return unicodedata.normalize("NFKC", text).strip().casefold()


def _mentions(text, rows):
    for row in rows:
        title = _normalized(row["title"])
        if not title or title not in text:
            continue
        pattern = re.escape(title)
        if title.isascii():
            # "AI" inside "explain" is not a topic mention.
            pattern = r"(?<![a-z0-9])" + pattern + r"(?![a-z0-9])"
        match = re.search(pattern, text)
        if match:
            yield row, match.span()


def named_topics(question, rows):
    return [row for row, _ in _mentions(_normalized(question), rows)]


def rank_evidence(org, text, rows, deadline, *, nearby=None, recording=False):
    """Check ambiguity across the whole source before ranking a passage."""
    normalized = _normalized(text)
    mentions = list(_mentions(normalized, rows))
    named = [row for row, _ in mentions]
    if len(named) > 1 or not rows:
        return None, named
    if recording and mentions:
        from waveacross_runtime.inference import QUERY_CHARS

        start, end = mentions[0][1]
        if end > QUERY_CHARS:
            # A late agenda heading can locate evidence but cannot itself support a match.
            lead = normalized[max(0, start - 16):start]
            text = (lead + " " + normalized[end:end + QUERY_CHARS])[:QUERY_CHARS]
    index = rank(org, text, rows, deadline=deadline, evidence=True, nearby=None if named else nearby)
    if index is None or (named and rows[index] != named[0]):
        return None, named
    return index, []
