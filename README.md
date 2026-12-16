# GenomeXplore

*A local web app to select reference genomes for comparative genomics: it lets researchers explore the metadata of NCBI assemblies, build reusable field mappings and compare genomes in a table. Genome file links and raw data (RNA-seq…) can be exported for external statistics, and the results imported back as new columns for each assembly.*

## Credits

|                         |                                                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Developers**          | ALIOUAT Yasmine and PALANDRE Colin, Master 2 Bioinformatics, Université Claude Bernard Lyon 1                                                         |
| **Project proposed by** | Bioinformatics and Biostatistics team, *Centre International de Recherche en Infectiologie* (CIRI: CNRS UMR5308, INSERM U1111, UCBL1, ENSL)                          |
| **Framework**           | University project (UE "Projet Bioinformatique 3"), 2026                                                                                                             |
| **Version**             | 2.0.0                                                                                                                                                                  |

---

## 1. Project presentation

### Context

Comparative genomics studies, such as the evolution of viral restriction factors (OAS, PKR, APOBEC, TRIM, Mx...) in chordates, need well-assembled and well-annotated genomes. For example, analysing regulatory sequences (motif conservation in UTRs) only makes sense if the UTRs are correctly annotated. Associating representative raw data with the genomes (RNA-seq first, but also ChIP-seq or Hi-C) would also help to re-evaluate the quality of the annotations.

The difficulty is that these resources are scattered across NCBI (USA), Ensembl (Europe) and NGDC/GWH (China), with different formats, nomenclatures and quality levels, and the metadata of the sequence data are noisy free text. Selecting genomes by hand is slow and hard to reproduce.

### Objective

Give researchers a local web application to make this selection faster and reproducible: gather the genome and annotation metadata from the public databases, choose the reference genomes to include in a study, and associate representative raw data with them.

### Features and workflow

GenomeXplore works in five steps:

1. **Explore**: search a taxon (NCBI taxid) to see which metadata fields exist in its reference assembly reports, and how complete each one is.
2. **Choose**: select the fields that matter for your study and save them as a reusable *field mapping*, which can be shared with other people.
3. **Compare**: get a table with one row per assembly and only the chosen fields.
4. **Export**: export the assemblies of the table as one JSON file, with the links to the files of each genome (sequence, annotation, proteins...) and representative raw data runs from ENA (RNA-seq by default, or ChIP-seq, Hi-C...), grouped by species.
5. **Import**: run your own statistics on the exported data, then import the results as extra columns, one value per assembly, in the table.

