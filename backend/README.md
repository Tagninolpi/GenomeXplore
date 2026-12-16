# Backend

The backend is a [FastAPI](https://fastapi.tiangolo.com/) app (Python). It receives the requests of the frontend, downloads and transforms the NCBI data, stores the saved field mappings, builds the export of the genome file links and ENA raw data, and also serves the frontend files.

## Structure

```text
backend/
├── main.py                  # app entry point
├── routers/                 # HTTP routes (one file per feature)
│   ├── export.py            # "Export raw data" button
│   ├── field_mappings.py
│   └── ncbi.py
├── helpers/                 # logic used by the routers
│   ├── flatten.py
│   ├── mappings.py
│   ├── ncbi.py
│   ├── raw_cache.py
│   └── structure.py
├── artifact_links/          # links to the files of each genome (NCBI, GWH, Ensembl)
│   ├── common.py
│   ├── ncbi_links.py
│   ├── gwh_links.py
│   ├── ensembl_links.py
│   ├── export.py
│   ├── decisions_artifact_links.txt
│   └── tests/               # test notebooks + example JSON
├── raw_data/                # raw sequencing runs of each species (ENA) and choice of representative runs
│   ├── ena_runs.py
│   ├── select_runs.py
│   ├── raw_data_export.py
│   ├── decisions_raw_data.txt
│   └── tests/
├── final_export/            # one JSON per selection: genomes + links + raw data, joined by taxid
│   ├── final_export.py
│   ├── decisions_final_export.txt
│   └── tests/
└── storage/
    └── field_mappings.json  # saved field mappings
```

| Folder            | Role                                                                                         | Details                                                      |
| ----------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `routers/`        | Receive the frontend requests, check the input, return the answer                            | [routers/README.md](routers/README.md)                       |
| `helpers/`        | Download, count, transform and store the data                                                | [helpers/README.md](helpers/README.md)                       |
| `artifact_links/` | Links to the files of each genome (NCBI, GWH, Ensembl), read from the database folder pages  | [artifact_links/README.md](artifact_links/README.md)         |
| `raw_data/`       | Sequencing runs of a species from ENA, and the choice of the representative ones             | [raw_data/README.md](raw_data/README.md)                     |
| `final_export/`   | Joins genomes, links and raw data by taxid into one JSON file                                | [final_export/README.md](final_export/README.md)             |
| `storage/`        | Local file with the saved field mappings                                                     | [storage/README.md](storage/README.md)                       |


## How the scripts work together

Routers receive the requests and call the helpers, which do the work.

### 1. Get the structure of a search (Setup page)

```text
GET /api/ncbi/structure
 └─ routers/ncbi.py
     ├─ helpers/raw_cache.py ── (only if this search is not already stored) ──► helpers/ncbi.py ──► NCBI API
     └─ helpers/structure.py      count how many reports have each field
 ◄─ { taxid, refseq, total, structure }
```

### 2. Save, list or delete a field mapping (Setup page)

```text
POST / GET / DELETE /api/field-mappings
 └─ routers/field_mappings.py      checks the mapping (POST)
     └─ helpers/mappings.py ──► storage/field_mappings.json
```

### 3. Get the result table (Assembly table page)

```text
GET /api/ncbi/query
 └─ routers/ncbi.py
     ├─ helpers/mappings.py ──► storage/field_mappings.json     load the chosen mapping
     ├─ helpers/raw_cache.py ── (reuses the last search, else) ──► helpers/ncbi.py ──► NCBI API
     └─ helpers/flatten.py      keep only the mapped fields, one row per report
 ◄─ { total, columns, rows }
```

### 4. Export the genomes and their raw data (Assembly table page)

```text
POST /api/export  { taxid, refseq, accessions, data_types }
 └─ routers/export.py
     ├─ raw_data/ena_runs.py            check the data types
     ├─ routers/ncbi.py (_reports) ──► helpers/raw_cache.py     species taxid, name and assembly name of each accession
     └─ final_export/final_export.py    group the genomes by species (taxid)
         ├─ artifact_links/export.py ──► ncbi_links.py ──► NCBI folder pages    links to the files of each genome
         └─ raw_data/raw_data_export.py                                         once per species and data type
             ├─ ena_runs.py ──► ENA API                  all the runs of the species
             └─ select_runs.py                           keep the representative ones (max 10, rules)
 ◄─ { format, raw_data_selection, species, problems }
```

The cache is what links workflows 1, 3 and 4: a structure search followed by a query with the same taxid and RefSeq setting downloads the data from NCBI only once.

## `main.py`

Entry point of the web app (`uvicorn backend.main:app`).
It creates the FastAPI app, registers the routers and mounts the `frontend/` folder as static files, so the same server delivers the pages and the API.

## Extending the backend

- **New route**: add it to the router of the matching page, or create a new file in `routers/` and register it in `main.py` with `app.include_router(...)`.
- **New logic**: write it as a function in `helpers/` and keep the router limited to checking input and returning the result, so the logic can be reused and tested without the web server.
- **New genome database for the links**: add a `<source>_links.py` in `artifact_links/`, register it in `SCRIPTS` and `EXTRAS` in `artifact_links/export.py`, and give the genomes of that source to `final_export` (the export route currently builds only NCBI genomes).
- **New raw data type**: the types come from the list of ENA (`DATA_TYPES` in `raw_data/ena_runs.py`), so none to add. To change the selection rules, edit the constants in `raw_data/select_runs.py` (`MAX_RUNS`, `MIN_BASES`, `EXCLUDED_SOURCES`) and the README text that quotes them.
