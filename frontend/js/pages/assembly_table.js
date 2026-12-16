import { getJSON, postJSON } from "../api.js";
import { ensureLoaded } from "../store.js";
import { createQueryBar } from "../components/query_bar.js";
import { createMappingList } from "../components/mapping_list.js";
import { createResultTable } from "../components/result_table.js";
import { mergeImport } from "../import_data.js";
import { statusSetter } from "../ui.js";

export const id = "assembly-table";
export const title = "Assembly table";

const SOON = "Coming soon";

export function mount(el) {
  el.innerHTML = `
    <div class="searchbar" id="bar"></div>
    <div class="status" id="status"></div>
    <div class="layout">
      <aside class="module side">
        <h2>Field mapping</h2>
        <div id="list"></div>
        <p class="hint">Select a mapping, then press Search. Mappings are created on the Setup page.</p>
      </aside>
      <section class="main-col">
        <div class="actionbar">
          <button disabled title="${SOON}">Remove outliers</button>
          <button disabled title="${SOON}">Filter data</button>
          <button id="export" title="Links to the genome files + representative raw data runs (RNA-Seq...), as one JSON file">Export raw data</button>
          <button id="import">Import data</button>
          <input type="file" id="import-file" accept=".json,application/json" hidden />
        </div>
        <div class="module" id="module"><p class="empty">Enter a taxid and press Search.</p></div>
      </section>
    </div>
  `;
  const setStatus = statusSetter(el.querySelector("#status"));
  const module = el.querySelector("#module");
  let table = null;
  let current = null; // { columns, rows } of the table on screen
  let searched = null; // { taxid, refseq } of the search shown in the table (needed by the export)
  let requestId = 0;

  function showMessage(text) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = text;
    module.replaceChildren(p);
  }

  // select field mapping from list to use for the request
  const list = createMappingList(el.querySelector("#list"));

  //taxid + refseq + field mapping
  const bar = createQueryBar(el.querySelector("#bar"), {
    onError: (msg) => setStatus(msg, true),
    onSearch: async ({ taxid, refseq }) => {
      const mapping = list.getSelected();
      // field mapping required
      if (mapping === null) {
        setStatus("Select a field mapping first", true);
        return;
      }
      
      const myRequest = ++requestId;
      bar.setBusy(true);
      setStatus("Searching…");
      // send request to backend
      try {
        const data = await getJSON("/api/ncbi/query", { taxid, refseq, mapping });
        if (myRequest !== requestId) return;
        if (table) { table.destroy(); table = null; }
        current = null;
        searched = { taxid, refseq };
        if (data.total === 0) {
          showMessage("No reports found for this taxid.");
          setStatus("0 records");
        // create result table
        } else {
          current = { columns: data.columns, rows: Object.entries(data.rows) };
          table = createResultTable(module, current);
          setStatus(`${data.total} records · ${data.columns.length} columns · mapping "${mapping}"`);
        }
      } catch (err) {
        if (myRequest !== requestId) return;
        setStatus(err.message, true);
      } finally {
        if (myRequest === requestId) bar.setBusy(false);
      }
    },
  });

  // Popup listing the accessions that could not be matched. Closed with its button or Escape.
  function showImportReport({ notInTable, notInImport }) {
    const dialog = document.createElement("dialog");
    dialog.className = "import-report";
    const sections = [
      ["In the file but not in the table (ignored)", notInTable],
      ["In the table but not in the file (empty cells)", notInImport],
    ];
    for (const [heading, accessions] of sections) {
      if (!accessions.length) continue;
      const h = document.createElement("h3");
      h.textContent = `${heading}: ${accessions.length}`;
      const pre = document.createElement("pre"); // one accession per line, scrolls if long
      pre.textContent = accessions.join("\n");
      dialog.append(h, pre);
    }
    const form = document.createElement("form"); // a form with method "dialog" closes the dialog
    form.method = "dialog";
    const close = document.createElement("button");
    close.textContent = "Close";
    form.appendChild(close);
    dialog.appendChild(form);
    dialog.addEventListener("close", () => dialog.remove());
    el.appendChild(dialog);
    dialog.showModal();
  }

  // Import data: pick a JSON file, add its values to the table as new columns.
  const importFile = el.querySelector("#import-file");
  el.querySelector("#import").addEventListener("click", () => {
    if (!current) { setStatus("Run a search before importing data", true); return; }
    importFile.click();
  });
  importFile.addEventListener("change", async () => {
    const file = importFile.files[0];
    importFile.value = ""; // so the same file can be picked again
    if (!file) return;
    try {
      const merged = mergeImport(current.columns, current.rows, JSON.parse(await file.text()));
      const added = merged.columns.length - current.columns.length;
      current = { columns: merged.columns, rows: merged.rows };
      table.destroy();
      table = createResultTable(module, current);
      setStatus(`Imported "${file.name}" · ${added} new columns`);
      if (merged.notInTable.length || merged.notInImport.length) showImportReport(merged);
    } catch (err) {
      setStatus(`Import failed: ${err.message}`, true);
    }
  });

  // Export raw data: send the accessions of the table to the backend, which builds the final export
  // (links to the genome files + representative runs from ENA), then download it as a JSON file.
  const exportButton = el.querySelector("#export");

  // The data types known by ENA (RNA-Seq, ChIP-Seq, Hi-C...), sent by the backend, RNA-Seq first.
  let knownTypes = ["RNA-Seq"];
  getJSON("/api/export/data-types")
    .then((types) => { knownTypes = ["RNA-Seq", ...types.filter((type) => type !== "RNA-Seq")]; })
    .catch((err) => setStatus(`Could not load the data types: ${err.message}`, true));

  // Window opened by the export button: says what the file will contain and asks which raw data types to look for.
  // Resolves with the chosen data types, or null when the user cancels.
  function askExportOptions(nGenomes) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "export-dialog";
      dialog.innerHTML = `
        <button type="button" class="close" title="Close without exporting" aria-label="Close">×</button>
        <h3>Which kind of raw data?</h3>
        <p class="hint">Each type is searched separately, so more types take longer.</p>
        <p>The file will contain, for the ${nGenomes} genome(s) of the table, the links to the genome files
           and, for each species, up to 10 representative sequencing runs from ENA with the links to their reads.</p>
        <div class="choices"></div>
        <p class="warning" hidden></p>
        <form method="dialog">
          <button type="button" class="reset" title="Untick every data type">Reset</button>
          <button value="export" class="primary">Export</button>
        </form>`;
      const choices = dialog.querySelector(".choices");
      const warning = dialog.querySelector(".warning");
      const longWarning = `${nGenomes} genomes: this can take a long time (up to several minutes per species).`;
      for (const type of knownTypes) {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.value = type;
        box.checked = type === "RNA-Seq";
        label.append(box, " ", type);
        choices.appendChild(label);
      }
      const chosen = () => [...choices.querySelectorAll("input:checked")].map((box) => box.value);

      // Reset: untick every data type, the window stays open
      dialog.querySelector(".reset").addEventListener("click", () => {
        for (const box of choices.querySelectorAll("input")) box.checked = false;
        warning.hidden = nGenomes <= 20; // remove "Choose at least one data type", keep the long-export warning
        if (nGenomes > 20) warning.textContent = longWarning;
      });
      // close without exporting
      dialog.querySelector(".close").addEventListener("click", () => dialog.close("cancel"));
        
      // click outside the window (on the dark background): close without exporting.
      dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        const outside = event.clientX < box.left || event.clientX > box.right
                     || event.clientY < box.top || event.clientY > box.bottom;
        if (outside) dialog.close("cancel");
      });

      // ENA can take several minutes per species, so a big table can take very long
      if (nGenomes > 20) {
        warning.textContent = longWarning;
        warning.hidden = false;
      }
      // refuse to close with "Export" when no data type is ticked
      dialog.querySelector("form").addEventListener("submit", (event) => {
        if (event.submitter?.value === "export" && chosen().length === 0) {
          event.preventDefault();
          warning.textContent = "Choose at least one data type.";
          warning.hidden = false;
        }
      });
      dialog.addEventListener("close", () => {
        resolve(dialog.returnValue === "export" ? chosen() : null);
        dialog.remove();
      });
      el.appendChild(dialog);
      dialog.showModal();
    });
  }

  exportButton.addEventListener("click", async () => {
    if (!current) { setStatus("Run a search before exporting", true); return; }
    const accessions = current.rows.map(([accession]) => accession);
    const dataTypes = await askExportOptions(accessions.length);
    if (dataTypes === null) return; // cancelled

    exportButton.disabled = true;
    setStatus(`Exporting ${accessions.length} genomes with ${dataTypes.join(", ")}… (links + raw data from ENA, this can take several minutes)`);
    try {
      const data = await postJSON("/api/export", { ...searched, accessions, data_types: dataTypes });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const link = document.createElement("a"); // a hidden link, clicked to download the file
      link.href = URL.createObjectURL(blob);
      link.download = `genomexplore_export_${searched.taxid}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      setStatus(`Exported ${data.species.length} species · ${data.problems.length} problems`, data.problems.length > 0);
    } catch (err) {
      setStatus(`Export failed: ${err.message}`, true);
    } finally {
      exportButton.disabled = false;
    }
  });

  ensureLoaded().catch((err) => setStatus(`Could not load saved mappings: ${err.message}`, true));
  bar.focus();

  return () => {
    requestId++;
    if (table) table.destroy();
    list.destroy();
  };
}