> **Current state (V2):** only NCBI and ENA are supported so far. This version adds the export of genome file links and raw data. See the [roadmap](#4-potential-improvements) for what comes next, and the [changelog](CHANGELOG.md) for the changes between versions.

The installation and the detailed use of each page are described in [Installation and usage](#2-installation-and-usage).

---

## 2. Installation and usage

### Install with Docker (recommended)

Install [Docker](https://docs.docker.com/engine/install/), then run:

```bash
docker run -d --name genomexplore -p 8000:8000 \
  -v genomexplore-mappings:/app/backend/storage \
  ghcr.io/tagninolpi/genomexplore:2.0.0
```

Open <http://127.0.0.1:8000/>. Stop it with `docker stop genomexplore` and start it again with `docker start genomexplore`. Your saved mappings are kept in the `genomexplore-mappings` volume.

To build it yourself instead, clone the repository and run `docker compose up -d --build`.

### Install with virtual environment

Create a virtual environment and install the required libraries (`fastapi`, `uvicorn`, `requests`):

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

#### Launch (virtual environment)

From the project directory (`genomexplore`, the folder that contains `backend/` and `frontend/`):

```bash
uvicorn backend.main:app
```

Then open <http://127.0.0.1:8000> in your browser.

### Using the app

The app has two pages, reachable from the menu at the top: **Setup field mapping** (the page the app opens on) and **Assembly table**. The workflow is: **(1)** search a taxid on the Setup page, **(2)** select the fields you need and save them as a *field mapping*, **(3)** use that mapping on the Assembly table page to get the table of assemblies, **(4)** export the genomes and their raw data, **(5)** run your own statistics on the exported data and import the results back into the table as new columns.

#### Setup field mapping page

![Setup field mapping page](docs/images/01_setup_page.png)

**1. Search a taxid.** Enter a valid NCBI taxid (e.g. `9606` for human, `7711` for chordates) and click **Search**.
- **RefSeq only** toggle: *on* = RefSeq assemblies only, *off* = all reference assemblies (RefSeq and GenBank).
- The search can take some time, especially with RefSeq off and/or a large taxonomic level.
- An invalid taxid gives an error message, and a taxid without results shows "0 records".

**2. Read the schema tree.** The result is the *schema tree* of the NCBI reports: one button per field, with the fields of a branch (e.g. `organism`) to its right.

![Schema tree with a hover tooltip](docs/images/02_schema_tree_hover.png)

- **Hover** a field to see how many reports have it (e.g. `750/901 records (83.2%)`).
- The branch colours show how often the field exists, from the **lowest percentage** in the data (red, legend at the top right) to **100%** (green).
- The top left counter shows how many fields are selected.

**3. Select the fields.** Click a field to deselect it, and click again to restore it. Clicking a field with sub-fields deselects the **whole branch**.

**4. Save a field mapping.** Type a name under the tree and click **Save**. The name must be unique and at least one field must be selected. The mapping appears in the **Saved mappings** list on the left.

![A saved mapping in the list](docs/images/03_mapping_saved.png)

**5. Use saved mappings.**
- **View**: click a mapping in the list. The tree shows only its fields.
- **Edit**: deselect more fields and save under a new name. Fields missing from a saved mapping cannot be brought back from it: deselect the mapping (click it again) to see the current search again, or do a new search.
- **Remove**: select a mapping, then click **Remove**.

![Selected mapping](docs/images/04_mapping_selected.png)

> **Sharing a mapping:** mappings are stored in `backend/storage/field_mappings.json` (format in [backend/storage/README.md](backend/storage/README.md)). To share them, send this file or copy only the mappings you want into the other person's file. Names must stay unique.

#### Assembly table page

![Assembly table page](docs/images/06_assembly_page.png)


**1. Run a query.** Select a field mapping in the list (without one you get "Select a field mapping first"), enter a taxid, choose RefSeq on/off and click **Search**. If the taxid and RefSeq setting are the same as your last search (on any page), the data loads instantly: the NCBI request is not repeated.

**2. Read the results.**

![Result table](docs/images/08_query_results.png)

- One **row per assembly** (first column = accession) and one **column per field of the mapping**. A cell is empty when the assembly does not have that field. Hover a column name to see its full path.
- With many results, use **Previous** and **Next** to change page.

**3. Export the genomes and their raw data.** The **Export raw data** button exports **all the assemblies of the table** as one JSON file, `genomexplore_export_<taxid>.json`, that can be used in external pipelines or statistics.

![Export window](docs/images/11_export_menu.png)

- A window asks which **raw data types** to look for. Each type is searched separately, so more types take longer.
- The file is organised **by species**. For each species it contains its genomes with the **links to their files** (sequence, annotation, proteins...), and up to 10 **representative sequencing runs** from ENA with the links to their reads. Nothing is downloaded, only links.
- The selection rules of the runs (data types, maximum number of runs, minimum number of bases, excluded library sources) are written once at the top of the file.
- The export can take several minutes per species, so a table of more than 20 assemblies shows a warning.
- Problems (an assembly not found, ENA not answering...) are listed in a `problems` section of the file, and the rest of the export carries on.

**4. Import your own data.** The **Import data** button adds your own values to the table as new columns. For example, run your own statistics on the exported genomes and import the results here. Nothing is sent to the server or saved: the new columns are lost on a new search. Choose a `.json` file with one entry per accession, each holding `column name: value`:

```json
{
  "GCF_000001405.40": { "weight_kg": 12.5, "habitat": "cave", "is_verified": true },
  "GCF_000001635.27": { "weight_kg": 8,    "habitat": "forest" }
}
```

- The accessions must match the table (the same as in the exported file). Columns can differ between accessions, and a missing value stays empty. An imported column with the name of an existing one replaces it.
- A popup lists what could not be matched: accessions in the file but not in the table (ignored), and in the table but not in the file (empty cells).

| Import report | New columns |
| :---: | :---: |
| ![Import report popup](docs/images/09_import_report.png) | ![Table with imported columns](docs/images/10_import_new_columns.png) |

> **Not available yet:** the **Remove outliers** and **Filter data** buttons are disabled ("Coming soon"). They can use the imported statistics.

---

## 3. Code organisation

GenomeXplore has two components, each with its own README that details every folder and script:

| Component    | Role                                                                     | Details                                        |
| ------------ | ------------------------------------------------------------------------ | ---------------------------------------------- |
| **Backend**  | NCBI queries, data transformation, storage of the mappings, export of genome links and ENA raw data (Python, FastAPI) | [backend/README.md](backend/README.md)     |
| **Frontend** | Web pages and interactivity (plain HTML / CSS / JavaScript modules)      | [frontend/README.md](frontend/README.md)       |

The backend also serves the frontend files, so a single `uvicorn` command starts everything.

---

## 4. Potential improvements

### Next version (V3)

- **Filtering** of the assemblies (**Filter data** button, currently disabled).
- **Outlier detection and removal** (**Remove outliers** button, currently disabled).

### Later

- **Other databases**: GWH and Ensembl, for assemblies and for raw data.
- **More NCBI assemblies**: non-reference assemblies.
- **Search by name**: common name and scientific name, in addition to the taxid.
- **Table**: ordering by column, show/hide columns, select/deselect rows.
- **Improved versions** of the features above (for example a fuller raw data export).
