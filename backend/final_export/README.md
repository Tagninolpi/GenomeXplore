# final_export

Builds the final export: one JSON file that holds, for each species of a selection, its genomes (with the links to their files) and its raw data runs. Nothing is downloaded, only links. It is called by the [export router](../routers/README.md#exportpy) and uses [`artifact_links/`](../artifact_links/) for the genomes and [`raw_data/`](../raw_data/README.md) for the runs. The choices made and the reasons are in [`decisions_final_export.txt`](decisions_final_export.txt).

| File                 | Role                                                             |
| -------------------- | ---------------------------------------------------------------- |
| `final_export.py`    | Build the export of a selection of genomes                       |
| `tests/`             | Test notebook and an example of the result                       |

---

# final_export.py

`build_final_export(genomes, data_types=("RNA-Seq",))` returns the export of a selection of genomes.

`genomes` is a list of dicts, each with `source` (`NCBI`, `GWH` or `Ensembl`), `accession` and `taxid` (the taxid of the genome's own species), and optionally `species` and the extra information the link scripts use (`assembly_name`, `folder_url`). `data_types` is the list of raw data types to look for (one pass per type).

```text
genomes + data types
 └─ final_export.py
     ├─ group the genomes by species (taxid)
     ├─ artifact_links/export.py ──► links to the files of each genome     (one genome at a time)
     └─ raw_data/raw_data_export.py ──► representative runs of the species (once per species and data type)
 ◄─ { format, format_version, created, raw_data_selection, species, problems }
```

- **The genomes and the raw data are joined by the taxid of the species.** The reads belong to a species, not to one assembly, and a run on ENA has no link to a genome accession.
- **The runs are searched once per species**, even if it has several genomes (for example the NCBI and the Ensembl genome of the cat give the same runs).
- If no species name is given, the one found by the link scripts is used.
- A pause of 0.4 s between two genomes (NCBI allows about 5 requests per second). The export can take several minutes per species because of ENA.

## The file

```python
{"format": "genomexplore-export", "format_version": "1.0", "created": "2026-12-01T10:30:00",
 "raw_data_selection": {...},       # how the runs were chosen, written once for all the species
 "species": [
   {"taxid": "9685", "species": "Felis catus",
    "genomes": [{"source": "NCBI", "accession": "GCF_...", "links": {"genome_fasta": "...", "gff": "...", ...}}, ...],
    "raw_data": [{"data_type": "RNA-Seq", "total_runs": 2000, "complete": True, "runs_useful": 1700, "runs": [...]}]}
 ],
 "problems": [...]}
```

- `links`: the same 11 labels for every database (`genome_fasta`, `gff`, `gtf`, `cds`, `rna`, `protein`, `feature_table`, `assembly_report`, `assembly_stats`, `annotation_report`, `md5`). A file that does not exist is `null`, a link is never invented.
- `raw_data`: one entry per data type. The runs and their fields are described in the [raw_data README](../raw_data/README.md).
- `created`: the date matters, because the links and the number of runs change over time.
- `format` and `format_version` follow the two other exports (`artifact_links`, `raw_data`). Change `FORMAT_VERSION` in `final_export.py` when the structure of the file changes.

## Problems

All the problems are in one list, and each says **at which step** it happened, so you know where to look:

| Step       | Example                                                                   |
| ---------- | ------------------------------------------------------------------------- |
| `input`    | A genome has no taxid, so it cannot be joined to its species              |
| `links`    | A genome is not found on its database                                     |
| `raw data` | ENA does not answer, or sends an incomplete list                          |

One failing genome or species never stops the others: it is put in `problems` and the export carries on. A species with no run is not a problem.
