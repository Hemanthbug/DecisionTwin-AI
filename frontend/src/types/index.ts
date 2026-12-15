export interface ForecastContext {
  product_id: string;
  as_of_date: string;
  forecast_start: string;
  forecast_end: string;
  baseline_weekly_sales: number;
  reference_price: number;
}

export interface HistoricalObservation {
  date: string;
  units_sold: number;
  cancelled_units: number;
  gross_sales_value: number;
  selling_price: number | null;
}

export interface PredictionInterval {
  nominal_coverage_pct: number;
  lower: number;
  upper: number;
}

export interface BootstrapEntry {
  residual: number;
  count: number;
}

export interface UncertaintyProfile {
  calibration_records: number;
  calibration_end: string;
  residuals: number[];
  bootstrap: BootstrapEntry[];
}

export interface BusinessScenario {
  baseline_weekly_sales: number;
  reference_price: number;
  selling_price: number;
  unit_cost: number;

  opening_inventory: number;
  reorder_quantity: number;

  fixed_cost: number;
  holding_cost_per_unit: number;
  price_elasticity: number;
}

export interface OptimizationConstraints {
  min_price_pence: number;
  max_price_pence: number;
  price_step_pence: number;

  reorder_step: number;

  procurement_budget: number;
  inventory_capacity: number;

  max_loss_probability_pct: number;
  min_fill_rate_pct: number;
  min_expected_profit: number;

  risk_aversion: number;
}

export interface ForecastMetrics {
  mae: number;
  rmse: number;
  wape: number | null;
  bias: number;
  r2: number | null;
  records: number;
  interval_coverage_pct: number;
  mean_interval_width: number;
}

export interface RetailProduct {
  product_id: string;
  product_name: string;

  forecast: ForecastContext;
  prediction_interval: PredictionInterval;
  uncertainty: UncertaintyProfile;

  history: HistoricalObservation[];

  default_scenario: BusinessScenario;
  default_constraints: OptimizationConstraints;

  historical_test_metrics: ForecastMetrics;
}

export interface ValidationResult {
  model: string;
  evaluation: string;
  mae: number;
  rmse: number;
  wape: number | null;
  bias: number;
  r2: number | null;
  records: number;
}

export interface CandidateResult {
  selling_price: number;
  reorder_quantity: number;
  available_inventory: number;
  procurement_cost: number;

  expected_profit: number;
  profit_cvar_05: number;

  probability_of_loss_pct: number;
  stockout_probability_pct: number;
  expected_fill_rate_pct: number | null;
  expected_cash_flow: number;

  objective_score: number;
  feasible: boolean;
  constraint_violations: string;
}

export interface DemoData {
  schema_version: string;
  application: string;
  currency: string;
  demo_mode: string;
  as_of_date: string;
  default_product_id: string;

  forecast_horizon_days: number;
  simulation_count: number;
  random_seed: number;

  data_source: {
    name: string;
    author: string;
    doi: string;
    license: string;
    url: string;
    transformations: string;
  };

  model_evaluation: {
    selected_model: string;
    validation_results: ValidationResult[];

    held_out_test: {
      selected_model: string;
      calibration_records: number;
      calibrated_products: number;
      test_evaluated: boolean;
      nominal_interval_coverage_pct: number;
      all_test_origins: ForecastMetrics;
      non_overlapping_weekly: ForecastMetrics;
    };
  };

  products: RetailProduct[];

  benchmark: {
    product_id: string;
    constraints: OptimizationConstraints;
    baseline: CandidateResult;
    expected_status: string;
    expected_candidate_count: number;
    expected_feasible_count: number;
    best_diagnostic_candidate: CandidateResult;
    reference_order_quantities: number[];
  };

  limitations: string[];
}
