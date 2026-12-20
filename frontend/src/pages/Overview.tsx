import NumberField from "../components/NumberField";
import type { BusinessScenario } from "../types";
import type { useSimulation } from "../hooks/useSimulation";
import { Progress } from "../components/charts/InventoryDemandChart";
import { useMemo } from "react";
import {
  TrendingUp,
  Package,
  ShieldCheck,
  Banknote,
  Info,
} from "lucide-react";

import MetricCard from "../components/cards/MetricCard";

import SalesHistoryChart
  from "../components/charts/SalesHistoryChart";

import type { DemoData, RetailProduct } from "../types";

import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatDate,
} from "../utils/format";
import {
  buildHistoryWindow,
  filterHistoryToWindow,
  historyWindowDays,
} from "../components/charts/visualizationData";


interface OverviewProps {
  scenario: BusinessScenario;
  simulation: ReturnType<typeof useSimulation>;
  onScenarioChange: (scenario: BusinessScenario) => void;
  onReset: () => void;
  data: DemoData;
  product: RetailProduct;
  historyRangeDays: number | null;
  salesPeriod: "daily" | "weekly";
  onSalesPeriodChange: (period: "daily" | "weekly") => void;
}


export default function Overview({
  data,
  product,
  historyRangeDays,
  salesPeriod,
  onSalesPeriodChange, scenario, simulation, onScenarioChange, onReset,
}: OverviewProps) {

  const forecast = product.forecast;

  const interval = product.prediction_interval;

  const metrics = product.historical_test_metrics;

  const weeklyMetrics =
    data.model_evaluation.held_out_test
      .non_overlapping_weekly;
  const selectedModelName = data.model_evaluation.selected_model
    .replace(/[_-]+/g, " ")
    .replace(/\b[a-z]/g, letter => letter.toUpperCase());

  const allHistoricalObservations = useMemo(
    () => data.products.flatMap(item => item.history),
    [data.products]
  );
  const historyWindow = useMemo(
    () => buildHistoryWindow(allHistoricalObservations, historyRangeDays),
    [allHistoricalObservations, historyRangeDays]
  );
  const history = useMemo(
    () => filterHistoryToWindow(product.history, historyWindow),
    [product.history, historyWindow]
  );
  const observedDays = historyWindowDays(historyWindow);
  const recentRevenue = useMemo(
    () => history.reduce(
      (total, day) => total + day.gross_sales_value,
      0
    ),
    [history]
  );

  return (
    <div className="page-content">

      <header className="page-heading">

        <div>
          <h1>Business overview</h1>
          <p>{product.product_name} · As of {formatDate(forecast.as_of_date)}</p>
        </div>
        <span className="status-label">{data.demo_mode} dataset</span>
      </header>

      <section className="metrics-grid">

        <MetricCard
          title={`${data.forecast_horizon_days}-day sales forecast`}
          value={formatNumber(
            forecast.baseline_weekly_sales, 2
          )}
          description="Estimated recorded sales units"
          icon={TrendingUp}
        />

        <MetricCard
          title="Reference selling price"
          value={formatCurrency(
            forecast.reference_price
          )}
          description="Last observed transaction price, rounded"
          icon={Banknote}
        />

        <MetricCard
          title="Historical sales value"
          value={history.length === 0 ? "—" : formatCurrency(recentRevenue)}
          description={history.length === 0
            ? "No historical observations in this range"
            : `Gross sales · ${observedDays} calendar days · ${history.length} observations`}
          icon={Package}
        />

        <MetricCard
          title="Historical test WAPE"
          value={formatPercent(metrics.wape)}
          description={`${metrics.records} weekly test forecasts`}
          icon={ShieldCheck}
          tone="warning"
        />

      </section>

      <div className="analysis-grid">
        <SalesHistoryChart
          history={history}
          productName={product.product_name}
          period={salesPeriod}
          onPeriodChange={onSalesPeriodChange}
        />
        {simulation.error ? <div role="alert" className="error-message">{simulation.error}</div>
          : simulation.result ? <Progress summary={simulation.result.summary}/>
          : <p role="status">Updating scenario performance…</p>}
      </div>

      <section className="panel scenario-strip">
        <div>
          <h2>Business scenario</h2>
          <p aria-live="polite" className="small-text">
            Expected profit {simulation.result
              ? formatCurrency(simulation.result.summary.expected_profit)
              : "—"}
          </p>
          <p className="muted small-text">{data.forecast_horizon_days}-day forecast · Shared with Digital Twin</p>
        </div>
        <NumberField label="Selling price (£)" value={scenario.selling_price}
          min={0.01} step={0.01}
          onChange={selling_price => onScenarioChange({...scenario, selling_price})} />
        <NumberField label="Reorder quantity" value={scenario.reorder_quantity}
          min={0} onChange={reorder_quantity => onScenarioChange({...scenario, reorder_quantity})} />
        <button className="secondary-button" onClick={onReset}>Reset scenario</button>
      </section>

      <section className="two-column-grid">

        <article className="panel">

          <div className="panel-heading">
            <div>
              <h2>{data.forecast_horizon_days}-day aggregate forecast · units</h2>
              <p>
                {formatDate(forecast.forecast_start)}
                {" – "}
                {formatDate(forecast.forecast_end)}
              </p>
            </div>
          </div>

          <div className="interval-metrics">

            <div>
              <span>Lower estimate</span>
              <strong>
                {formatNumber(interval.lower, 2)}
              </strong>
            </div>

            <div>
              <span>Point forecast</span>
              <strong className="blue-text">
                {formatNumber(
                  forecast.baseline_weekly_sales, 2
                )}
              </strong>
            </div>

            <div>
              <span>Upper estimate</span>
              <strong>
                {formatNumber(interval.upper, 2)}
              </strong>
            </div>

          </div>

          <p className="muted small-text">
            Nominal {formatPercent(interval.nominal_coverage_pct)} empirical prediction interval
            based on {product.uncertainty.calibration_records}
            {" "}historical forecast residuals.
          </p>

        </article>

        <article className="panel">

          <div className="panel-heading">
            <div>
              <h2>Forecasting model</h2>
              <p>Held-out weekly evaluation · All products</p>
            </div>
          </div>

          <div className="model-name">
            {selectedModelName}
          </div>

          <dl className="statistics">

            <div>
              <dt>MAE</dt>
              <dd>{formatNumber(weeklyMetrics.mae, 2)}</dd>
            </div>

            <div>
              <dt>WAPE</dt>
              <dd>{formatPercent(weeklyMetrics.wape)}</dd>
            </div>

            <div>
              <dt>Interval coverage</dt>
              <dd>
                {formatPercent(
                  weeklyMetrics.interval_coverage_pct
                )}
              </dd>
            </div>

            <div>
              <dt>Test forecasts</dt>
              <dd>{weeklyMetrics.records}</dd>
            </div>

          </dl>

        </article>

      </section>

      <section className="panel insight-panel">

        <Info size={22} className="blue-text" />

        <div>

          <h2>Understand your forecast</h2>

          <p>
            Forecasts estimate historical recorded sales
            rather than unconstrained customer demand.
            Prediction intervals communicate uncertainty
            and are not guaranteed future outcomes.
          </p>

          <p>
            Inventory, procurement costs and price elasticity
            are configurable in Digital Twin.
          </p>

        </div>

      </section>

      <footer className="data-attribution">
        Data: {data.data_source.name} — {data.data_source.author}.
        {" "}
        {data.data_source.url && (
          <>
            <a
              href={data.data_source.url}
              target="_blank"
              rel="noreferrer"
            >
              Dataset source
            </a>
            {" · "}
          </>
        )}
        {data.data_source.license}
        {" · "}
        Transformed and aggregated historical data.
      </footer>

    </div>
  );
}
