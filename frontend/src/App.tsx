import {
  useEffect,
  useState,
  useMemo,
  lazy,
  Suspense,
} from "react";

import {
  BrainCircuit,
  LayoutDashboard,
  ChartNoAxesCombined,
  SlidersHorizontal,
  ShieldAlert,
  Target,
  Lightbulb,
  Database,
  LogOut,
  UploadCloud,
  House,
} from "lucide-react";

import type { SessionUser } from "./site/auth";
import { initials } from "./site/auth";

import type {
  DemoData,
  RetailProduct,
  BusinessScenario,
  OptimizationConstraints,
} from "./types";

import type {
  DetailPage,
} from "./pages/DashboardPages";

import { loadDemoData, validateDemoData } from "./services/demoData";
import {
  DATASETS_EVENT,
  SAMPLE_DATASET_ID,
  getActiveDatasetId,
  getDataset,
  listDatasets,
  setActiveDatasetId,
  type DatasetSummary,
} from "./upload/storage";

import { validateConstraints } from "./engine/optimizer";
import { calculateOutcome } from "./engine/business";

import { useOptimization } from "./hooks/useOptimization";
import { useSimulation } from "./hooks/useSimulation";
import {
  buildHistoryWindow,
  historyWindowDays,
} from "./components/charts/visualizationData";


const Overview = lazy(
  () => import("./pages/Overview")
);

const DashboardPages = lazy(
  () => import("./pages/DashboardPages")
);

type PageName = "Overview" | DetailPage;


const navigation = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Forecast", icon: ChartNoAxesCombined },
  { name: "Digital Twin", icon: SlidersHorizontal },
  { name: "Risk Analysis", icon: ShieldAlert },
  { name: "Optimizer", icon: Target },
  { name: "Decision Insights", icon: Lightbulb },
] as const;


