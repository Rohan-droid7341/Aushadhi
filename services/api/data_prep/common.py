# Owner: Vaidik (P3 / catalog normalization helpers)
"""Shared, deterministic normalization for the data-prep pipeline.

The LLM is never involved here: every value is derived from the raw file by
plain code. Raw files under data/raw/ are treated as read-only.
"""
import csv
import re
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

REPO = Path(__file__).resolve().parents[3]
RAW = REPO / "services/api/data/raw"
OUT = REPO / "services/api/data_out"


def normalize(value):
    """P1's definition (db/seed/import_catalog.py): lower-case, collapse whitespace."""
    return re.sub(r"\s+", " ", str(value or "").strip().lower())


def clean_salt(value):
    value = normalize(value)
    value = re.sub(r"[^0-9a-z%./+\- ]", " ", value)
    value = re.sub(r"\s+", " ", value).strip(" -./")
    return value


def clean_strength(value):
    """Keep a readable strength; units are canonicalised, never invented."""
    text = normalize(value).replace("µg", "mcg").replace("μg", "mcg")
    text = text.replace("gm", "g")
    text = re.sub(r"\s*/\s*", "/", text)
    text = re.sub(r"(?<=\d)\s*(mg|mcg|g|ml|iu|%)\b", r" \1", text)
    text = re.sub(r"\s+", " ", text).strip()
    if text in {"", "na", "n/a", "plain", "none", "null", "-"}:
        return ""
    return text


def split_composition(text):
    """Split a composition string on top-level commas only."""
    parts, current, depth = [], [], 0
    for char in str(text or ""):
        if char == "(":
            depth += 1
        elif char == ")":
            depth = max(0, depth - 1)
        if char == "," and depth == 0:
            parts.append("".join(current))
            current = []
        else:
            current.append(char)
    parts.append("".join(current))
    return [part for part in parts if part.strip()]


PART = re.compile(r"^(?P<salt>.*?)\s*(?:\((?P<strength>[^)]*)\))?\s*$")


def parse_composition(*fields):
    """Parse 'Salt (500mg)' parts from one or more raw composition columns."""
    composition = []
    for field in fields:
        for part in split_composition(field):
            match = PART.match(part.strip())
            if not match:
                continue
            salt = clean_salt(match.group("salt"))
            strength = clean_strength(match.group("strength") or "")
            if salt:
                composition.append({"salt": salt, "strength": strength})
    return composition


def salt_key(composition):
    """P1's definition: sorted salt:strength pairs (strength without spaces), '|'-joined."""
    return "|".join(sorted(
        f"{normalize(item['salt'])}:{normalize(item['strength']).replace(' ', '')}"
        for item in composition if item["salt"]))


def primary_strength(composition):
    seen = []
    for item in composition:
        if item["strength"] and item["strength"] not in seen:
            seen.append(item["strength"])
    return "+".join(seen)


FORM_PATTERNS = [
    ("tablet", r"\b(tablets?|tabs?|dt)\b"),
    ("capsule", r"\b(capsules?|caps?|rotacaps|respicaps|transcaps)\b"),
    ("syrup", r"\b(syrups?|syp|expectorant|linctus)\b"),
    ("suspension", r"\b(suspensions?|oral suspension)\b"),
    ("injection", r"\b(injections?|inj)\b"),
    ("infusion", r"\b(infusions?)\b"),
    ("drops", r"\b(drops?|eye drop)\b"),
    ("cream", r"\b(creams?)\b"),
    ("ointment", r"\b(ointments?)\b"),
    ("gel", r"\b(gels?|jelly)\b"),
    ("lotion", r"\b(lotions?)\b"),
    ("powder", r"\b(powders?|sachets?|granules)\b"),
    ("inhaler", r"\b(inhalers?|transhaler|respules|transpules)\b"),
    ("spray", r"\b(sprays?)\b"),
    ("patch", r"\b(patchs?|patches)\b"),
    ("suppository", r"\b(suppositor(y|ies)|pessaries)\b"),
    ("solution", r"\b(solutions?|wash|serum)\b"),
    ("shampoo", r"\b(shampoos?)\b"),
    ("soap", r"\b(soaps?)\b"),
    ("oil", r"\b(oils?)\b"),
    ("paste", r"\b(pastes?)\b"),
    ("kit", r"\b(kits?|combipack)\b"),
    ("emulsion", r"\b(emulsions?)\b"),
    ("lozenge", r"\b(lozenges?)\b"),
    ("foam", r"\b(foams?)\b"),
]


def detect_form(*values):
    text = " ".join(str(value or "") for value in values).lower()
    for form, pattern in FORM_PATTERNS:
        if re.search(pattern, text):
            return form
    return "other"


def stable_id(source, source_id):
    """Deterministic UUIDv5 for any source entity (medicine, store, ...).

    The namespace string is frozen: changing it would churn every id.
    """
    return str(uuid5(NAMESPACE_URL, f"https://sasta-dawa.in/medicine/{source}/{source_id}"))


# Backwards-compatible alias (older scripts imported medicine_id).
medicine_id = stable_id


def read_csv(path):
    with Path(path).open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def write_csv(path, rows, fields):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def money(value):
    try:
        return f"{float(str(value).replace('₹', '').replace(',', '').strip()):.2f}"
    except (TypeError, ValueError):
        return ""
