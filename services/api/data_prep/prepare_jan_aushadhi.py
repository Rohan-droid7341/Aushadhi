# Owner: Vaidik (P3 / Task B: Jan Aushadhi generic mapping)
"""Task B: map Jan Aushadhi generics to salt_key + strength + form.

Sources (raw, read-only):
  - PIB annexure PDF (official): S.No, Drug Code, Generic Name, Unit Size
  - sarkariyojana.com table: Drug Code, Generic Name, Unit Size, MRP, Group
Joined on Drug Code. The PIB name is authoritative; the site adds MRP/group.
Unmatched rows are written for manual review -- nothing is invented.
"""
import argparse
import html
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from collections import defaultdict

from rapidfuzz import fuzz, process

from common import (OUT, RAW, clean_salt, clean_strength, detect_form, normalize,
                    read_csv, write_csv)

TYPOS = {
    "cetrizine": "cetirizine", "levocetrizine": "levocetirizine",
    "tabelts": "tablets", "opthalmic": "ophthalmic",
}
STOPWORDS = {
    "tablet", "tablets", "tab", "capsule", "capsules", "cap", "syrup", "syp", "suspension",
    "oral", "injection", "inj", "gel", "cream", "ointment", "solution", "drops", "drop",
    "inhaler", "powder", "ip", "bp", "usp", "and", "with", "for", "of", "the", "per", "ml",
    "w", "w/w", "w/v", "paediatric", "pediatric", "sr", "pr", "forte", "plus", "kit",
    "intravenous", "infusion", "dispersible", "mouthwash", "prophylactic", "extended",
    "release", "nfi", "sugar", "free", "pen",
}
# Curated INN/spelling equivalents; only used to look a name up, never to invent one.
SYNONYMS = {"cephalexin": "cefalexin", "frusemide": "furosemide", "amoxicillin": "amoxycillin",
            "levocetirizine": "levocetirizine", "chlorphenamine": "chlorpheniramine"}
# Salt-form suffixes are stripped only for the lookup, not from the reported name.
SALT_SUFFIXES = {"hydrochloride", "sulphate", "sulfate", "sodium", "potassium", "calcium",
                 "gluconate", "dipropionate", "propionate", "maleate", "citrate", "tartrate",
                 "fumarate", "succinate", "acetate", "phosphate", "nitrate", "chloride",
                 "bromide", "iodide", "mesylate", "besylate", "tosylate", "diethylamine",
                 "valerate", "palmitate", "stearate", "hydrate", "dihydrate"}
STRENGTH = re.compile(
    r"\d+(?:\.\d+)?\s*(?:mg|mcg|µg|μg|g|ml|iu|%)\s*(?:w/w|w/v)?(?:\s*(?:/|per)\s*\d*\s*ml)?",
    re.I)


def fix_typos(text):
    words = normalize(text).split()
    return " ".join(TYPOS.get(word.strip(".,"), word) for word in words)


def parse_pib_pdf(pdf, work):
    """Read the official annexure by column x-position (108/172/244/673).

    The XML conversion is always regenerated from the PDF (never cached), so a
    stale conversion can never silently shadow a replaced source file.
    """
    work.mkdir(parents=True, exist_ok=True)
    xml = work / "jan_pib.xml"
    subprocess.run(["pdftohtml", "-xml", "-i", str(pdf), str(xml.with_suffix(""))],
                   check=True, capture_output=True)
    root = ET.parse(xml).getroot()
    entries, current = [], None
    for page in root.iter("page"):
        lines = defaultdict(lambda: defaultdict(list))
        for text in page.iter("text"):
            value = (text.text or "").strip()
            if not value:
                continue
            left, top = float(text.get("left", 0)), round(float(text.get("top", 0)))
            column = ("s" if left < 160 else "code" if left < 230
                      else "name" if left < 600 else "unit")
            lines[top][column].append(value)
        for top in sorted(lines):
            line = {column: " ".join(values).strip() for column, values in lines[top].items()}
            if any(re.search(r"S\. No\.|Drug|Code|Generic Name|Unit Size|Annexure|list of 2110",
                             value) for value in line.values()):
                continue
            if re.fullmatch(r"\d+", line.get("s", "")):
                current = {"s_no": int(line["s"]), "drug_code": int(line.get("code", 0) or 0),
                           "generic_name": line.get("name", ""), "unit_size": line.get("unit", "")}
                entries.append(current)
            elif current:
                current["generic_name"] = f"{current['generic_name']} {line.get('name', '')}".strip()
                current["unit_size"] = f"{current['unit_size']} {line.get('unit', '')}".strip()
    return entries


def parse_site_html(path):
    text = path.read_text(encoding="utf-8", errors="replace")
    rows = []
    for table in re.findall(r"<table.*?</table>", text, re.I | re.S):
        for row in re.findall(r"<tr.*?</tr>", table, re.I | re.S):
            cells = [html.unescape(re.sub(r"<[^>]+>", "", cell)).strip()
                     for cell in re.findall(r"<t[hd].*?</t[hd]>", row, re.I | re.S)]
            if len(cells) == 5 and cells[0].isdigit():
                rows.append({"drug_code": int(cells[0]), "generic_name": cells[1],
                             "unit_size": cells[2], "mrp": cells[3], "group_name": cells[4]})
    return rows


