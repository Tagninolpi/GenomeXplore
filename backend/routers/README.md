# Routers

Routers receive the requests sent by the frontend, check the input and call the helpers. They contain very little logic: the work is done in [`helpers/`](../helpers/README.md) and in the export packages (`artifact_links/`, `raw_data/`, `final_export/`); the [backend README](../README.md#how-the-scripts-work-together) shows which scripts each route calls. The three routers are registered in `main.py`.

When a request fails, the router answers with an error message. The frontend (`js/api.js`) displays it in red in the status line of the page. The messages of each router are listed below.

| Router              | Route prefix          | Used by (frontend)                                                     |
| ------------------- | --------------------- | ---------------------------------------------------------------------- |
| `field_mappings.py` | `/api/field-mappings` | `store.js`: mapping list on both pages, add and remove                 |
| `ncbi.py`           | `/api/ncbi`           | `setup_field_mapping.js` (`/structure`) and `assembly_table.js` (`/query`) |
| `export.py`         | `/api/export`         | `assembly_table.js`: **Export raw data** button (the data types menu and the export) |

---

# field_mappings.py

Manages the saved field mappings. The router never touches the JSON file itself: every read and write goes through `helpers/mappings.py` (file format in [`storage/`](../storage/README.md)).

## Validation

- **`MappingIn`**: the format of a mapping sent by the frontend (`name`, `total` ≥ 1, `taxid` digits only, `refseq` true/false, `structure`). A request that does not match is refused.
- **`structure_error(node, total)`**: checks the `structure` recursively. No branch may be empty, and every leaf must be a whole number count between 1 and `total` (the number of reports of the original search). It returns an error message, or `None` if the structure is valid.

## Endpoints

| Method   | Calls                 | What it does                                                                                                                      |
| -------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `mappings.list_all()` | Returns all the saved mappings as a list (`name`, `total`, `taxid`, `refseq`, `structure`), in creation order.                    |
| `POST`   | `mappings.add()`      | Validates the mapping (`MappingIn` and `structure_error`), then saves it. Returns the saved mapping.                              |
| `DELETE` | `mappings.delete()`   | Removes the mapping whose name is given in the query parameter `name`. Returns nothing.                                           |

## Error messages

| When                                                                     | Message                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------- |
| `POST`: a branch of the structure has no field                           | `a branch of the structure is empty`                     |
| `POST`: a leaf is not a valid count                                      | `"<field>" must be a count between 1 and <total>`        |
| `POST`: the name is already used                                         | `A mapping named "<name>" already exists`                |
| `POST`: wrong format (`MappingIn`: missing name, taxid not digits...)    | Automatic validation error, shown as a generic "Request failed" message |
| `DELETE`: the name does not exist                                        | `No mapping named "<name>"`                              |

## How the page copy and the file stay identical

- The JSON file is the reference copy: it keeps the mappings after a page refresh, a disconnection or a server restart.
- The frontend (`store.js`) fetches the list **once** with `GET` and keeps it in memory, so selecting a mapping never needs a request.
- After a `POST` or `DELETE`, `store.js` updates its own copy **only once the backend has confirmed success**, then refreshes the list on screen. A failed request changes nothing, so the page and the file always agree.
- Duplicate names are refused twice: by the Setup page before sending, and by the backend as the final check.

---

# export.py

Builds the export of the genomes of the table: the links to their files and representative raw data runs. The route does the checks and gets the species information from the cache, then hands the work to [`final_export/`](../final_export/) (see its README).

## Validation

**`ExportIn`**: the format of the request sent by the **Export raw data** button: `taxid` (digits only), `refseq` (true/false), `accessions` (at least one) and `data_types` (at least one, `RNA-Seq` by default). A request that does not match is refused. The data types are checked before any long work (`check_data_type`, case does not matter), so a typo is refused straight away.

## Endpoints

### `GET /data-types`

Returns the list of the data types known by ENA (RNA-Seq, ChIP-Seq, Hi-C...). The frontend uses it to fill the menu of the export window.

### `POST /`

1. Checks the data types.
2. Gets the raw reports of the search (`taxid`, `refseq`) with `_reports` from `routers/ncbi.py`: from the cache if the search was just made, otherwise downloaded again.
3. For each accession, reads its species taxid, species name and assembly name from the report. The taxid is the one of the genome's own species, not the taxid of the search (e.g. `9397` = all bats). An accession that is not in the reports goes into `problems`.
4. Calls `build_final_export(genomes, data_types)`, which gets the links and the raw data and returns the whole export.
5. Returns the export: `{ format, format_version, created, raw_data_selection, species, problems }`.

This route is slow: it queries the NCBI folder pages and ENA once per genome or species, with pauses. The frontend warns above 20 assemblies.

## Error messages

| When                                                                | Message                                                                                  |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A data type is not known by ENA                                     | `"<type>" is not a data type known by ENA (e.g. RNA-Seq, ChIP-Seq, Hi-C, WGS)` (error 422) |
| The NCBI request of the search fails                                | `NCBI request failed: <reason>` (same as the `ncbi.py` routes)                           |
| An accession is not in the results of the search                    | Not an error: an entry in `problems`: `not in the results of the search, search again before exporting` |
| Wrong format (`ExportIn`: taxid not digits, no accession...)        | Automatic validation error, shown as a generic "Request failed" message                  |

A genome or species that fails (not found, no answer from NCBI or ENA) is not an error either: it goes into `problems` with its step (`input`, `links` or `raw data`), and the rest of the export carries on.

---

# ncbi.py

Both endpoints take a `taxid` (digits only) and a `refseq` setting (default `true`). Neither downloads anything directly: they call the internal function `_reports(taxid, refseq)`, which gets the reports from [`raw_cache.get_reports()`](../helpers/README.md#raw_cachepy) and turns an NCBI failure into an error message. A `/structure` search followed by a `/query` with the same `taxid` and `refseq` therefore needs only one NCBI request.

## Endpoints

### `GET /structure`

Used by the **Setup field mapping** page to build the schema tree. It does not use the saved mappings.

1. Gets the raw reports (`_reports`).
2. Calls `structure.build_structure(reports)` to count how many reports have each field.
3. Returns `{ taxid, refseq, total, structure }`, where `total` is the number of reports found.

### `GET /query`

Used by the **Assembly table** page to get the result table. It has one more required parameter: `mapping`, the name of the saved mapping to apply.

1. Loads the mapping with `mappings.get(mapping)`.
2. Gets the raw reports (`_reports`).
3. Calls `flatten.build_table(reports, mapping["structure"])` to keep only the mapped fields, as one flat row per report.
4. Returns `{ total, columns, rows }`: `total` is the number of rows, `columns` the full field paths (e.g. `organism.organism_name`), and `rows` a dict `{ accession: { column: value } }`.

Only the **fields** of the mapping are used. Its stored `taxid`, `refseq` and `total` just document the search it was created from, so a mapping can be applied to any taxid.

## Error messages

| When                                                          | Message                                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `/query`: the mapping name does not exist                     | `No mapping named "<name>"`                                                   |
| The NCBI request fails (network error, NCBI error or timeout) | `NCBI request failed: <reason>`, where the reason is the underlying error text |
| Either route: `taxid` is not digits, or `mapping` is missing  | Automatic validation error, shown as a generic "Request failed" message       |

A search that finds nothing is not an error: the routes return `total: 0` and the page shows "0 records". The frontend also checks the taxid before sending, so the validation error is rarely seen.
