import NumberField from "../components/NumberField";
import { useMemo } from "react";

import type {
  DemoData,
  RetailProduct,
  BusinessScenario,
  OptimizationConstraints,
} from "../types";

import type {
  EvaluatedCandidate,
  OptimizationResult,
} from "../engine/optimizer";

import type {
  SimulationSummary,
  WeightedOutcome,
} from "../engine/monteCarlo";

import {
  explainConstraints,
  type SensitivityResult,
} from "../engine/explainability";

import { calculateOutcome } from "../engine/business";
import Sensitivity from "../components/charts/Sensitivity";
import InventoryDemandChart
  from "../components/charts/InventoryDemandChart";
import { ProfitHistogramChart } from "../components/charts/ProfitRiskCharts";
import ConstraintActualLimitChart
  from "../components/charts/ConstraintActualLimitChart";


import {
  formatCurrency as money,
  formatNumber as number,
  formatPercent as percent,
  formatDate,
} from "../utils/format";


export type DetailPage =
  | "Forecast"
  | "Digital Twin"
  | "Risk Analysis"
  | "Optimizer"
  | "Decision Insights";

interface Props {
  page: DetailPage;
  data: DemoData;
  product: RetailProduct;

  scenario: BusinessScenario;
  constraints: OptimizationConstraints;

  simulation: {
    rows: WeightedOutcome[];
    summary: SimulationSummary;
  } | null;
  simulationBusy: boolean;
  simulationError: string | null;

  scenarioError: string | null;
  constraintsError: string | null;

  result: OptimizationResult | null;
  baselineCandidate: EvaluatedCandidate | null;
  sensitivity: SensitivityResult[] | null;

  busy: boolean;
  workerError: string | null;

  onScenarioChange: (scenario: BusinessScenario) => void;

  onConstraintsChange:
    (constraints: OptimizationConstraints) => void;

  onRun: (mode: "optimize" | "sensitivity") => void;

  onCancel: () => void;
  onReset: () => void;
}


function Stat({
  label,
  value,
  tone = "",
}: {
  label: string;
  value: string;
  tone?: string;
}) {

  return (
    <article className="panel compact-stat">
      <span className="muted">{label}</span>
      <strong className={tone}>{value}</strong>
    </article>
  );
}

function formatConstraintValue(
  value: number | null,
  unit: string
): string {
  if (value === null) return "N/A";
  if (unit === "GBP") return money(value);
  if (unit === "percentage points") return percent(value, 2);
  return `${number(value, 2)} units`;
}


