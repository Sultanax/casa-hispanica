# Biblioteca Gonzalo Sobejano website

A small static website for the library of Casa Hispánica (Department of Latin American and Iberian Cultures, Columbia University). It has two pages: an About page and a searchable catalog of the library's books. There is no server code or database, so it can be hosted on any static web host, and it also works when opened straight from a computer.

## Folder layout

```
biblioteca-sobejano/
├── index.html            About the library (home page)
├── catalog.html          Searchable catalog
├── css/
│   └── styles.css        Styles shared by both pages
├── js/
│   ├── common.js         Shared helpers (accent-insensitive search, escaping)
│   ├── home.js           Headline numbers on the home page
│   └── catalog.js        Search, period filter, sorting and paging
├── data/
│   ├── books.js          The catalog (generated, do not edit by hand)
│   └── fill-log.csv      Every value filled or changed when books.js was built
├── images/
│   └── laic-logo.png     Department logo
└── tools/
    ├── build_catalog.py  Builds data/books.js from the spreadsheet
    └── corrections.json  Hand-checked fixes and estimated years
```

## Viewing it

Open `index.html` in a browser. Nothing needs to be installed.

The catalog is stored as `data/books.js` instead of a `.json` file on purpose: browsers block pages opened from a computer (`file://`) from loading JSON files, but they do load scripts, so the site works both online and offline.

## Updating the catalog

When the spreadsheet changes, rebuild the data:

```
pip install openpyxl
python3 tools/build_catalog.py path/to/Biblioteca_Sobejano_cleaned.xlsx
```

This rewrites `data/books.js` and `data/fill-log.csv`. The spreadsheet must have a sheet named "Cleaned catalog" with the columns `orig_row`, `title`, `creators`, `publisher`, `publish_date`, `description` and `last_name`.

### How missing values are filled

1. Wording is tidied (for example "AA.VV" becomes "Various authors").
2. A year typed into the publisher field is moved to the year.
3. Fixes in `tools/corrections.json` are applied. These are matched by `orig_row` and only fill empty fields, unless the entry has a `replaces` value. Entries marked `"estimated": true` show "est." next to the year on the site.
4. Years written in the description (for example the issue dates of a journal) fill the year, as a range for multi-volume sets.
5. Anything still missing gets a placeholder: "Author unknown", "Various authors", "Publisher unknown" or "Date unknown".

To correct a book, fix the spreadsheet itself, or add or edit its entry in `tools/corrections.json`, then rebuild.

## Still to fill in

- `index.html`: the two paragraphs on the library's history (marked "Text to come"), opening hours and borrowing rules.
- Footer: confirm `laic@columbia.edu` is the right public contact address.
# casa-hispanica
