# artifact_links

Finds, for each genome, the **links to its files** (genome sequence, annotation, proteins...) so researchers can download them later. The genome files are never downloaded, only their links. There is one script per database (NCBI, GWH, Ensembl) and the same result format for all of them. It is called by [`final_export/`](../final_export/README.md). The choices made and the reasons are in [`decisions_artifact_links.txt`](decisions_artifact_links.txt).

| File               | Role                                                                           |
| ------------------ | ------------------------------------------------------------------------------ |
| `common.py`        | What the databases share: the labels, the error type, reading web pages        |
| `ncbi_links.py`    | Links of an NCBI assembly (`GCF_...`, `GCA_...`)                               |
| `gwh_links.py`     | Links of a GWH assembly (`GWH...`, submitted directly to GWH)                  |
| `ensembl_links.py` | Links of an Ensembl assembly (`GCA_...`, sometimes `GCF_...`)                  |
| `export.py`        | Collect the links of a list of genomes and write them in one JSON file         |
| `tests/`           | Test notebooks and an example of the result                                    |

The app currently uses only `ncbi_links.py`. The GWH and Ensembl scripts work but are not connected to the interface yet.

```text
accession
 └─ <database>_links.py
     ├─ database search / API ──► full accession (with version), species, folder link
     └─ folder page ──► the list of files that really exist ──► one link per label
 ◄─ { accession, species, links }
```

---

# common.py

- **`LABELS`**: the 11 labels used by every database: `genome_fasta`, `gff`, `gtf`, `cds`, `rna`, `protein`, `feature_table`, `assembly_report`, `assembly_stats`, `annotation_report`, `md5`. A database that never has a kind of file leaves it as `None`.
- **`LinkError`**: a problem getting the links of one assembly, with a message a user can understand (for example `GCF_999999999.1 was not found on NCBI`, not a Python error).
- **`fetch(url, what, source, params=None)`**: gets a web page. A time limit of 30 s, and up to 3 attempts (waiting 2 s, then 4 s) for temporary problems (no answer, dropped connection, server overloaded). A 404 is not tried again. It is also used by [`raw_data/`](../raw_data/README.md).
- **`list_files(folder_url, source)`**: reads a folder page and returns the names of the files it contains.

# The three scripts

Each one has the same function: `<database>_links(accession, ...)` returns

```python
{"accession": "GCF_018350175.1",   # always the full accession, with its version
 "species": "Felis catus",
 "links": {"genome_fasta": "https://...", "gff": "https://...", "gtf": None, ...}}
```

- The accession format is checked first, so a wrong text is refused without asking the database.
- Links come from the **real list of files** in the genome's folder, never from a guess. A file that does not exist is `None`.
- Without a version number, the database gives the latest one, and it is returned with the links.
- Everything else (folder link, species) can be given to the function to avoid asking the database again.
- A problem raises a `LinkError` with a readable message.

| Database | Accession           | Where the folder link comes from                          | Labels always `None`                                    |
| -------- | ------------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| NCBI     | `GCF_` / `GCA_`     | Built from the accession and the assembly name (NCBI API) | none                                                    |
| GWH      | `GWH` + 4 letters   | GWH search service                                        | `gtf`, `assembly_report`, `assembly_stats`, `annotation_report` |
| Ensembl  | `GCA_` / `GCF_`     | `ftp_url` of Ensembl's genome search                      | `cds`, `feature_table`, the three reports               |

Things to know:
- **NCBI**: the file names are searched exactly (accession + assembly name + ending), because the CDS file also ends with `_genomic.fna.gz`. Older versions of a genome are also found.
- **GWH**: only genomes submitted directly to GWH. GWH's copies of NCBI genomes only have the sequence, so use `ncbi_links.py` for them.
- **Ensembl**: `genome_fasta` is the soft-masked file, like NCBI's. When a genome has several annotations, Ensembl's own is taken unless a folder is given.

# export.py

`collect_links(genomes)` collects the links of a list of genomes. Each genome is a dict with `source` (`NCBI`, `GWH` or `Ensembl`) and `accession`, and optionally the extra information of its script (`assembly_name` for NCBI, `folder_url` for GWH and Ensembl, and `species`).

```python
{"format": "genomexplore-artifact-links", "format_version": "1.0", "created": "...",
 "genomes": [{"source": "NCBI", "accession": "...", "species": "...", "links": {...}}, ...],
 "problems": [{"source": "...", "accession": "...", "message": "..."}, ...]}
```

- A genome that fails goes into `problems` with its message, and the others still get their links.
- A pause of 0.4 s between two genomes (`PAUSE`): NCBI allows about 5 requests per second and each genome uses 2.
- `write_export(export, path)` writes the result in a JSON file. The file is also used by `final_export/` and `raw_data/` for the same purpose.

## Adding a database

Create `<database>_links.py` with a `<database>_links(accession, ...)` function that returns the three keys above, fills the 11 labels from the real list of files, and raises `LinkError` for any problem. Then register it in `SCRIPTS` and `EXTRAS` in `export.py`. To use it in the app, the export router must also build genomes of that database.
