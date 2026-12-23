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
│   └── catalog.js        Search, sort and filter panel (year histogram and slider), paging
├── data/
│   ├── books.js          The catalog (generated, do not edit by hand)
│   └── fill-log.csv      Every value filled or changed when books.js was built
├── images/
│   └── laic-logo.png     Department logo
└── tools/
    ├── build_catalog.py  Builds data/books.js from the spreadsheet
    └── corrections.json  Hand-checked fixes and estimated years
```
