# Owner: Vaidik (P3 / Task C: matcher evaluation)
"""Task C: score the real matcher against the labelled prescription lines.

Reports top-1, top-3 and review rate (a null selection means the UI must ask the
user to review). The >=85% top-1 target applies to positive lines only.
"""
import argparse
import json
import sys
from pathlib import Path
from uuid import UUID

# Allow running from the repo root, not only from services/api/.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import matching  # noqa: E402

from common import OUT, read_csv

TARGET = 0.85


def api_catalog(rows):
    catalog = []
    for row in rows:
        composition = json.loads(row["composition"])
        catalog.append({
            "medicine_id": UUID(row["medicine_id"]), "brand": row["brand"],
            "generic_name": composition[0]["salt"] if composition else "",
            "composition": composition, "salt_key": row["salt_key"],
            "strength": row["strength"], "form": row["form"],
        })
    return catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--gold", default=OUT / "eval" / "gold_prescription_lines.csv")
    parser.add_argument("--out", default=OUT / "eval" / "matcher_report")
    args = parser.parse_args()

    prepared = matching.prepare(api_catalog(read_csv(args.catalog)))
    stats = {}
    details = []
    for line in read_csv(args.gold):
        result = matching.match_prepared(line["raw_text"], prepared)
        expected = line["expected_medicine_id"]
        candidates = [str(candidate.medicine_id) for candidate in result.candidates]
        top1 = str(result.medicine_id) == expected if expected else result.medicine_id is None
        top3 = (expected in candidates[:3]) if expected else None
        review = result.medicine_id is None
        bucket = stats.setdefault(line["case_type"], {"lines": 0, "top1": 0, "top3": 0, "top3_n": 0,
                                                      "review": 0})
        bucket["lines"] += 1
        bucket["top1"] += int(top1)
        bucket["review"] += int(review)
        if top3 is not None:
            bucket["top3"] += int(top3)
            bucket["top3_n"] += 1
        details.append({"raw_text": line["raw_text"], "case_type": line["case_type"],
                        "expected": expected, "top1": str(result.medicine_id or ""),
                        "top1_correct": top1, "top3_correct": top3, "review": review,
                        "confidence": result.confidence})

    positives = [detail for detail in details if detail["expected"]]
    top1 = sum(detail["top1_correct"] for detail in positives) / len(positives)
    top3 = sum(1 for detail in positives if detail["top3_correct"]) / len(positives)
    review_rate = sum(detail["review"] for detail in details) / len(details)
    positive_review = sum(detail["review"] for detail in positives) / len(positives)
    report = {
        "catalog_size": len(prepared), "lines": len(details), "positives": len(positives),
        "top1_accuracy": round(top1, 4), "top3_recall": round(top3, 4),
        "review_rate_all": round(review_rate, 4), "review_rate_positives": round(positive_review, 4),
        "target": TARGET, "meets_target": top1 >= TARGET,
        "by_case_type": {case: {**value, "top1_rate": round(value["top1"] / value["lines"], 4),
                                "review_rate": round(value["review"] / value["lines"], 4)}
                         for case, value in stats.items()},
    }
    out = args.out
    report = {**report, "_owner": "Vaidik (P3 / Task C matcher evaluation)"}
    out.with_suffix(".json").write_text(json.dumps({**report, "details": details}, indent=2))
    out.with_suffix(".md").write_text(
        "<!-- Owner: Vaidik (P3 / Task C matcher evaluation) -->\n\n"
        "# Matcher evaluation\n\n"
        f"- Catalog size: {report['catalog_size']}\n- Lines: {report['lines']} "
        f"({report['positives']} positives)\n"
        f"- Top-1 accuracy (positives): **{report['top1_accuracy']:.1%}** "
        f"(target {TARGET:.0%}: {'PASS' if report['meets_target'] else 'FAIL'})\n"
        f"- Top-3 recall (positives): {report['top3_recall']:.1%}\n"
        f"- Review rate: {report['review_rate_all']:.1%} overall, "
        f"{report['review_rate_positives']:.1%} of positives\n\n"
        "| Case type | Lines | Top-1 | Review |\n|---|---|---|---|\n"
        + "\n".join(f"| {case} | {value['lines']} | {value['top1_rate']:.1%} | {value['review_rate']:.1%} |"
                    for case, value in report["by_case_type"].items())
        + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
