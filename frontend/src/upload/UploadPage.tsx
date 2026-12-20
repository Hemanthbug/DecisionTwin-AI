import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  CircleCheck,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  LoaderCircle,
  Play,
  RotateCcw,
  Trash2,
  UploadCloud,
} from "lucide-react";

import type { SessionUser } from "../site/auth";
import { initials } from "../site/auth";
import { href, navigate } from "../site/router";
import { formatCurrency, formatDate, formatNumber } from "../utils/format";

import { parseCsv, toCsv, type ParsedTable } from "./csv";
import {
  detectColumns,
  detectDateFormat,
  mappingProblems,
  roleInfo,
  roles,
  type ColumnMapping,
  type ColumnRole,
  type DateFormat,
} from "./columns";
import {
  MIN_HISTORY_DAYS,
  type PipelineOptions,
  type PipelineReport,
  type PipelineResult,
} from "./pipeline";
import { downloadText, sampleSalesCsv, templateCsv } from "./sample";
import {
  DATASETS_EVENT,
  deleteDataset,
  getDataset,
  listDatasets,
  newDatasetId,
  saveDataset,
  setActiveDatasetId,
  type DatasetSummary,
} from "./storage";
import type { UploadWorkerMessage } from "../workers/upload.worker";
import ResultsCharts from "./ResultsCharts";

type Step = "select" | "map" | "configure" | "running" | "results";

const MAX_FILE_BYTES = 150 * 1024 * 1024;
const PREVIEW_BYTES = 256 * 1024;

const steps: { id: Step; label: string }[] = [
  { id: "select", label: "Upload" },
  { id: "map", label: "Map columns" },
  { id: "configure", label: "Configure" },
  { id: "results", label: "Results" },
];

const modelLabel = (name: string) =>
  name.replace(/_/g, " ").replace(/\b[a-z]/g, letter => letter.toUpperCase());

interface LoadedFile {
  name: string;
  size: number;
  text: string;
  preview: ParsedTable;
}