function ForecastPage({ data, product }: Props) {

  const forecast = product.forecast;
  const interval = product.prediction_interval;

  const validation = data.model_evaluation
    .validation_results
    .filter(item =>
      item.evaluation === "non_overlapping_weekly"
    )
    .sort((a, b) => a.mae - b.mae);

  const metrics = product.historical_test_metrics;

  return (
    <>

      <div className="metrics-grid">

        <Stat
          label={`${data.forecast_horizon_days}-day forecast`}
          value={number(forecast.baseline_weekly_sales, 2)}
        />

        <Stat
          label="Lower estimate"
          value={number(interval.lower, 2)}
        />

        <Stat
          label="Upper estimate"
          value={number(interval.upper, 2)}
        />

        <Stat
          label="Calibration observations"
          value={number(
            product.uncertainty.calibration_records
          )}
        />

      </div>

      <section className="panel">

        <h2>{data.forecast_horizon_days}-day aggregate forecast · units</h2>

        <p className="section-description">
          {formatDate(forecast.forecast_start)}
          {" – "}
          {formatDate(forecast.forecast_end)}
        </p>

        <p className="muted section-description">
          Nominal {interval.nominal_coverage_pct}%
          empirical prediction interval.
          Historical sales are used as a proxy for demand.
        </p>

      </section>

      <section className="panel">

        <h2>Product-level forecast accuracy</h2>

        <div className="statistics result-spacing">

          <div>
            <dt>MAE</dt>
            <dd>{number(metrics.mae, 2)}</dd>
          </div>

          <div>
            <dt>RMSE</dt>
            <dd>{number(metrics.rmse, 2)}</dd>
          </div>

          <div>
            <dt>WAPE</dt>
            <dd>{percent(metrics.wape)}</dd>
          </div>

          <div>
            <dt>Bias</dt>
            <dd>{number(metrics.bias, 2)} units</dd>
          </div>

          <div>
            <dt>R²</dt>
            <dd>{metrics.r2 === null ? "N/A" : number(metrics.r2, 3)}</dd>
          </div>

          <div>
            <dt>Interval coverage</dt>
            <dd>
              {percent(metrics.interval_coverage_pct)}
            </dd>
          </div>

          <div>
            <dt>Test observations</dt>
            <dd>{metrics.records}</dd>
          </div>

        </div>

        <p className="muted section-description">
          MAE, RMSE, WAPE, bias, R² and interval coverage are measured
          on the product's held-out weekly test observations
          ({metrics.records} records). The aggregate forecast and empirical
          interval above covers the full {data.forecast_horizon_days}-day planning period.
        </p>

      </section>

      <section className="panel">

        <h2>Model validation leaderboard</h2>

        <p className="muted section-description">
          Weekly evaluation across all {data.products.length} products
        </p>

        <div className="table-scroll">

          <table className="data-table">

            <thead>
              <tr>
                <th>Model</th>
                <th>MAE</th>
                <th>RMSE</th>
                <th>WAPE</th>
              </tr>
            </thead>

            <tbody>

              {validation.map(item => (

                <tr key={item.model}>

                  <td>
                    {item.model.replaceAll("_", " ")}
                    {item.model ===
                      data.model_evaluation.selected_model
                      && " (selected)"}
                  </td>

                  <td>{number(item.mae, 2)}</td>
                  <td>{number(item.rmse, 2)}</td>
                  <td>{percent(item.wape)}</td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </section>

    </>
  );
}


function DigitalTwinPage(props: Props) {

  const {
    product,
    scenario,
    simulation,
    simulationBusy,
    simulationError,
    scenarioError,
    onScenarioChange,
    onReset,
  } = props;

  function update(
    field: keyof BusinessScenario,
    value: number
  ) {

    onScenarioChange({
      ...scenario,
      [field]: value,
    });
  }

  const outcome = useMemo(
    () => scenarioError ? null : calculateOutcome(scenario),
    [scenario, scenarioError]
  );

  return (
    <>

      <div className="two-column-grid">

        <section className="panel">

          <h2>Business assumptions</h2>

          <p className="muted section-description">
            Editable assumptions, not measured historical costs
          </p>

          <div className="input-grid">

            <NumberField
              label="Selling price (£)"
              value={scenario.selling_price}
              min={0.01}
              step={0.01}
              onChange={v => update("selling_price", v)}
            />

            <NumberField
              label="Unit procurement cost (£)"
              value={scenario.unit_cost}
              min={0}
              step={0.01}
              onChange={v => update("unit_cost", v)}
            />

            <NumberField
              label="Opening inventory"
              value={scenario.opening_inventory}
              min={0}
              onChange={v => update("opening_inventory", v)}
            />

            <NumberField
              label="Reorder quantity"
              value={scenario.reorder_quantity}
              min={0}
              onChange={v => update("reorder_quantity", v)}
            />

            <NumberField
              label="Fixed weekly expenses (£)"
              value={scenario.fixed_cost}
              min={0}
              step={0.01}
              onChange={v => update("fixed_cost", v)}
            />

            <NumberField
              label="Holding cost per unit (£)"
              value={scenario.holding_cost_per_unit}
              min={0}
              step={0.01}
              onChange={v =>
                update("holding_cost_per_unit", v)
              }
            />

            <NumberField
              label="Assumed price elasticity"
              value={scenario.price_elasticity}
              min={-3}
              max={0}
              step={0.1}
              onChange={v => update("price_elasticity", v)}
            />

          </div>

          <button
            className="secondary-button"
            onClick={onReset}
          >
            Reset product assumptions
          </button>

        </section>

        <section className="panel">

          <h2>Deterministic outcome</h2>

          <p className="muted section-description">
            Calculated from the point forecast
          </p>

          {outcome && (

            <div className="statistics result-spacing">

              <div>
                <dt>Potential sales</dt>
                <dd>{number(outcome.potential_sales)}</dd>
              </div>

              <div>
                <dt>Units sold</dt>
                <dd>{number(outcome.units_sold)}</dd>
              </div>

              <div>
                <dt>Revenue</dt>
                <dd>{money(outcome.revenue)}</dd>
              </div>

              <div>
                <dt>Operating profit</dt>
                <dd className={
                  outcome.operating_profit < 0
                    ? "negative-text"
                    : "positive-text"
                }>
                  {money(outcome.operating_profit)}
                </dd>
              </div>

              <div>
                <dt>Remaining inventory</dt>
                <dd>{number(outcome.remaining_inventory)}</dd>
              </div>

              <div>
                <dt>Potential missed sales</dt>
                <dd>{number(outcome.missed_sales)}</dd>
              </div>

              <div>
                <dt>Procurement cash outflow</dt>
                <dd>{money(
                  outcome.procurement_cash_outflow
                )}</dd>
              </div>

              <div>
                <dt>Operating cash flow</dt>
                <dd>{money(outcome.operating_cash_flow)}</dd>
              </div>

            </div>

          )}

        </section>

      </div>

      {(scenarioError || simulationError) && (
        <div className="error-message" role="alert">
          {scenarioError || simulationError}
        </div>
      )}

      {simulation && (
        <div className="two-column-grid twin-results">
        <section className="panel">

          <h2>Uncertainty-adjusted outcomes</h2>

          <div className="metrics-grid result-spacing">

            <Stat
              label="Expected operating profit"
              value={money(
                simulation.summary.expected_profit
              )}
              tone={
                simulation.summary.expected_profit < 0
                  ? "negative-text"
                  : "positive-text"
              }
            />

            <Stat
              label="Probability of loss"
              value={percent(
                simulation.summary.probability_of_loss_pct
              )}
            />

            <Stat
              label="Stockout probability"
              value={percent(
                simulation.summary.stockout_probability_pct
              )}
            />

            <Stat
              label="Expected fill rate"
              value={percent(
                simulation.summary.expected_fill_rate_pct
              )}
            />

          </div>

        </section>
        <InventoryDemandChart summary={simulation.summary}/>
        </div>
      )}

      {simulationBusy && (
        <p className="simulation-status" role="status" aria-live="polite">
          Recalculating weighted outcomes for the current assumptions…
        </p>
      )}

    </>
  );
}


function RiskPage({
  constraints,
  simulation,
  simulationBusy,
  scenarioError,
  simulationError,
}: Props) {

  if (!simulation) {
    if (simulationBusy) {
      return (
        <p className="simulation-status" role="status" aria-live="polite">
          Recalculating weighted risk outcomes for the current assumptions…
        </p>
      );
    }
    return (
      <div className="error-message" role="alert">
        {scenarioError || simulationError || "Simulation results are unavailable."}
      </div>
    );
  }

  const { summary, rows } = simulation;

  return (
    <>

      <div className="metrics-grid">

        <Stat
          label="Expected profit"
          value={money(summary.expected_profit)}
          tone={summary.expected_profit < 0
            ? "negative-text"
            : "positive-text"}
        />

        <Stat
          label="Loss probability"
          value={percent(summary.probability_of_loss_pct)}
        />

        <Stat
          label="Stockout probability"
          value={percent(summary.stockout_probability_pct)}
        />

        <Stat
          label="Worst 5% average profit"
          value={money(summary.profit_cvar_05)}
        />

      </div>

      <ProfitHistogramChart rows={rows} defaultTarget={constraints.min_expected_profit} />
      <div>
        <section className="panel">

        <h2>Profit and inventory risk metrics</h2>

        <div className="statistics result-spacing">

          {[
            ["5th percentile profit", money(summary.profit_p05)],
            ["Median profit", money(summary.median_profit)],
            ["95th percentile profit", money(summary.profit_p95)],
            ["Profit standard deviation", money(summary.profit_std)],
            ["Expected missed sales", number(summary.expected_missed_sales, 2)],
            ["Expected remaining stock", number(summary.expected_remaining_inventory, 2)],
            ["Expected fill rate", percent(summary.expected_fill_rate_pct)],
            ["Expected cash flow", money(summary.expected_cash_flow)],
          ].map(([label, value]) => (

            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>

          ))}

        </div>

        </section>
      </div>

    </>
  );
}


function OptimizerPage(props: Props) {

  const {
    product,
    constraints,
    result,

    busy,
    workerError,
    scenarioError,
    constraintsError,
    onConstraintsChange,
    onRun,
    onCancel,
  } = props;

  function update(
    field: keyof OptimizationConstraints,
    value: number
  ) {

    onConstraintsChange({
      ...constraints,
      [field]: value,
    });
  }

  const fields: {
    key: keyof OptimizationConstraints;
    label: string;
    min?: number;
    max?: number;
    step?: number;
  }[] = [

    {
      key: "min_price_pence",
      label: "Minimum price (pence)",
      min: 1,
    },
    {
      key: "max_price_pence",
      label: "Maximum price (pence)",
      min: 1,
    },
    {
      key: "price_step_pence",
      label: "Price increment (pence)",
      min: 1,
    },
    {
      key: "reorder_step",
      label: "Reorder increment (units)",
      min: 1,
    },
    {
      key: "procurement_budget",
      label: "Procurement budget (£)",
      min: 0,
      step: 0.01,
    },
    {
      key: "inventory_capacity",
      label: "Inventory capacity",
      min: 0,
    },
    {
      key: "max_loss_probability_pct",
      label: "Maximum loss probability (%)",
      min: 0,
      max: 100,
      step: 0.1,
    },
    {
      key: "min_fill_rate_pct",
      label: "Minimum fill rate (%)",
      min: 0,
      max: 100,
      step: 0.1,
    },
    {
      key: "min_expected_profit",
      label: "Minimum expected profit (£)",
      step: 0.01,
    },
    {
      key: "risk_aversion",
      label: "Risk aversion (0–1)",
      min: 0,
      max: 1,
      step: 0.05,
    },
  ];

  const candidate =
    result?.recommendation
    ?? result?.best_diagnostic_candidate;

  return (
    <>

      {!scenarioError && !constraintsError && (
        <Sensitivity scenario={props.scenario} baseline={product.default_scenario}
          bootstrap={product.uncertainty.bootstrap} constraints={constraints}
          apply={props.onScenarioChange}/>
      )}

      <section className="panel">

        <h2>Optimization constraints</h2>

        <p className="muted section-description">
          Search for pricing and inventory decisions that
          satisfy every specified constraint.
        </p>

        <div className="input-grid">

          {fields.map(field => (

            <NumberField
              key={field.key}
              label={field.label}
              value={constraints[field.key]}
              min={field.min}
              max={field.max}
              step={field.step}
              onChange={value =>
                update(field.key, value)
              }
            />

          ))}

        </div>

        <div className="action-row">

          <button
            className="primary-button"
            disabled={
              busy
              || Boolean(scenarioError)
              || Boolean(constraintsError)
            }
            onClick={() => onRun("optimize")}
          >
            {busy ? "Calculating..." : "Run optimization"}
          </button>

          {busy && (
            <button
              className="secondary-button"
              onClick={onCancel}
            >
              Cancel
            </button>
          )}

        </div>

        {(constraintsError || scenarioError || workerError) && (

          <div className="error-message" role="alert">
            {constraintsError || scenarioError || workerError}
          </div>

        )}

      </section>

      {result && (
        <>

          <section className="panel">

            <h2 className={
              result.recommendation
                ? "positive-text"
                : "warning-text"
            }>
              {result.recommendation
                ? "Feasible strategy identified"
                : "No feasible strategy"}
            </h2>

            <p className="section-description">
              {result.feasible_candidate_count}
              {" of "}
              {result.candidate_count}
              {" candidate strategies satisfy all constraints."}
            </p>

          </section>

          {candidate && (

            <>

              <div className="metrics-grid">

                <Stat
                  label="Candidate selling price"
                  value={money(candidate.selling_price)}
                />

                <Stat
                  label="Candidate reorder"
                  value={number(candidate.reorder_quantity)}
                />

                <Stat
                  label="Expected profit"
                  value={money(candidate.expected_profit)}
                />

                <Stat
                  label="Risk-adjusted objective"
                  value={money(candidate.objective_score)}
                />

              </div>

              {!result.recommendation && (

                <div className="warning-message">
                  This candidate is diagnostic only.
                  It does not satisfy every business constraint.
                </div>

              )}

            </>

          )}

          <section className="panel">

            <h2>Top 20 evaluated strategies</h2>

            <div className="table-scroll">

              <table className="data-table">

                <thead>
                  <tr>
                    <th>Price</th>
                    <th>Reorder</th>
                    <th>Profit</th>
                    <th>Loss risk</th>
                    <th>Fill rate</th>
                    <th>Objective</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>

                  {result.candidates.slice(0, 20).map(item => (

                    <tr key={
                      `${item.selling_price}-${item.reorder_quantity}`
                    }>

                      <td>{money(item.selling_price)}</td>
                      <td>{item.reorder_quantity}</td>
                      <td>{money(item.expected_profit)}</td>
                      <td>{percent(item.probability_of_loss_pct)}</td>
                      <td>{percent(item.expected_fill_rate_pct)}</td>
                      <td>{money(item.objective_score)}</td>

                      <td className={
                        item.feasible
                          ? "positive-text"
                          : "negative-text"
                      }>
                        {item.feasible ? "Feasible" : "Rejected"}
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          </section>

        </>
      )}

    </>
  );
}


function InsightsPage(props: Props) {

  const {
    result,
    constraints,
    simulation,
    sensitivity,
    busy,
    workerError,
    scenarioError,
    constraintsError,
    onRun,
    onCancel,
  } = props;

  const candidate =
    result?.recommendation
    ?? result?.best_diagnostic_candidate;

  const checks = candidate
    ? explainConstraints(candidate, constraints)
    : [];

  return (
    <>

      <section className="panel">

        <h2>Decision explanation</h2>

        {!result && (
          <p className="section-description">
            Run the optimizer to generate an explanation
            based on your current business assumptions.
          </p>
        )}

        {result && !candidate && (
          <p className="warning-message">
            No candidate fits the current search bounds.
            Review procurement and inventory limits.
          </p>
        )}

        {candidate && (
          <>

            <h3 className={
              result?.recommendation
                ? "positive-text"
                : "warning-text"
            }>
              {result?.recommendation
                ? "Selected feasible strategy"
                : "Diagnostic candidate — not a recommendation"}
            </h3>

            <p className="section-description">
              Selling price: {money(candidate.selling_price)}.
              {" "}
              Reorder: {candidate.reorder_quantity} units.
              {" "}
              Expected weekly profit:
              {" "}
              {money(candidate.expected_profit)}.
            </p>

            {simulation && (

              <p className="section-description">

                Expected profit change relative to
                the current scenario:
                {" "}

                <strong>
                  {money(
                    candidate.expected_profit
                    - simulation.summary.expected_profit
                  )}
                </strong>.

              </p>

            )}

            <p className="section-description">

              Modeled loss probability:
              {" "}
              {percent(candidate.probability_of_loss_pct)}.

              {" "}

              Average profit in the worst 5%:
              {" "}
              {money(candidate.profit_cvar_05)}.

            </p>

            <div className="table-scroll">

              <table className="data-table">

                <thead>
                  <tr>
                    <th>Constraint</th>
                    <th>Actual</th>
                    <th>Limit</th>
                    <th>Status</th>
                    <th>Violation gap</th>
                  </tr>
                </thead>

                <tbody>

                  {checks.map(check => (

                    <tr key={check.name}>

                      <td>{check.name}</td>

                      <td>{
                        check.actual === null
                          ? "N/A"
                          : formatConstraintValue(
                            check.actual,
                            check.unit
                          )
                      }</td>

                      <td>
                        {check.direction === "maximum"
                          ? "Max "
                          : "Min "}
                        {formatConstraintValue(
                          check.limit,
                          check.unit
                        )}
                      </td>

                      <td className={
                        check.satisfied
                          ? "positive-text"
                          : "negative-text"
                      }>
                        {check.satisfied
                          ? "Satisfied"
                          : "Violated"}
                      </td>

                      <td>{
                        check.gap === null
                          ? "Undefined"
                          : formatConstraintValue(
                            check.gap,
                            check.unit
                          )
                      }</td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

            <ConstraintActualLimitChart checks={checks} />

          </>
        )}

      </section>

      <section className="panel">

        <h2>Fixed-cost counterfactual analysis</h2>

        <p className="muted section-description">
          Test 100%, 75%, 50%, 25% and 0% of current
          fixed expenses while preserving the other
          assumptions and constraints.
        </p>

        <div className="action-row">

          <button
            className="primary-button"
            disabled={
              busy
              || Boolean(scenarioError)
              || Boolean(constraintsError)
            }
            onClick={() => onRun("sensitivity")}
          >
            {busy
              ? "Calculating..."
              : "Run counterfactual analysis"}
          </button>

          {busy && (

            <button
              className="secondary-button"
              onClick={onCancel}
            >
              Cancel
            </button>

          )}

        </div>

        {(workerError || scenarioError || constraintsError) && (

          <div className="error-message" role="alert">
            {workerError || scenarioError || constraintsError}
          </div>

        )}

        {sensitivity && (

          <>

            <div className="table-scroll">

              <table className="data-table">

                <thead>
                  <tr>
                    <th>Fixed cost</th>
                    <th>Maximum profit</th>
                    <th>Maximum fill rate</th>
                    <th>Feasible strategies</th>
                  </tr>
                </thead>

                <tbody>

                  {sensitivity.map(item => (

                    <tr key={item.fixed_cost}>

                      <td>{money(item.fixed_cost)}</td>

                      <td>{
                        item.maximum_expected_profit === null
                          ? "N/A"
                          : money(item.maximum_expected_profit)
                      }</td>

                      <td>{
                        percent(item.maximum_fill_rate_pct)
                      }</td>

                      <td>
                        {item.feasible_count}
                        {" / "}
                        {item.candidate_count}
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

            <p className="section-description">

              {sensitivity.some(item =>
                item.feasible_count > 0
              )
                ? "At least one tested cost level permits a feasible strategy."
                : "None of the tested cost levels restores feasibility."}

              {" "}
              These are conditional simulations, not verified
              operational cost-saving opportunities.

            </p>

          </>

        )}

      </section>

      <section className="panel">

        <h2>Model limitations</h2>

        <ul className="limitations-list">

          {props.data.limitations.map(item => (

            <li key={item}>{item}</li>

          ))}

        </ul>

      </section>

    </>
  );
}


export default function DashboardPages(props: Props) {

  const pages = {
    "Forecast": ForecastPage,
    "Digital Twin": DigitalTwinPage,
    "Risk Analysis": RiskPage,
    "Optimizer": OptimizerPage,
    "Decision Insights": InsightsPage,
  };

  const Page = pages[props.page];

  return (

    <div className="page-content">

      <header className="page-heading">

        <div>

          <div className="eyebrow">
            RETAIL ANALYTICS
          </div>

          <h1>{props.page}</h1>

          <p>
            {props.product.product_id}
            {" — "}
            {props.product.product_name}
          </p>

        </div>

        <span className="status-label">
          {props.data.demo_mode} dataset
        </span>

      </header>

      <Page {...props} />

      <footer className="data-attribution">

        Historical recorded sales ·
        Conditional economic assumptions ·
        {props.data.currency} · {props.data.forecast_horizon_days}-day horizon

      </footer>

    </div>
  );
}
