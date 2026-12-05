# Owner: Vaidik (P3 / deterministic matching and duplicate-salt checks)
import re
import unicodedata
from rapidfuzz.fuzz import WRatio
from .models import Match, Candidate

# Common pharmacy shorthand. Expansion is symmetric: catalog text is normalised
# with the same table, so "Tab" and "tablet" compare as one form.
ABBREVIATIONS = {
    "tab": "tablet", "tabs": "tablet", "cap": "capsule", "caps": "capsule",
    "syp": "syrup", "syr": "syrup", "susp": "suspension", "inj": "injection",
    "oint": "ointment", "dt": "tablet", "md": "tablet",
}
FORMS = {
    "tablet": ("tablet", "tablets", "tab", "tabs", "dt", "md"),
    "capsule": ("capsule", "capsules", "cap", "caps"),
    "syrup": ("syrup", "syrups", "syp", "syr"),
    "suspension": ("suspension", "suspensions", "susp"),
    "injection": ("injection", "injections", "inj"),
    "ointment": ("ointment", "ointments", "oint"),
    "cream": ("cream", "creams"),
    "drops": ("drops", "drop"),
}
STRENGTH = re.compile(r"\d+(?:\.\d+)?\s*(?:mg|mcg|µg|μg|ug|g|ml|iu|%)", re.I)


def normalize(text):
    text = unicodedata.normalize("NFKC", str(text or "")).lower()
    # Keep letters from any script (Hindi is in scope) plus decimals and percent.
    text = re.sub(r"[^\w%.]+", " ", text)
    words = [ABBREVIATIONS.get(word.strip("."), word.strip(".")) for word in text.split()]
    return " ".join(words).strip()


def strengths(text):
    """Canonical strength tokens, unit-normalised so text and catalog agree."""
    found = set()
    for token in STRENGTH.findall(str(text or "")):
        token = token.replace(" ", "").lower()
        for micro in ("mcg", "µg", "μg"):
            token = token.replace(micro, "ug")
        found.add(token)
    return found


def requested_forms(text):
    text = normalize(text)
    return {form for form, aliases in FORMS.items()
            if any(re.search(rf"\b{re.escape(alias)}\b", text) for alias in aliases)}


def prepare(catalog):
    """Pre-normalize a catalog once (the eval harness reuses it across lines)."""
    prepared = []
    for medicine in catalog:
        names = [medicine.get("brand"), medicine.get("generic_name")]
        names += [part.get("salt") for part in medicine.get("composition") or []]
        prepared.append((
            medicine,
            [normalize(name) for name in names if name],
            strengths(medicine.get("strength")),
            medicine.get("form"),
        ))
    return prepared


def match(text, catalog):
    return match_prepared(text, prepare(catalog))


def match_prepared(text, prepared):
    uncertain = "?" in str(text)
    text = normalize(text)
    want_strengths = strengths(text)
    want_forms = requested_forms(text)
    ranked = []
    for medicine, names, have_strengths, form in prepared:
        score = max((WRatio(text, name) for name in names), default=0) / 100

        if want_strengths and have_strengths and not (want_strengths & have_strengths):
            score = min(score, 0.49)  # a strength conflict can never be confident
        if want_forms and form not in want_forms:
            score = min(score, 0.49)

        if score >= 0.35:
            ranked.append(Candidate(medicine_id=medicine["medicine_id"], brand=medicine["brand"],
                                    score=round(score, 3)))
    ranked.sort(key=lambda candidate: (-candidate.score, candidate.brand))
    ranked = ranked[:5]
    confidence = ranked[0].score if ranked else 0
    margin = confidence - ranked[1].score if len(ranked) > 1 else confidence
    # An exact unique name wins even when a similar sibling exists.
    exact = bool(ranked) and confidence == 1.0 and (len(ranked) == 1 or ranked[1].score < 1.0)
    # Never auto-select an ambiguous or explicitly uncertain ("?") reading.
    confident = (exact or (confidence >= 0.90 and margin >= 0.05)) and not uncertain
    return Match(medicine_id=ranked[0].medicine_id if confident else None,
                 candidates=ranked, confidence=confidence)