export default function UploadPage({ user }: { user: SessionUser }) {
  const [step, setStep] = useState<Step>("select");
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [dateFormat, setDateFormat] = useState<DateFormat>("auto");
  const [options, setOptions] = useState({
    datasetName: "",
    asOfDate: "",
    maxProducts: 20,
    costPct: 60,
    fixedCost: 100,
    holdingCost: 0.05,
    elasticity: -1,
    excludeServiceLines: true,
  });
  const [progress, setProgress] = useState({ stage: "", percent: 0 });
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  /* ---------- Step 1: load a file ---------- */

  const loadText = useCallback((name: string, size: number, text: string) => {
    const cut = text.length > PREVIEW_BYTES
      ? text.slice(0, text.lastIndexOf("\n", PREVIEW_BYTES))
      : text;
    const preview = parseCsv(cut);

    if (preview.rows.length === 0) {
      throw new Error("The file has a header row but no data rows.");
    }

    const detected = detectColumns(preview.headers);
    setFile({ name, size, text, preview });
    setMapping(detected);
    setDateFormat("auto");
    setOptions(current => ({
      ...current,
      datasetName: name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "My dataset",
      asOfDate: "",
    }));
    setResult(null);
    setSavedId(null);
    setError(null);
    setStep("map");
  }, []);

  async function handleFile(selected: File) {
    setError(null);

    if (/\.(xlsx|xls|numbers)$/i.test(selected.name)) {
      setError("Excel files aren't supported yet. In Excel choose File → Save As → CSV, then upload the CSV.");
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setError("This file is larger than 150 MB. Filter it to the products or dates you need and try again.");
      return;
    }

    setReading(true);
    try {
      loadText(selected.name, selected.size, await selected.text());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this file.");
    } finally {
      setReading(false);
    }
  }

  function loadSample() {
    const text = sampleSalesCsv();
    loadText("sample-store-sales.csv", text.length, text);
  }

  /* ---------- Step 4: run ---------- */

  function run() {
    if (!file || !mapping) return;

    setError(null);
    setStep("running");
    setProgress({ stage: "Starting analysis", percent: 1 });

    workerRef.current?.terminate();
    const worker = new Worker(
      new URL("../workers/upload.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    const pipelineOptions: PipelineOptions = {
      datasetName: options.datasetName.trim() || "My dataset",
      mapping,
      dateFormat,
      asOfDate: options.asOfDate || null,
      maxProducts: options.maxProducts,
      costRatio: options.costPct / 100,
      fixedCost: options.fixedCost,
      holdingCost: options.holdingCost,
      elasticity: options.elasticity,
      excludeServiceLines: options.excludeServiceLines,
    };

    worker.onmessage = async (event: MessageEvent<UploadWorkerMessage>) => {
      const message = event.data;

      if (message.type === "progress") {
        setProgress({ stage: message.stage, percent: message.percent });
        return;
      }

      worker.terminate();
      workerRef.current = null;

      if (message.type === "error") {
        setError(message.message);
        setStep("configure");
        return;
      }

      const id = newDatasetId();
      try {
        await saveDataset({
          id,
          owner: user.email,
          name: pipelineOptions.datasetName,
          fileName: file.name,
          createdAt: new Date().toISOString(),
          data: message.result.data,
          report: message.result.report,
        });
        setSavedId(id);
        // The dashboard follows the newest analysis automatically.
        setActiveDatasetId(user.email, id);
      } catch {
        setSavedId(null);
      }
      setResult(message.result);
      setStep("results");
    };

    worker.onerror = event => {
      worker.terminate();
      workerRef.current = null;
      setError(event.message || "The analysis failed unexpectedly.");
      setStep("configure");
    };

    worker.postMessage({ text: file.text, options: pipelineOptions });
  }

  function cancelRun() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setStep("configure");
  }

  function openDashboard(id: string) {
    setActiveDatasetId(user.email, id);
    navigate("app");
  }

  function reset() {
    setFile(null);
    setMapping(null);
    setResult(null);
    setSavedId(null);
    setError(null);
    setStep("select");
  }

  async function showSaved(id: string) {
    const stored = await getDataset(id);
    if (!stored) return;
    setFile(null);
    setResult({ data: stored.data, report: stored.report });
    setSavedId(stored.id);
    setStep("results");
  }

  const activeIndex = steps.findIndex(item =>
    item.id === (step === "running" ? "configure" : step)
  );

  function goBack() {
    setError(null);
    if (step === "select") navigate("app");
    else if (step === "map") reset();
    else if (step === "configure") setStep("map");
    else if (step === "running") cancelRun();
    else if (step === "results") setStep(file ? "configure" : "select");
  }

  const backLabel = {
    select: "Back to dashboard",
    map: "Back to upload",
    configure: "Back to column mapping",
    running: "Cancel and go back",
    results: file ? "Back to configuration" : "Back to upload",
  }[step];

  function canVisit(target: Step) {
    if (step === "running") return false;
    if (target === "select") return true;
    if (target === "map" || target === "configure") return Boolean(file && mapping);
    return Boolean(result);
  }

  return (
    <div className="upload-shell">
      <header className="upload-topbar">
        <a className="upload-brand" href={href("home")}>
          <span className="brand-icon"><BrainCircuit size={20} /></span>
          <strong>DecisionTwin AI</strong>
        </a>
        <div className="upload-topbar-actions">
          <a className="secondary-button upload-link-button" href={href("app")}>
            <LayoutDashboard size={16} />
            Dashboard
          </a>
          <span className="upload-user" title={user.email}>
            <span className="sidebar-avatar">{initials(user.name)}</span>
            <span className="upload-user-name">{user.name}</span>
          </span>
        </div>
      </header>

      <main className="upload-main">
        <button type="button" className="back-button" onClick={goBack}>
          <ArrowLeft size={16} />
          {backLabel}
        </button>

        <div className="upload-heading">
          <div>
            <p className="eyebrow">DATA STUDIO</p>
            <h1>Analyse your sales data</h1>
            <p>
              Upload sales history and DecisionTwin AI forecasts demand, simulates
              10,000 outcomes and optimises price and reorder quantity for each
              product. Processing happens in your browser, so the file is never
              uploaded to a server.
            </p>
          </div>
        </div>

        <ol className="stepper" aria-label="Progress">
          {steps.map((item, index) => {
            const clickable = index !== activeIndex && canVisit(item.id)
              && (item.id !== "select" || index < activeIndex);
            const content = (
              <>
                <span className="stepper-dot">
                  {index < activeIndex ? <CircleCheck size={16} /> : index + 1}
                </span>
                <span>{item.label}</span>
              </>
            );
            return (
              <li
                key={item.id}
                className={
                  index < activeIndex ? "is-done" : index === activeIndex ? "is-current" : ""
                }
                aria-current={index === activeIndex ? "step" : undefined}
              >
                {clickable ? (
                  <button
                    type="button"
                    className="stepper-button"
                    onClick={() => (item.id === "select" ? reset() : setStep(item.id))}
                  >
                    {content}
                  </button>
                ) : (
                  <span className="stepper-inner">{content}</span>
                )}
              </li>
            );
          })}
        </ol>

        {error && (
          <div className="upload-alert is-error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {step === "select" && (
          <SelectStep
            owner={user.email}
            reading={reading}
            onFile={handleFile}
            onSample={loadSample}
            onOpenSaved={openDashboard}
            onViewSaved={showSaved}
          />
        )}

        {step === "map" && file && mapping && (
          <MapStep
            file={file}
            mapping={mapping}
            dateFormat={dateFormat}
            onMappingChange={setMapping}
            onDateFormatChange={setDateFormat}
            onBack={reset}
            onNext={() => setStep("configure")}
          />
        )}

        {(step === "configure" || step === "running") && file && (
          <section className="panel upload-panel">
            <PanelTitle
              title="Configure the analysis"
              description="Defaults follow the DecisionTwin methodology. Everything can be changed later in the dashboard."
            />

            <div className="config-grid">
              <Field label="Dataset name">
                <input
                  value={options.datasetName}
                  onChange={event => setOptions({ ...options, datasetName: event.target.value })}
                />
              </Field>

              <Field label="Analysis date" hint="Forecasts start the day after. Leave empty for the latest date in the file.">
                <input
                  type="date"
                  value={options.asOfDate}
                  onChange={event => setOptions({ ...options, asOfDate: event.target.value })}
                />
              </Field>

              <Field label="Products to analyse" hint="Top products by sales value in the last 90 days.">
                <select
                  value={options.maxProducts}
                  onChange={event => setOptions({ ...options, maxProducts: Number(event.target.value) })}
                >
                  {[5, 10, 20, 30, 50].map(count => (
                    <option key={count} value={count}>Top {count}</option>
                  ))}
                </select>
              </Field>

              <Field label="Unit cost (% of selling price)">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={options.costPct}
                  onChange={event => setOptions({ ...options, costPct: Number(event.target.value) })}
                />
              </Field>

              <Field label="Fixed weekly cost per product (£)">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={options.fixedCost}
                  onChange={event => setOptions({ ...options, fixedCost: Number(event.target.value) })}
                />
              </Field>

              <Field label="Holding cost per unit (£)">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={options.holdingCost}
                  onChange={event => setOptions({ ...options, holdingCost: Number(event.target.value) })}
                />
              </Field>

              <Field label="Price elasticity" hint="Between −3 (very price-sensitive) and 0.">
                <input
                  type="number"
                  min={-3}
                  max={0}
                  step="0.1"
                  value={options.elasticity}
                  onChange={event => setOptions({ ...options, elasticity: Number(event.target.value) })}
                />
              </Field>

              <label className="config-check">
                <input
                  type="checkbox"
                  checked={options.excludeServiceLines}
                  onChange={event => setOptions({ ...options, excludeServiceLines: event.target.checked })}
                />
                <span>
                  <strong>Exclude postage, fees and adjustments</strong>
                  <small>Skips lines such as POST, DOT, BANK CHARGES and manual adjustments.</small>
                </span>
              </label>
            </div>

            {step === "running" ? (
              <div className="run-progress" role="status" aria-live="polite">
                <div className="run-progress-head">
                  <LoaderCircle size={18} className="spin" />
                  <strong>{progress.stage}…</strong>
                  <span>{progress.percent}%</span>
                </div>
                <div className="run-progress-bar">
                  <span style={{ width: `${progress.percent}%` }} />
                </div>
                <button className="secondary-button" type="button" onClick={cancelRun}>
                  Cancel
                </button>
              </div>
            ) : (
              <StepActions>
                <button className="secondary-button" type="button" onClick={() => setStep("map")}>
                  <ArrowLeft size={16} /> Back to column mapping
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={run}
                  disabled={
                    !Number.isFinite(options.costPct) || options.costPct <= 0 || options.costPct >= 100
                    || !Number.isFinite(options.fixedCost) || options.fixedCost < 0
                    || !Number.isFinite(options.holdingCost) || options.holdingCost < 0
                    || !Number.isFinite(options.elasticity) || options.elasticity < -3 || options.elasticity > 0
                  }
                >
                  <Play size={16} /> Run analysis
                </button>
              </StepActions>
            )}
          </section>
        )}

        {step === "results" && result && (
          <ResultsStep
            report={result.report}
            savedId={savedId}
            onBack={goBack}
            backLabel={backLabel}
            onOpen={openDashboard}
            onReset={reset}
          />
        )}
      </main>
    </div>
  );
}