function Workspace({
  data,
  product,
  onProductChange, historyRangeDays, setHistoryRangeDays, salesPeriod, setSalesPeriod,
  user,
  onSignOut,
  datasetId,
  datasets,
  onDatasetChange,
}: {
  user: SessionUser;
  onSignOut: () => void;
  datasetId: string;
  datasets: DatasetSummary[];
  onDatasetChange: (id: string) => void;
  data: DemoData;
  product: RetailProduct;
  historyRangeDays: number | null;
  setHistoryRangeDays: (days: number | null) => void;
  salesPeriod: "daily" | "weekly";
  setSalesPeriod: (period: "daily" | "weekly") => void;
  onProductChange: (id: string) => void;
}) {

  const [page, setPage] =
    useState<PageName>("Overview");

  const [scenario, setScenario] =
    useState<BusinessScenario>({
      ...product.default_scenario,
    });

  const [constraints, setConstraints] =
    useState<OptimizationConstraints>({
      ...product.default_constraints,
    });

  const optimization = useOptimization();

  const bootstrap = product.uncertainty.bootstrap;
  const allHistoricalObservations = useMemo(
    () => data.products.flatMap(item => item.history),
    [data.products]
  );
  const allHistoryWindow = useMemo(
    () => buildHistoryWindow(allHistoricalObservations, null),
    [allHistoricalObservations]
  );
  const availableHistoryDays = historyWindowDays(allHistoryWindow);

  const scenarioError = useMemo(() => {
    try {
      calculateOutcome(scenario);
      return null;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Invalid business inputs.";
    }
  }, [scenario]);

  const simulation = useSimulation(
    scenario,
    bootstrap,
    scenarioError
  );

  const constraintsError = useMemo(() => {

    try {
      validateConstraints(constraints);
      return null;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Invalid constraints.";
    }

  }, [constraints]);


  function updateScenario(value: BusinessScenario) {

    optimization.invalidate();
    setScenario(value);
  }

  function updateConstraints(
    value: OptimizationConstraints
  ) {

    optimization.invalidate();
    setConstraints(value);
  }

  function reset() {

    optimization.invalidate();

    setScenario({
      ...product.default_scenario,
    });

    setConstraints({
      ...product.default_constraints,
    });
  }

  function run(
    mode: "optimize" | "sensitivity"
  ) {

    if (scenarioError || constraintsError) return;

    const initialOrder =
      product.default_scenario.reorder_quantity;

    const extraOrders =
      product.product_id === data.benchmark.product_id

        ? data.benchmark.reference_order_quantities

        : [
            initialOrder,
            Math.floor(initialOrder * 0.75),
            Math.ceil(initialOrder * 1.25),
          ];

    optimization.run({
      mode,
      scenario,
      bootstrap,
      constraints,
      extraOrders,
    });
  }


  return (

    <div className="app-shell">

      <aside className="sidebar">

        <div className="brand">

          <div className="brand-icon">
            <BrainCircuit size={25} />
          </div>

          <div>
            <strong>DecisionTwin AI</strong>
            <span>Decision Intelligence</span>
          </div>

        </div>

        <div className="navigation-label">
          WORKSPACE
        </div>

        <nav className="navigation">

          {navigation.map(item => {

            const Icon = item.icon;

            return (

              <button
                key={item.name}
                className={
                  `nav-item ${page === item.name
                    ? "active"
                    : ""}`
                }
                onClick={() => setPage(item.name)}
                aria-current={
                  page === item.name
                    ? "page"
                    : undefined
                }
              >

                <Icon size={19} />
                <span>{item.name}</span>

              </button>

            );
          })}

        </nav>

        <div className="sidebar-data">

          <div className="navigation-label">
            DATA
          </div>

          <select
            aria-label="Dataset"
            value={datasetId}
            onChange={event => onDatasetChange(event.target.value)}
          >
            <option value={SAMPLE_DATASET_ID}>
              Sample · UCI Online Retail II
            </option>
            {datasets.map(item => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>

          <a className="secondary-button" href="#/upload">
            <UploadCloud size={15} />
            <span>Upload data</span>
          </a>

        </div>

        <div className="sidebar-account">

          <div className="sidebar-user">
            <span className="sidebar-avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <div>
              <strong>{user.name}</strong>
              <span>{user.guest ? "Guest session" : user.email}</span>
            </div>
          </div>

          <div className="sidebar-account-actions">
            <a className="sidebar-action" href="#/">
              <House size={15} />
              <span>Home</span>
            </a>
            <button
              type="button"
              className="sidebar-action"
              onClick={onSignOut}
            >
              <LogOut size={15} />
              <span>Sign out</span>
            </button>
          </div>

        </div>

        <div className="sidebar-footer">

          <Database size={18} />

          <div>
            <strong>{data.data_source.name}</strong>
            <span>{data.demo_mode} dataset</span>
          </div>

        </div>

      </aside>

      <main className="main-content">

        <header className="topbar" aria-label="Workspace filters">

          <div className="topbar-title">
            <SlidersHorizontal size={16} /> Workspace filters
          </div>

          <div className="topbar-controls">
            {page === "Overview" && (
              <label className="product-selector" htmlFor="history-range">
                <span>History</span>
                <select
                  id="history-range"
                  aria-label="Historical date range"
                  value={historyRangeDays ?? "all"}
                  onChange={event => {
                    const value = event.target.value;
                    setHistoryRangeDays(
                      value === "all" ? null : Number(value)
                    );
                  }}
                >
                  <option value="all">
                    All history ({availableHistoryDays} days)
                  </option>
                  {[30, 60, 90]
                    .filter(days => days <= availableHistoryDays)
                    .map(days => (
                      <option key={days} value={days}>
                        Last {days} days
                      </option>
                    ))}
                </select>
              </label>
            )}

            <label className="product-selector" htmlFor="product-select">
              <span>Product</span>

              <select
                id="product-select"
                aria-label="Product"
                value={product.product_id}
                onChange={event =>
                  onProductChange(event.target.value)
                }
              >

                {data.products.map(item => (

                  <option
                    key={item.product_id}
                    value={item.product_id}
                  >

                    {item.product_id}
                    {" — "}
                    {item.product_name}

                  </option>

                ))}

              </select>

            </label>
          </div>

        </header>

        <Suspense fallback={
          <div className="page-content">
            Loading workspace...
          </div>
        }>

          {page === "Overview" ? (

            <Overview
              data={data}
              product={product}
              historyRangeDays={historyRangeDays}
              salesPeriod={salesPeriod}
              {...{scenario, simulation}}
              onScenarioChange={updateScenario}
              onReset={() => updateScenario({...product.default_scenario})}
              onSalesPeriodChange={setSalesPeriod}
            />

          ) : (

            <DashboardPages
              page={page}
              data={data}
              product={product}

              scenario={scenario}
              constraints={constraints}

              simulation={simulation.result}
              simulationBusy={simulation.busy}
              simulationError={simulation.error}
              scenarioError={scenarioError}
              constraintsError={constraintsError}

              result={optimization.result}
              baselineCandidate={optimization.baselineCandidate}
              sensitivity={optimization.sensitivity}

              busy={optimization.busy}
              workerError={optimization.error}

              onScenarioChange={updateScenario}
              onConstraintsChange={updateConstraints}

              onRun={run}
              onCancel={optimization.cancel}
              onReset={reset}
            />

          )}

        </Suspense>

      </main>

    </div>
  );
}


export default function App({
  user,
  onSignOut,
}: {
  user: SessionUser;
  onSignOut: () => void;
}) {

  const [data, setData] =
    useState<DemoData | null>(null);

  const [historyRangeDays, setHistoryRangeDays] =
    useState<number | null>(null);

  const [salesPeriod, setSalesPeriod] =
    useState<"daily" | "weekly">("daily");

  const [productId, setProductId] = useState("");

  const [error, setError] =
    useState<string | null>(null);

  const [datasetId, setDatasetId] = useState(
    () => getActiveDatasetId(user.email)
  );

  const [datasets, setDatasets] =
    useState<DatasetSummary[]>([]);

  // Keep the active dataset and saved list in sync with Data Studio.
  useEffect(() => {

    const refresh = () => {
      setDatasetId(getActiveDatasetId(user.email));
      listDatasets(user.email)
        .then(setDatasets)
        .catch(() => setDatasets([]));
    };

    refresh();
    // Same tab (Data Studio) and other open tabs both trigger a refresh.
    window.addEventListener(DATASETS_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(DATASETS_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };

  }, [user.email]);

  useEffect(() => {

    const controller = new AbortController();

    setData(null);
    setError(null);

    const load: Promise<DemoData> =
      datasetId === SAMPLE_DATASET_ID
        ? loadDemoData(controller.signal)
        : getDataset(datasetId).then(stored => {
            if (!stored) {
              throw new Error("missing-dataset");
            }
            validateDemoData(stored.data);
            return stored.data;
          });

    load

      .then(result => {

        if (controller.signal.aborted) return;

        setData(result);
        setProductId(result.default_product_id);

      })

      .catch((err: unknown) => {

        if (controller.signal.aborted) return;

        // A deleted or unreadable upload falls back to the sample.
        if (datasetId !== SAMPLE_DATASET_ID) {
          setActiveDatasetId(user.email, SAMPLE_DATASET_ID);
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load application data."
        );
      });

    return () => controller.abort();

  }, [datasetId, user.email]);

  if (error) {

    return (

      <div className="loading-screen">

        <h1>Unable to load DecisionTwin AI</h1>

        <p>{error}</p>

        <button
          className="primary-button"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>

      </div>
    );
  }

  const product = data?.products.find(
    item => item.product_id === productId
  );

  if (!data || !product) {

    return (

      <div className="loading-screen">

        <BrainCircuit
          size={48}
          className="blue-text"
        />

        <h1>DecisionTwin AI</h1>

        <p>Loading sales data...</p>

      </div>
    );
  }

  return (

    <Workspace
      key={`${datasetId}:${product.product_id}`}
      data={data}
      product={product}
      {...{historyRangeDays, setHistoryRangeDays, salesPeriod, setSalesPeriod}}
      onProductChange={setProductId}
      user={user}
      onSignOut={onSignOut}
      datasetId={datasetId}
      datasets={datasets}
      onDatasetChange={id => setActiveDatasetId(user.email, id)}
    />

  );
}
