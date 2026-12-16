# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com) and the project uses
[Semantic Versioning](https://semver.org).

## [2.0.0] - 2026-12-16

### Added
- **Export raw data** button (Assembly table page): exports all the assemblies of the table as one JSON file, grouped by species, with the links to the files of each genome (sequence, annotation, proteins...) and up to 10 representative sequencing runs from ENA, with the links to their reads.
- Choice of the raw data types to look for (RNA-Seq by default, ChIP-Seq, Hi-C... as listed by ENA).
- New backend routes `GET /api/export/data-types` and `POST /api/export`.
- New backend packages `artifact_links/` (links to the genome files: NCBI, GWH, Ensembl), `raw_data/` (ENA runs and choice of the representative ones) and `final_export/` (joins both by species).
- READMEs for the new backend packages, and the export in the existing READMEs.

### Changed
- The import of your own data is documented as the second half of the export, to re-import the results of external statistics as new columns.
- The **Base query** page is now called **Assembly table** in the menu and the documentation.
- The API version is now 2.0.0.

## [1.0.0] - 2026-11-13

### Added
- Setup page: search an NCBI taxid, explore the fields of the reference assembly reports (schema tree with completeness), save, select and remove field mappings.
- Base query page: result table (one row per assembly, mapped fields only) with paging.
- Import of your own data (JSON) as new columns.
- Data source: NCBI reference assemblies (RefSeq and GenBank).
- Docker image and `docker compose` install.

[2.0.0]: https://github.com/tagninolpi/genomexplore/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/tagninolpi/genomexplore/releases/tag/v1.0.0
