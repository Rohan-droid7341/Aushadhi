# Owner: Vaidik (P3 / one-command data-prep runner)
"""Run the whole data-prep pipeline in dependency order.

Raw files must already be in services/api/data/raw/ (see README.md).
Task D is skipped with a message until dataset 3 is supplied.

    python services/api/data_prep/run_all.py          # full, including the slow eval
    python services/api/data_prep/run_all.py --fast   # skip the matcher evaluation
"""
import argparse
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE.parent / "data" / "raw"
DATASET3 = RAW / "medicine_details_hf.csv"
STEPS = [
    ("A normalized catalog", "prepare_catalog.py"),
    ("B Jan Aushadhi map", "prepare_jan_aushadhi.py"),
    ("4 OSM stores", "prepare_osm_stores.py"),
    ("C eval set", "build_eval_set.py"),
    ("C matcher evaluation", "eval_matcher.py"),
    ("F demo offers", "generate_offers.py"),
    ("E Rx work list", "rx_flags.py"),
    ("D medicine info seeds", "build_medicine_info.py"),
    ("G QA report", "qa_report.py"),
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fast", action="store_true", help="skip the slow matcher evaluation")
    args = parser.parse_args()
    for label, script in STEPS:
        if script == "eval_matcher.py" and args.fast:
            print(f"[skip] {label} (--fast)")
            continue
        if script == "build_medicine_info.py" and not DATASET3.exists():
            print(f"[skip] {label}: dataset 3 not supplied ({DATASET3})")
            continue
        print(f"[run ] {label}: {script}", flush=True)
        subprocess.run([sys.executable, str(HERE / script)], cwd=HERE, check=True)


if __name__ == "__main__":
    main()