def salt_vocabulary(catalog_path):
    salts = set()
    for row in read_csv(catalog_path):
        for item in json.loads(row["composition"] or "[]"):
            if item.get("salt"):
                salts.add(item["salt"])
    vocabulary = sorted(salts)
    index = {}
    for salt in vocabulary:
        index.setdefault(salt, salt)
        base = " ".join(word for word in salt.split() if word not in SALT_SUFFIXES)
        if base:
            index.setdefault(base, salt)
    return vocabulary, index


def match_salt(candidate, vocabulary, index):
    if candidate in index:
        return index[candidate], 1.0
    base = " ".join(word for word in candidate.split() if word not in SALT_SUFFIXES)
    if base in index:
        return index[base], 0.95
    synonym = " ".join(SYNONYMS.get(word, word) for word in base.split())
    if synonym in index:
        return index[synonym], 0.95
    best = process.extractOne(base or candidate, vocabulary, scorer=fuzz.WRatio)
    return (best[0], round(best[1] / 100, 3)) if best else ("", 0.0)


def parse_generic(text, vocabulary, index):
    text = fix_typos(text)
    form = detect_form(text)
    strengths = [clean_strength(value) for value in STRENGTH.findall(text)]
    remainder = STRENGTH.sub(" ", text)
    chunks = []
    for chunk in re.split(r",|\band\b|\+", remainder):
        words = [word for word in re.sub(r"[^0-9a-z%./\- ]", " ", chunk).split()
                 if word not in STOPWORDS and not re.fullmatch(r"\d+", word)]
        if words:
            chunks.append(words)

    salts, notes = [], []
    for chunk in chunks:
        candidate = clean_salt(" ".join(chunk))
        if not candidate:
            continue
        catalog_salt, similarity = match_salt(candidate, vocabulary, index)
        salts.append({"parsed": candidate,
                      "catalog_salt": catalog_salt if similarity >= 0.8 else "",
                      "similarity": similarity})
    if len(strengths) == len(salts):
        for salt, strength in zip(salts, strengths):
            salt["strength"] = strength
    else:
        for index, salt in enumerate(salts):
            salt["strength"] = strengths[index] if index < len(strengths) else ""
        if strengths:
            notes.append(f"{len(salts)} salts vs {len(strengths)} strengths; paired in order")
        else:
            notes.append("no strength parsed")

    similarities = [salt["similarity"] for salt in salts] or [0]
    confidence = round(min(similarities)
                       - (0.10 if any(not salt["strength"] for salt in salts) else 0)
                       - (0.05 if form == "other" else 0), 3)
    confidence = max(0.0, confidence)
    salt_key = "|".join(sorted(f"{salt['catalog_salt'] or salt['parsed']}:"
                               f"{normalize(salt['strength']).replace(' ', '')}"
                               for salt in salts))
    status = "mapped" if confidence >= 0.8 and salts else "unmatched"
    return {
        "salts": json.dumps([{k: salt[k] for k in ("parsed", "catalog_salt", "similarity", "strength")}
                            for salt in salts], separators=(",", ":")),
        "strength": "+".join(dict.fromkeys(s["strength"] for s in salts if s["strength"])),
        "form": form, "salt_key": salt_key if status == "mapped" else "", "confidence": confidence,
        "status": status,
        "notes": "; ".join(notes),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", default=RAW / "jan_aushadhi_pib.pdf")
    parser.add_argument("--html", default=RAW / "jan_aushadhi_sarkariyojana.html")
    parser.add_argument("--catalog", default=OUT / "medicine_normalized.csv")
    parser.add_argument("--work", default=OUT / "work")
    parser.add_argument("--out", default=OUT / "jan_aushadhi_map.csv")
    parser.add_argument("--unmatched", default=OUT / "jan_aushadhi_unmatched.csv")
    args = parser.parse_args()

    pib = parse_pib_pdf(args.pdf, args.work)
    site = {row["drug_code"]: row for row in parse_site_html(args.html)}
    vocabulary, index = salt_vocabulary(args.catalog)
    rows = []
    for entry in pib:
        extra = site.get(entry["drug_code"], {})
        parsed = parse_generic(entry["generic_name"], vocabulary, index)
        mrp = (extra.get("mrp") or "").replace(",", "").strip()
        rows.append({
            "drug_code": entry["drug_code"], "s_no": entry["s_no"],
            "generic_name_pib": fix_typos(entry["generic_name"]),
            "generic_name_site": fix_typos(extra.get("generic_name", "")),
            "unit_size": normalize(entry["unit_size"]),
            "mrp": "" if mrp in {"", "0", "0.0", "0.00"} else mrp,
            "group_name": normalize(extra.get("group_name", "")),
            **parsed,
        })
    fields = ["drug_code", "s_no", "generic_name_pib", "generic_name_site", "unit_size", "mrp",
              "group_name", "salts", "strength", "form", "salt_key", "confidence", "status", "notes"]
    write_csv(args.out, rows, fields)
    unmatched = [row for row in rows if row["status"] != "mapped"]
    write_csv(args.unmatched, unmatched, fields)
    print(json.dumps({
        "pib_entries": len(pib), "site_rows": len(site), "salt_vocabulary": len(vocabulary),
        "joined_on_drug_code": sum(1 for row in rows if row["drug_code"] in site),
        "mapped": len(rows) - len(unmatched), "unmatched": len(unmatched),
        "pct_mapped": round(100 * (len(rows) - len(unmatched)) / len(rows), 2),
        "mrp_missing": sum(1 for row in rows if not row["mrp"]),
        "out": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
