# Owner: Vaidick (P3 / deterministic matching and duplicate-salt checks)
import re
import unicodedata
from rapidfuzz.fuzz import WRatio
from .models import Match, Candidate


def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text).lower()).strip()


def match(text, catalog):
    text = normalize(text)
    strengths = set(re.findall(r"\d+(?:\.\d+)?\s*(?:mg|mcg|ml|g)\b", text))
    strengths = {s.replace(" ", "") for s in strengths}
    forms = {"tablet": ("tablet", "tab"), "capsule": ("capsule", "cap"),
             "syrup": ("syrup",), "cream": ("cream",), "injection": ("injection", "inj")}
    requested = {form for form, aliases in forms.items()
                 if any(re.search(rf"\b{a}\b", text) for a in aliases)}
    ranked = []
    for m in catalog:
        score = WRatio(text, normalize(m["brand"])) / 100
        mismatch = (strengths and normalize(m["strength"]).replace(" ", "") not in strengths
                    or requested and m["form"] not in requested)
        if mismatch:
            score = min(score, 0.49)
        if score >= 0.35:
            ranked.append(Candidate(medicine_id=m["medicine_id"], brand=m["brand"], score=round(score, 3)))
    ranked.sort(key=lambda c: (-c.score, c.brand))
    ranked = ranked[:5]
    confidence = ranked[0].score if ranked else 0
    margin = confidence - ranked[1].score if len(ranked) > 1 else confidence
    confident = confidence >= 0.90 and margin >= 0.08 and "?" not in text
    return Match(medicine_id=ranked[0].medicine_id if confident else None,
                 candidates=ranked, confidence=confidence)
