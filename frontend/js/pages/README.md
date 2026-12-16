# Pages

A page assembles the components, handles the requests to the backend (through `api.js` and `store.js`) and displays the results and messages. Each page file exports:

- `id`: its name in the URL (`#/<id>`),
- `title`: its text in the menu,
- `mount(container)`: builds the page in `container` and returns a cleanup function, which `app.js` calls when the page is left.

Both pages ignore an answer that arrives after a newer search was started, so a slow search cannot overwrite a newer result. Messages from the backend are displayed as they are received (see [`routers/README.md`](../../../backend/routers/README.md)).

## Adding a page

1. Create `js/pages/<name>.js` exporting `id`, `title` and `mount(container)`. Build the page from the components and return a cleanup function (call the `destroy()` of the components used).
2. Import it in `js/app.js` and add it to `PAGES`: the menu link and the route are created from this list.
3. If it needs styles, add `css/pages/<name>.css` (see [`css/README.md`](../../css/README.md#adding-a-stylesheet)).

---

# setup_field_mapping.js

**Setup field mapping** page (`#/setup-field-mapping`). Search a taxid, choose the fields, save a mapping.

**Components**: `query_bar`, `schema_tree`, `mapping_list`.

**Flow**
1. **Search**: `GET /api/ncbi/structure` with the taxid and RefSeq setting. The result is displayed in the schema tree.
2. **Select**: the user deselects the fields they do not want.
3. **Export**: the name box and **Export** button save the selected fields (`schema_tree.getPruned()`) with `store.addMapping()`. The mapping appears in the list on the left.
4. **Remove**: select a saved mapping, then click **Remove** (`store.removeMapping()`).

**What the tree shows**: the selected saved mapping if there is one, otherwise the result of the last search, otherwise a message. Selecting a saved mapping shows only its fields, so the fields it lacks cannot be brought back from it: deselect the mapping to see the last search again. A new search deselects the saved mapping.

**Messages** (status line)

| When                                              | Message                                                    |
| ------------------------------------------------- | ---------------------------------------------------------- |
| Search running                                    | `Searching…`                                               |
| Search finished                                   | `<n> records for taxid <taxid> (RefSeq only / all reference assemblies)` |
| Search found nothing                              | `0 records`, and `No reports found for this taxid.` in the tree area |
| Nothing searched yet                              | `Enter a taxid to see the structure of its NCBI reports.` (tree area) |
| Export without a name                             | `Enter a name for the mapping`                             |
| Export with a name already used                   | `"<name>" already exists, choose another name`             |
| Export with no field selected                     | `Select at least one field to export`                      |
| Mapping saved                                     | `Saved "<name>"`                                           |
| Mapping removed                                   | `Removed "<name>"`                                         |
| The saved mappings cannot be loaded               | `Could not load saved mappings: <reason>`                  |
| A request fails                                   | The message of the backend, as received                    |
# assembly_table.js

**Assembly table** page (`#/assembly-table`). Get the result table of a taxid with a saved mapping, export the genomes with their raw data, and import extra data.

**Components**: `query_bar`, `mapping_list`, `result_table` (and `import_data.js` for the import). The export window is built by the page itself (`askExportOptions`), it is not a component.

**Flow**
1. **Search**: a mapping must be selected in the list. `GET /api/ncbi/query` with the taxid, the RefSeq setting and the mapping name. The result is displayed in the result table.
2. **Export raw data**: the page remembers the taxid and the RefSeq setting of the search shown in the table, and the accessions of **all** its rows (not only the visible page). The button opens a window listing the raw data types (`GET /api/export/data-types`, RNA-Seq first and ticked by default). With at least one type ticked, **Export** sends `POST /api/export` with the taxid, the RefSeq setting, the accessions and the types. The answer is downloaded by the browser as `genomexplore_export_<taxid>.json`. The button is disabled while the export runs. The window is closed without exporting with its **×** button, a click outside it or Escape, and **Reset** unticks every type. The export does not use the mapping, and the imported columns are not part of it.
3. **Import data**: the button opens a file chooser (`.json`). The values of the file are merged into the table as new columns with `mergeImport()` (format in [`js/README.md`](../README.md#import_datajs)), and the table is redrawn. If some accessions could not be matched, a popup lists them (closed with its button or Escape). Imported columns are kept only in the page: a new search replaces the table.
4. **Remove outliers** and **Filter data** are placeholders: the buttons are disabled with the tooltip `Coming soon`.

**Messages** (status line, unless stated otherwise)

| When                                              | Message                                                              |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| Nothing searched yet                              | `Enter a taxid and press Search.` (table area)                        |
| Search without a selected mapping                 | `Select a field mapping first`                                       |
| Search running                                    | `Searching…`                                                         |
| Search finished                                   | `<n> records · <c> columns · mapping "<name>"`                       |
| Search found nothing                              | `0 records`, and `No reports found for this taxid.` in the table area |
| Export before any search                          | `Run a search before exporting`                                      |
| Export window: no data type ticked                | `Choose at least one data type.` (in the window, the export is refused) |
| Export window: more than 20 genomes              | `<n> genomes: this can take a long time (up to several minutes per species).` (in the window) |
| Export running                                    | `Exporting <n> genomes with <types>… (links + raw data from ENA, this can take several minutes)` |
| Export done                                       | `Exported <n> species · <m> problems` (in red if there are problems) |
| Export fails                                      | `Export failed: <reason>`                                            |
| The data types cannot be loaded                   | `Could not load the data types: <reason>` (only RNA-Seq is then offered) |
| Import before any search                          | `Run a search before importing data`                                 |
| Import done                                       | `Imported "<file name>" · <n> new columns`                           |
| Import fails (not JSON, wrong format)             | `Import failed: <reason>`                                            |
| Popup, accessions not matched                     | `In the file but not in the table (ignored): <n>` and `In the table but not in the file (empty cells): <n>`, each followed by the list |
| The saved mappings cannot be loaded               | `Could not load saved mappings: <reason>`                            |
| A request fails                                   | The message of the backend, as received                              |
