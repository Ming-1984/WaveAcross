"""Literal, multilingual matching over fields already visible to this reader."""
from unicodedata import normalize


def terms(text):
    return normalize("NFKC", text).casefold().split()


def matches(words, topic, excerpts=()):
    fields = (topic["title"], topic["finding"], topic["conditions"])
    text = normalize("NFKC", " ".join((*fields, *excerpts))).casefold()
    return all(word in text for word in words)
