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
    "tablet": ("tablet", "tab", "dt", "md"),
    "capsule": ("capsule", "cap"),
    "syrup": ("syrup", "syp", "syr"),
    "suspension": ("suspension", "susp"),
    "injection": ("injection", "inj"),
    "ointment": ("ointment", "oint"),
    "cream": ("cream",),
    "drops": ("drops", "drop"),
}
STRENGTH = re.compile(r"\d+(?:\.\d+)?\s*(?:mg|mcg|ug|g|ml|iu|%)", re.I)


def normalize(text):
    text = unicodedata.normalize("NFKC", str(text or "")).lower()
    text = re.sub(r"[^a-z0-9%.]+", " ", text)
    words = [ABBREVIATIONS.get(word.strip("."), word.strip(".")) for word in text.split()]
    return " ".join(words).strip()


def strengths(text):
    """Canonical strength tokens, unit-normalised so text and catalog agree."""
    found = set()
    for token in STRENGTH.findall(str(text or "")):
        token = token.replace(" ", "").lower().replace("mcg", "ug").replace("µg", "ug")
        found.add(token)
    return found


def requested_forms(text):
    text = normalize(text)
    return {form for form, aliases in FORMS.items()
            if any(re.search(rf"\b{re.escape(alias)}\b", text) for alias in aliases)}


def match(text, catalog):
    text = normalize(text)
    want_strengths = strengths(text)
    want_forms = requested_forms(text)
    ranked = []
    for medicine in catalog:
        # Compare against every name the medicine is known by, not just the brand.
        names = [medicine.get("brand"), medicine.get("generic_name")]
        names += [part.get("salt") for part in medicine.get("composition") or []]
        names = [normalize(name) for name in names if name]
        score = max((WRatio(text, name) for name in names), default=0) / 100

        have_strengths = strengths(medicine.get("strength"))
        if want_strengths and have_strengths and not (want_strengths & have_strengths):
            score = min(score, 0.49)  # a strength conflict can never be confident
        if want_forms and medicine.get("form") not in want_forms:
            score = min(score, 0.49)

        if score >= 0.35:
            ranked.append(Candidate(medicine_id=medicine["medicine_id"], brand=medicine["brand"],
                                    score=round(score, 3)))
    ranked.sort(key=lambda candidate: (-candidate.score, candidate.brand))
    ranked = ranked[:5]
    confidence = ranked[0].score if ranked else 0
    margin = confidence - ranked[1].score if len(ranked) > 1 else confidence
    # Never auto-select an ambiguous or explicitly uncertain ("?") reading.
    confident = confidence >= 0.90 and margin >= 0.08 and "?" not in text
    return Match(medicine_id=ranked[0].medicine_id if confident else None,
                 candidates=ranked, confidence=confidence)