/* ================= Step components ================= */

function SelectStep({
  owner,
  reading,
  onFile,
  onSample,
  onOpenSaved,
  onViewSaved,
}: {
  owner: string;
  reading: boolean;
  onFile: (file: File) => void;
  onSample: () => void;
  onOpenSaved: (id: string) => void;
  onViewSaved: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [saved, setSaved] = useState<DatasetSummary[]>([]);

  useEffect(() => {
    const load = () => listDatasets(owner).then(setSaved).catch(() => setSaved([]));
    load();
    window.addEventListener(DATASETS_EVENT, load);
    return () => window.removeEventListener(DATASETS_EVENT, load);
  }, [owner]);

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) onFile(dropped);
  }

  return (
    <>
      <section className="panel upload-panel">
        <div
          className={`dropzone ${dragging ? "is-dragging" : ""}`}
          onDragOver={event => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          aria-label="Upload a CSV file"
        >
          <span className="dropzone-icon">
            {reading ? <LoaderCircle size={28} className="spin" /> : <UploadCloud size={28} />}
          </span>
          <strong>{reading ? "Reading file…" : "Drop your CSV here, or click to browse"}</strong>
          <span>CSV, TSV or TXT · up to 150 MB · comma, semicolon or tab separated</span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            hidden
            data-testid="file-input"
            onChange={event => {
              const selected = event.target.files?.[0];
              if (selected) onFile(selected);
              event.target.value = "";
            }}
          />
        </div>

        <div className="upload-options">
          <button className="secondary-button" type="button" onClick={() => navigate("app")}>
            <ArrowLeft size={16} /> Back to dashboard
          </button>
          <button className="secondary-button" type="button" onClick={onSample}>
            <FlaskConical size={16} /> Try with sample data
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => downloadText("decisiontwin-template.csv", templateCsv())}
          >
            <Download size={16} /> Download CSV template
          </button>
        </div>
      </section>

      <div className="two-column-grid">
        <section className="panel">
          <PanelTitle title="What your file needs" />
          <ul className="requirements">
            <li><CircleCheck size={16} /> One row per sale, or per product per day</li>
            <li><CircleCheck size={16} /> <span><b>Date</b>, <b>product ID</b> and <b>quantity</b> columns</span></li>
            <li><CircleCheck size={16} /> <span>A <b>unit price</b> or <b>revenue</b> column</span></li>
            <li><CircleCheck size={16} /> At least {MIN_HISTORY_DAYS} days of history per product</li>
          </ul>
          <p className="muted section-description">
            Transaction exports like the UCI Online Retail dataset work as-is:
            negative quantities and invoices starting with “C” are treated as
            cancellations.
          </p>
        </section>

        <section className="panel">
          <PanelTitle title="What you get" />
          <ul className="requirements">
            <li><CircleCheck size={16} /> Backtested model leaderboard and 7-day forecasts</li>
            <li><CircleCheck size={16} /> 90% empirical prediction intervals</li>
            <li><CircleCheck size={16} /> Profit, loss probability and fill rate from 10,000 simulations</li>
            <li><CircleCheck size={16} /> Optimised price and reorder quantity per product</li>
          </ul>
        </section>
      </div>

      {saved.length > 0 && (
        <section className="panel">
          <PanelTitle
            title="Saved analyses"
            description="Stored in this browser for your account."
          />
          <div className="saved-list">
            {saved.map(item => (
              <div className="saved-item" key={item.id}>
                <span className="saved-icon"><Database size={18} /></span>
                <div className="saved-meta">
                  <strong>{item.name}</strong>
                  <span>
                    {item.products} products · {formatNumber(item.rows)} rows · as of{" "}
                    {formatDate(item.asOfDate)} · {item.fileName}
                  </span>
                </div>
                <div className="saved-actions">
                  <button className="secondary-button" type="button" onClick={() => onViewSaved(item.id)}>
                    Results
                  </button>
                  <button className="primary-button" type="button" onClick={() => onOpenSaved(item.id)}>
                    Open
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    onClick={() => {
                      if (window.confirm(`Delete “${item.name}”? This can't be undone.`)) {
                        deleteDataset(item.id, owner);
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function MapStep({
  file,
  mapping,
  dateFormat,
  onMappingChange,
  onDateFormatChange,
  onBack,
  onNext,
}: {
  file: LoadedFile;
  mapping: ColumnMapping;
  dateFormat: DateFormat;
  onMappingChange: (mapping: ColumnMapping) => void;
  onDateFormatChange: (format: DateFormat) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const problems = mappingProblems(mapping);
  const { headers, rows } = file.preview;
  const previewRows = rows.slice(0, 8);

  const detectedFormat = useMemo(() => {
    if (mapping.date === null) return null;
    return detectDateFormat(rows.slice(0, 500).map(row => row[mapping.date!] ?? ""));
  }, [mapping.date, rows]);

  const formatNames = { ymd: "Year-month-day", mdy: "Month/day/year", dmy: "Day/month/year" };

  function setRole(role: ColumnRole, value: string) {
    onMappingChange({ ...mapping, [role]: value === "" ? null : Number(value) });
  }

  return (
    <section className="panel upload-panel">
      <PanelTitle
        title="Check the column mapping"
        description="Columns were matched automatically. Adjust anything that looks wrong."
      />

      <div className="file-chip">
        <FileSpreadsheet size={18} />
        <strong>{file.name}</strong>
        <span>{formatBytes(file.size)} · {headers.length} columns</span>
      </div>

      <div className="mapping-grid">
        {roles.map(role => (
          <label className="mapping-field" key={role}>
            <span>
              {roleInfo[role].label}
              {roleInfo[role].required ? <em className="required">Required</em> : <em>Optional</em>}
            </span>
            <select
              value={mapping[role] ?? ""}
              onChange={event => setRole(role, event.target.value)}
              aria-label={`${roleInfo[role].label} column`}
            >
              <option value="">— Not in file —</option>
              {headers.map((header, index) => (
                <option key={`${header}-${index}`} value={index}>
                  {header || `Column ${index + 1}`}
                </option>
              ))}
            </select>
            <small>{roleInfo[role].help}</small>
          </label>
        ))}

        <label className="mapping-field">
          <span>Date format</span>
          <select
            value={dateFormat}
            onChange={event => onDateFormatChange(event.target.value as DateFormat)}
            aria-label="Date format"
          >
            <option value="auto">
              Detect automatically{detectedFormat ? ` (${formatNames[detectedFormat]})` : ""}
            </option>
            <option value="ymd">Year-month-day (2026-12-31)</option>
            <option value="mdy">Month/day/year (12/31/2026)</option>
            <option value="dmy">Day/month/year (31/12/2026)</option>
          </select>
          <small>Only matters for dates written with slashes.</small>
        </label>
      </div>

      <h3 className="preview-title">Preview</h3>
      <div className="table-scroll preview-table">
        <table className="data-table">
          <thead>
            <tr>
              {headers.map((header, index) => {
                const role = roles.find(item => mapping[item] === index);
                return (
                  <th key={`${header}-${index}`}>
                    {header}
                    {role && <span className="role-tag">{roleInfo[role].label}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {previewRows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {headers.map((_, index) => (
                  <td key={index}>{row[index] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {problems.length > 0 && (
        <div className="upload-alert is-warning">
          <AlertTriangle size={18} />
          <span>{problems.join(" ")}</span>
        </div>
      )}

      <StepActions>
        <button className="secondary-button" type="button" onClick={onBack}>
          <ArrowLeft size={16} /> Back to upload
        </button>
        <button className="primary-button" type="button" onClick={onNext} disabled={problems.length > 0}>
          Continue <ArrowRight size={16} />
        </button>
      </StepActions>
    </section>
  );
}

function ResultsStep({
  report,
  savedId,
  onBack,
  backLabel,
  onOpen,
  onReset,
}: {
  report: PipelineReport;
  savedId: string | null;
  onBack: () => void;
  backLabel: string;
  onOpen: (id: string) => void;
  onReset: () => void;
}) {
  const best = report.leaderboard[0];
  const feasible = report.products.filter(item => item.optimizer.status === "feasible").length;
  const atRisk = report.products.filter(item => item.current_plan.probability_of_loss_pct >= 40).length;

  function downloadResults() {
    const header = [
      "product_id", "product_name", "forecast_7d", "forecast_lower", "forecast_upper",
      "reference_price", "test_wape_pct", "current_expected_profit", "current_loss_probability_pct",
      "optimizer_status", "recommended_price", "recommended_reorder_qty",
      "recommended_expected_profit", "recommended_loss_probability_pct",
    ];
    const rows = report.products.map(item => [
      item.product_id, item.product_name, item.forecast, item.lower, item.upper,
      item.reference_price, item.test_wape, item.current_plan.expected_profit,
      item.current_plan.probability_of_loss_pct, item.optimizer.status,
      item.optimizer.selling_price, item.optimizer.reorder_quantity,
      item.optimizer.expected_profit, item.optimizer.probability_of_loss_pct,
    ]);
    const slug = report.dataset_name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadText(`${slug || "decisiontwin"}-results.csv`, toCsv([header, ...rows]));
  }

  return (
    <>
      <section className="panel results-hero">
        <div className="results-hero-copy">
          <span className="results-badge"><CircleCheck size={16} /> Analysis complete</span>
          <h2>{report.dataset_name}</h2>
          {savedId && (
            <p className="results-active">
              <LayoutDashboard size={14} /> The dashboard now shows this dataset.
            </p>
          )}
          <p>
            {formatNumber(report.rows_used)} rows analysed in {(report.duration_ms / 1000).toFixed(1)}s ·
            data from {formatDate(report.date_start)} to {formatDate(report.date_end)} ·
            forecasts from {formatDate(report.as_of_date)}
          </p>
        </div>
        <div className="results-actions">
          {savedId ? (
            <button className="primary-button" type="button" onClick={() => onOpen(savedId)}>
              <LayoutDashboard size={16} /> Open in dashboard
            </button>
          ) : (
            <span className="muted">Could not save to browser storage.</span>
          )}
          <button className="secondary-button" type="button" onClick={downloadResults}>
            <Download size={16} /> Download results
          </button>
          <button className="secondary-button" type="button" onClick={onReset}>
            <RotateCcw size={16} /> Analyse another file
          </button>
        </div>
      </section>

      <div className="metrics-grid">
        <ResultStat
          label="Products analysed"
          value={formatNumber(report.products_analyzed)}
          note={`${formatNumber(report.products_eligible)} eligible of ${formatNumber(report.products_found)} found`}
        />
        <ResultStat
          label="Selected model"
          value={modelLabel(report.selected_model)}
          note={`WAPE ${best.wape === null ? "N/A" : `${best.wape.toFixed(1)}%`} on ${formatNumber(best.records)} weekly backtests`}
          small
        />
        <ResultStat
          label="Optimised plans found"
          value={`${feasible} / ${report.products.length}`}
          note="Products with a plan that meets every constraint"
          tone={feasible === report.products.length ? "positive" : "warning"}
        />
        <ResultStat
          label="Current plans at risk"
          value={formatNumber(atRisk)}
          note="Default plans with ≥ 40% chance of loss"
          tone={atRisk > 0 ? "negative" : "positive"}
        />
      </div>

      {report.warnings.length > 0 && (
        <div className="upload-alert is-warning">
          <AlertTriangle size={18} />
          <ul>
            {report.warnings.slice(0, 6).map(item => <li key={item}>{item}</li>)}
            {report.warnings.length > 6 && <li>…and {report.warnings.length - 6} more notes.</li>}
          </ul>
        </div>
      )}

      <ResultsCharts products={report.products} />

      <section className="panel">
        <PanelTitle
          title="Product decisions"
          description="Forecast for the next 7 days, risk of the default plan, and the optimizer's recommendation."
        />
        <div className="table-scroll">
          <table className="data-table results-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>7-day forecast</th>
                <th>90% interval</th>
                <th>Price</th>
                <th>Default plan profit</th>
                <th>Loss risk</th>
                <th>Recommended plan</th>
                <th>Expected profit</th>
              </tr>
            </thead>
            <tbody>
              {report.products.map(item => (
                <tr key={item.product_id}>
                  <td>
                    <strong>{item.product_name}</strong>
                    <span className="cell-sub">{item.product_id}</span>
                  </td>
                  <td>{formatNumber(item.forecast, 1)} units</td>
                  <td>{formatNumber(item.lower, 0)}–{formatNumber(item.upper, 0)}</td>
                  <td>{formatCurrency(item.reference_price)}</td>
                  <td className={item.current_plan.expected_profit < 0 ? "negative-text" : ""}>
                    {formatCurrency(item.current_plan.expected_profit)}
                  </td>
                  <td>
                    <span className={`risk-pill ${riskTone(item.current_plan.probability_of_loss_pct)}`}>
                      {item.current_plan.probability_of_loss_pct.toFixed(1)}%
                    </span>
                  </td>
                  <td>
                    {item.optimizer.selling_price !== null ? (
                      <>
                        {formatCurrency(item.optimizer.selling_price)} · order {formatNumber(item.optimizer.reorder_quantity ?? 0)}
                        <span className="cell-sub">
                          {item.optimizer.feasible_count} of {item.optimizer.candidate_count} plans feasible
                        </span>
                      </>
                    ) : (
                      <span className="cell-warning" title={item.optimizer.note}>No feasible plan</span>
                    )}
                  </td>
                  <td className={(item.optimizer.expected_profit ?? 0) < 0 ? "negative-text" : "positive-text"}>
                    {item.optimizer.expected_profit === null ? "—" : formatCurrency(item.optimizer.expected_profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="two-column-grid">
        <section className="panel">
          <PanelTitle
            title="Model leaderboard"
            description="Weekly, non-overlapping backtests on the calibration period"
          />
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Model</th><th>MAE</th><th>RMSE</th><th>WAPE</th></tr>
              </thead>
              <tbody>
                {report.leaderboard.map(item => (
                  <tr key={item.model}>
                    <td>
                      {modelLabel(item.model)}
                      {item.model === report.selected_model && <span className="role-tag">Selected</span>}
                    </td>
                    <td>{formatNumber(item.mae, 2)}</td>
                    <td>{formatNumber(item.rmse, 2)}</td>
                    <td>{item.wape === null ? "N/A" : `${item.wape.toFixed(2)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <PanelTitle title="Data quality" description={`${formatNumber(report.rows_read)} rows read`} />
          <dl className="quality-list">
            <div><dt>Rows used</dt><dd>{formatNumber(report.rows_used)}</dd></div>
            {Object.entries(report.skip_reasons).map(([reason, count]) => (
              <div key={reason}><dt>Skipped · {reason}</dt><dd>{formatNumber(count)}</dd></div>
            ))}
            {Object.entries(report.ineligible_reasons).map(([reason, count]) => (
              <div key={reason}><dt>Products excluded · {reason}</dt><dd>{formatNumber(count)}</dd></div>
            ))}
            <div>
              <dt>Date format</dt>
              <dd>{{ ymd: "Year-month-day", mdy: "Month/day/year", dmy: "Day/month/year" }[report.date_format]}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="panel">
        <StepActions>
          <button className="secondary-button" type="button" onClick={onBack}>
            <ArrowLeft size={16} /> {backLabel}
          </button>
          {savedId && (
            <button className="primary-button" type="button" onClick={() => onOpen(savedId)}>
              Open in dashboard <ArrowRight size={16} />
            </button>
          )}
        </StepActions>
      </section>
    </>
  );
}

/* ================= Small pieces ================= */

function PanelTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="config-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function StepActions({ children }: { children: ReactNode }) {
  return <div className="step-actions">{children}</div>;
}

function ResultStat({
  label,
  value,
  note,
  tone,
  small,
}: {
  label: string;
  value: string;
  note: string;
  tone?: "positive" | "negative" | "warning";
  small?: boolean;
}) {
  return (
    <div className={`metric-card ${tone ?? ""}`}>
      <div className="metric-header">{label}</div>
      <div className={`metric-value ${small ? "metric-value-small" : ""}`}>{value}</div>
      <div className="metric-description">{note}</div>
    </div>
  );
}

function riskTone(probability: number) {
  if (probability >= 40) return "is-high";
  if (probability >= 15) return "is-medium";
  return "is-low";
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
