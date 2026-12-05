# Owner: Vaidik (P3 / Task C: labelled prescription-line evaluation set)
"""Task C: build ~100 labelled prescription lines from the normalized catalog.

Labels are the ground truth, not the matcher's output: a positive keeps the
source medicine id even when the noisy variant is hard, and an ambiguous or
explicitly uncertain line is labelled null with needs_review=true.
"""
import argparse
import json
import random
import re

from common import OUT, read_csv, write_csv

FIELDS = ["raw_text", "expected_medicine_id", "needs_review", "case_type", "source_medicine_id", "notes"]
FORMS = {"tablet": "tab", "capsule": "cap", "syrup": "syp"}


def eligible(rows):
    counts = {}
    for row in rows:
        counts[row["brand"]] = counts.get(row["brand"], 0) + 1
    result, seen = [], set()
    for row in rows:
        composition = json.loads(row["composition"])
        if (len(composition) != 1 or not row["strength"] or row["is_discontinued"] == "true"
                or row["form"] not in FORMS or len(row["brand"]) < 8
                or counts[row["brand"]] != 1  # otherwise the expected id is genuinely ambiguous
                or row["salt_key"] in seen):
            continue
        seen.add(row["salt_key"])
        result.append(row)
    return result


def misspell(text):
    words = re.findall(r"[a-z]{5,}", text)
    if not words:
        return text + "x"
    word = max(words, key=len)
    index = len(word) // 2
    broken = word[:index] + word[index + 1] + word[index] + word[index + 2:]
    return text.replace(word, broken, 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--out", default=OUT / "eval" / "gold_prescription_lines.csv")
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()

    rows = eligible(read_csv(args.catalog))
    all_rows = read_csv(args.catalog)
    rng = random.Random(args.seed)
    base = rng.sample(rows, 70)
    lines = []
    for index, row in enumerate(base):
        form = row["form"]
        variant = index % 4
        if variant == 0:
            text, case = row["brand"], "exact"
        elif variant == 1:
            text, case = re.sub(rf"\b{form}\b", FORMS[form], row["brand"]), "abbreviation"
        elif variant == 2:
            text, case = misspell(row["brand"]), "misspelling"
        else:
            text, case = f"{row['brand']} ip", "noise"
        lines.append({"raw_text": text, "expected_medicine_id": row["medicine_id"],
                      "needs_review": "false", "case_type": case,
                      "source_medicine_id": row["medicine_id"], "notes": row["salt_key"]})

    # Ambiguous: salt + strength with no brand -> several brands tie.
    by_salt = {}
    for row in all_rows:
        if row["salt_key"] and row["strength"] and row["is_discontinued"] != "true":
            by_salt.setdefault((row["salt_key"], row["form"]), []).append(row)
    ambiguous = [group for group in by_salt.values() if len(group) > 1]
    for group in rng.sample(ambiguous, min(15, len(ambiguous))):
        row = group[0]
        lines.append({"raw_text": f"{row['salt_key'].split(':')[0]} {row['strength']} {row['form']}",
                      "expected_medicine_id": "", "needs_review": "true", "case_type": "ambiguous",
                      "source_medicine_id": "", "notes": f"{len(group)} brands share {row['salt_key']}"})

    # Explicit uncertainty and other negatives.
    negatives = [("?mox 500", "uncertain_marker"), ("? paracetamol 500 mg tablet", "uncertain_marker"),
                 ("zzz unknown medicine 999 mg", "unknown"), ("", "empty"),
                 ("take two tablets daily", "no_medicine")]
    for text, case in negatives:
        lines.append({"raw_text": text, "expected_medicine_id": "", "needs_review": "true",
                      "case_type": case, "source_medicine_id": "", "notes": ""})
    # Brand with a conflicting strength or form: must not be selected.
    for row in rng.sample(rows, 5):
        source_strengths = set(re.findall(r"\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)", row["strength"]))
        other = next(r for r in rows if r["salt_key"] != row["salt_key"]
                     and set(re.findall(r"\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)", r["strength"])) - source_strengths)
        strength = re.search(r"\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)", other["strength"])
        if strength:
            stem = re.sub(r"\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)", "", row["brand"]).strip()
            lines.append({"raw_text": f"{stem} {strength.group(0)}",
                          "expected_medicine_id": "", "needs_review": "true", "case_type": "strength_conflict",
                          "source_medicine_id": row["medicine_id"], "notes": other["salt_key"]})
    for row in rng.sample(rows, 5):
        wrong = next(form for form in ("syrup", "injection", "cream") if form != row["form"])
        stem = re.sub(rf"\b{row['form']}\b", "", row["brand"]).strip()
        lines.append({"raw_text": f"{stem} {wrong}",
                      "expected_medicine_id": "", "needs_review": "true", "case_type": "form_conflict",
                      "source_medicine_id": row["medicine_id"], "notes": f"source form {row['form']}"})

    lines = lines[:100]
    write_csv(args.out, lines, FIELDS)
    print(json.dumps({"lines": len(lines), "positives": sum(1 for line in lines if line["expected_medicine_id"]),
                      "null_labels": sum(1 for line in lines if not line["expected_medicine_id"]),
                      "case_types": {case: sum(1 for line in lines if line["case_type"] == case)
                                     for case in dict.fromkeys(line["case_type"] for line in lines)},
                      "out": str(args.out)}, indent=2))


if __name__ == "__main__":
    main()
