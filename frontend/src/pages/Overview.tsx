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


interface OverviewProps {
  data: DemoData;
  product: RetailProduct;
}


export default function Overview({
  data,
  product,
}: OverviewProps) {

  const forecast = product.forecast;

  const interval = product.prediction_interval;

  const metrics = product.historical_test_metrics;

  const weeklyMetrics =
    data.model_evaluation.held_out_test
      .non_overlapping_weekly;

  const recentRevenue = product.history.reduce(
    (total, day) => total + day.gross_sales_value,
    0
  );

  const intervalScale = Math.max(
    interval.upper,
    forecast.baseline_weekly_sales,
    1
  ) * 1.08;

  return (
    <div className="page-content">

      <header className="page-heading">

        <div>
          <div className="eyebrow">
            RETAIL DECISION INTELLIGENCE
          </div>

          <h1>Business overview</h1>

          <p>
            Historical sales, forecast uncertainty
            and decision intelligence.
          </p>
        </div>

        <span className="status-label">
          Historical demo
        </span>

      </header>

      <section className="product-heading">
        <div>
          <span className="muted">
            Selected product · {product.product_id}
          </span>

          <h2>{product.product_name}</h2>
        </div>

        <span className="muted">
          As of {formatDate(forecast.as_of_date)}
        </span>
      </section>

      <section className="metrics-grid">

        <MetricCard
          title="Seven-day sales forecast"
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
          value={formatCurrency(recentRevenue)}
          description="Gross merchandise sales · 90 days"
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

      <SalesHistoryChart history={product.history} />

      <section className="two-column-grid">

        <article className="panel">

          <div className="panel-heading">
            <div>
              <h2>Forecast uncertainty</h2>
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

          <div className="interval-track">

            <div
              className="interval-range"
              style={{
                left: `${interval.lower / intervalScale * 100}%`,
                width: `${(interval.upper - interval.lower)
                  / intervalScale * 100}%`,
              }}
            />

            <div
              className="interval-marker"
              style={{
                left: `${forecast.baseline_weekly_sales
                  / intervalScale * 100}%`,
              }}
            />

          </div>

          <p className="muted small-text">
            Nominal 90% empirical prediction interval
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
            28-day Moving Average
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
            will be configurable assumptions in the
            business simulator.
          </p>

        </div>

      </section>

      <footer className="data-attribution">
        Data: {data.data_source.name} — {data.data_source.author}.
        {" "}
        <a
          href={data.data_source.url}
          target="_blank"
          rel="noreferrer"
        >
          Dataset source
        </a>
        {" · "}
        {data.data_source.license}
        {" · "}
        Transformed and aggregated historical data.
      </footer>

    </div>
  );
}
