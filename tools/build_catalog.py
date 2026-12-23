#!/usr/bin/env python3
"""Build the website's catalog data from the cleaned Sobejano spreadsheet.

Usage:
    python3 tools/build_catalog.py path/to/Biblioteca_Sobejano_cleaned.xlsx

Writes:
    data/books.js       the catalog the website loads
    data/fill-log.csv   every value that was filled or changed, and why

Each book keeps four fields: title, creators, publisher and year.
Missing values are filled in this order:
    1. tidy wording (e.g. "AA.VV" becomes "Various authors")
    2. years written inside the publisher field
    3. hand-checked fixes and estimates from tools/corrections.json
    4. years written in the description
    5. placeholders ("Author unknown", "Publisher unknown", "Date unknown")

Requires: pip install openpyxl
"""
import argparse
import csv
import json
import re
import unicodedata
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SHEET = "Cleaned catalog"
FIELD = {"title": "t", "creators": "c", "publisher": "p", "year": "y"}

PLACEHOLDER_AUTHORS = ("Author unknown", "Various authors")
EDITION_SUFFIX = re.compile(r"\s*\((Spanish|German|English|French|Portuguese|Catalan|Italian) Edition\)")
VARIOUS = re.compile(r"(V\.?\s*V\.?\s*A\.?\s*A|A\.?\s*A\.?\s*V\.?\s*V)\.?", re.I)
YEAR = re.compile(r"(?<!\d)(1[5-9]\d\d|20[0-2]\d)(?!\d)")
YEAR_AT_END = re.compile(r"(.*?)[,\s]*\b(1[5-9]\d\d|20[0-2]\d)\s*")
# Titles of journals, proceedings and tributes, which get "Various authors" when no author is listed
COLLECTIVE = re.compile(
    r"^(boletin|revista|cuadernos|actas|homenaje|norte|poetry|anales|bibliografia de|hispanic notes"
    r"|leon felipe$|manuel de cervantes|la coronica|lirica|triple cross)", re.I)
CREATOR_WORDING = {
    "(Varios)": "Various authors", "Varios": "Various authors",
    "Unknown": "Author unknown", "unknown author": "Author unknown",
    "anonimo": "Anónimo", "Anonimo": "Anónimo",
    "Cela, Camilo Jose, Camilo José Cela, Camilo José Cela": "Camilo José Cela",
}


def ascii_fold(text):
    return unicodedata.normalize("NFD", str(text or "")).encode("ascii", "ignore").decode()


def sort_key(text):
    return re.sub(r"[^a-z0-9]", "", ascii_fold(text).lower())


def text(value):
    return "" if value is None else str(value).strip()


def load_rows(xlsx):
    sheet = openpyxl.load_workbook(xlsx, data_only=True)[SHEET]
    values = list(sheet.iter_rows(values_only=True))
    header = values[0]
    rows = []
    for raw in values[1:]:
        d = dict(zip(header, raw))
        rows.append({
            "id": d["orig_row"], "t": text(d["title"]), "c": text(d["creators"]),
            "p": text(d["publisher"]), "y": text(d["publish_date"])[:4],
            "desc": text(d["description"]), "last": text(d["last_name"]), "est": False,
        })
    return rows


def build(xlsx):
    rows = load_rows(xlsx)
    by_id = {r["id"]: r for r in rows}
    log = []

    def note(r, field, before, after, why):
        log.append([r["id"], r["t"], field, before, after, why])

    # 1. Tidy wording
    for r in rows:
        r["t"] = EDITION_SUFFIX.sub("", r["t"]).strip()
        new = "Various authors" if VARIOUS.fullmatch(r["c"]) else CREATOR_WORDING.get(r["c"])
        if new:
            note(r, "creators", r["c"], new, "Standardised wording")
            r["c"] = new

    # 2. Years written inside the publisher field
    for r in rows:
        m = YEAR_AT_END.fullmatch(r["p"])
        if m:
            publisher = m.group(1).strip(" ,")
            note(r, "publisher", r["p"], publisher or "(blank)", "Year removed from publisher field")
            if not r["y"]:
                r["y"] = m.group(2)
                note(r, "year", "", r["y"], "Year was written in the publisher field")
            r["p"] = publisher

    # 3. Hand-checked fixes and estimates
    for fix in json.loads((ROOT / "tools" / "corrections.json").read_text(encoding="utf-8")):
        r = by_id.get(fix["orig_row"])
        if r is None:
            print(f"warning: row {fix['orig_row']} ({fix['title']}) is not in the spreadsheet; skipped")
            continue
        key = FIELD[fix["field"]]
        if r[key] and "replaces" not in fix:
            continue  # the spreadsheet now has its own value
        note(r, fix["field"], r[key], fix["value"], fix["note"])
        r[key] = fix["value"]
        if fix.get("estimated"):
            r["est"] = True

    # 4. Years written in the description
    for r in rows:
        if r["p"].endswith(", c."):
            note(r, "publisher", r["p"], r["p"][:-4], "Tidied")
            r["p"] = r["p"][:-4]
        if not r["y"]:
            years = sorted({int(y) for y in YEAR.findall(r["desc"])})
            if years:
                r["y"] = str(years[0]) if len(years) == 1 else f"{years[0]}–{years[-1]}"
                note(r, "year", "", r["y"], "Year(s) taken from the description")

    # 5. Placeholders
    for r in rows:
        if not r["c"]:
            r["c"] = "Various authors" if COLLECTIVE.search(ascii_fold(r["t"])) else "Author unknown"
            note(r, "creators", "", r["c"], "Placeholder")
        if not r["p"] or r["p"].lower() in ("n/a", "na"):
            note(r, "publisher", r["p"], "Publisher unknown", "Placeholder")
            r["p"] = "Publisher unknown"
        if not r["y"]:
            r["y"] = "Date unknown"
            note(r, "year", "", r["y"], "Placeholder")

    books = []
    for r in rows:
        if r["c"] in PLACEHOLDER_AUTHORS:
            author_key = "zzz"
        elif r["last"] and not r["last"].startswith("("):
            author_key = sort_key(r["last"])
        else:
            author_key = sort_key(r["c"])
        book = {"t": r["t"], "c": r["c"], "p": r["p"], "y": r["y"], "k": author_key}
        if r["est"]:
            book["e"] = 1
        books.append(book)
    # Titles that start with a number go after the alphabetical ones
    books.sort(key=lambda b: (b["t"][:1].isdigit(), int(re.match(r"\d*", b["t"]).group() or 0), sort_key(b["t"])))
    return books, log


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("spreadsheet", help="the cleaned catalog .xlsx (sheet 'Cleaned catalog')")
    args = parser.parse_args()

    books, log = build(args.spreadsheet)
    data = json.dumps(books, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    (ROOT / "data" / "books.js").write_text(
        "// Generated by tools/build_catalog.py. Do not edit by hand.\n"
        "// Fields: t title, c creators, p publisher, y year, k author sort key, e year is estimated.\n"
        f"window.SOBEJANO_BOOKS = {data};\n", encoding="utf-8")
    with open(ROOT / "data" / "fill-log.csv", "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(["orig_row", "title", "field", "before", "after", "why"])
        writer.writerows(log)
    print(f"Wrote {len(books)} books to data/books.js and {len(log)} changes to data/fill-log.csv")


if __name__ == "__main__":
    main()
