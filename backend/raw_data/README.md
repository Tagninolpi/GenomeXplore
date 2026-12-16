# raw_data

Finds the raw sequencing data of a species (RNA-seq by default, or ChIP-seq, Hi-C...) and chooses a few representative runs. Nothing is downloaded: the result only holds the links to the reads files. The choices made and the reasons are in [`decisions_raw_data.txt`](decisions_raw_data.txt). It is called by [`final_export/`](../final_export/README.md), which joins the runs to the genomes of the same species.

| File                | Role                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `ena_runs.py`       | Get all the runs of a species and a data type from ENA                  |
| `select_runs.py`    | Choose the representative runs among them, with simple rules            |
| `raw_data_export.py`| Do both for a list of species and data types, and collect the problems  |
| `tests/`            | Test notebooks and an example of the result                             |

The data comes from [ENA](https://www.ebi.ac.uk/ena/), which also contains the runs of SRA (NCBI) and DDBJ, so one request covers the three databases. GSA (China) is not included.

```text
species (taxid) + data type
 └─ raw_data_export.py
     ├─ ena_runs.py ──► ENA API          all the runs of the species
     └─ select_runs.py                   keep at most 10 representative runs
 ◄─ { selection, species, problems }
```

---

# ena_runs.py

`ena_runs(taxid, data_type="RNA-Seq", max_runs=5000)` gets the runs of one species (exact taxid, `tax_eq`) for one data type and returns them as clean dicts.

```python
{"source": "ENA", "taxid": "9685", "data_type": "RNA-Seq",
 "total_runs": 2000,      # how many runs ENA has in total
 "complete": True,        # False when total_runs > max_runs (only the first ones were read)
 "runs": [{...}, ...]}
```

- **Checks before asking ENA**: the taxid must be a number, and the data type must be one of ENA's (`DATA_TYPES`, case does not matter: `rna-seq` becomes `RNA-Seq`). ENA itself does not refuse a typo, it just finds 0 runs. `check_data_type()` gives a clear message instead.
- **Kept for each run**: the run, study and sample accessions, the study and sample titles, `tissue_type`, `cell_type`, `dev_stage`, `sex`, the layout (single or paired), the library source, the instrument, the number of reads and bases, and the list of reads files (`fastq`: link, size and md5 of each file).
- **Cleaning**: the text fields are put in lower case, and words such as `missing`, `unknown` or `NA` become `None`. The links get `https://` at the start.
- **Big species**: ENA is asked for the number of runs first, then for at most `max_runs` of them. Some species have millions, so `complete` is `False` and the runs are only the first ones ENA sends, not a sample.
- **Errors**: requests use `fetch()` and `LinkError` from [`artifact_links/common.py`](../artifact_links/common.py) (time limit, retries, clear messages). A list cut off in the middle is asked again up to 3 times. A taxid that does not exist gives 0 runs, not an error.

# select_runs.py

`select_runs(runs, max_runs=10, min_bases=1_000_000_000)` chooses at most `max_runs` representative runs among the `runs` of `ena_runs()`. No database is asked.

1. **Remove** the runs without a reads file, with fewer than `min_bases` bases, or whose material is not the species' own RNA (`EXCLUDED_SOURCES`: metatranscriptomic, metagenomic and single cell).
2. **Sort** the runs of each tissue: paired-end first, then the deepest.
3. **Pick** one run per tissue, in rounds, from a study not used yet when possible. Tissues studied by the most different studies come first.

Two runs of the same study and the same tissue are never both taken (they are replicates), so the selection can have **fewer than 10 runs**: 10 is a maximum. Each chosen run has a `reason` saying the round, the tissue and the study rule.

```python
{"method": "rules", "settings": {...},
 "runs_given": 2000,      # runs at the start
 "runs_useful": 1700,     # runs left after step 1
 "selected": [{...run..., "reason": "round 1: tissue 'heart', from a study not used yet"}, ...]}
```

The rules (threshold, sort order, synonyms of tissues not merged) are temporary and explained in [`decisions_raw_data.txt`](decisions_raw_data.txt). To change them, edit the constants at the top of the file (`MAX_RUNS`, `MIN_BASES`, `EXCLUDED_SOURCES`).

# raw_data_export.py

`collect_raw_data(species_list, data_types=("RNA-Seq",), max_runs=10, min_bases=...)` runs `ena_runs()` and `select_runs()` for each species and each data type (one pass per data type) and returns:

```python
{"format": "genomexplore-raw-data", "format_version": "1.0", "created": "...",
 "selection": {...},      # the method and its settings, written once
 "species": [{"taxid", "species", "data_type", "total_runs", "complete", "runs_useful", "runs": [...]}, ...],
 "problems": [...]}
```

- `species_list`: a list of `{"taxid": ..., "species": ...}` (the name is only there to make the file easier to read).
- A species with no run is **not a problem**: it is kept with an empty list.
- A species that fails (ENA not answering...) goes into `problems` with its message, and the others still get their runs.
- A pause of 0.2 s between two requests. ENA can be very slow, so a big selection can take several minutes per species.
