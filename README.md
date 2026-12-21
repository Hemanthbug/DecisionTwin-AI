# DecisionTwin AI

**AWS Amplify Your Ideas hackathon submission** · [Live dashboard](https://decisiontwin-ai.amplify.app/) · [GitHub repository](https://github.com/Hemanthbug/DecisionTwin-AI) · [Demo video](https://youtu.be/E0mFYvJvXqY) · [Article](https://builder.aws.com/content/3NlO91zzC3Y7QgE8WwLQqJzcEdU/decisiontwin-ai-price-the-downside-before-you-place-the-order)

DecisionTwin AI helps a retailer choose a selling price and reorder quantity when
sales are uncertain. It combines historical sales forecasts, an interactive
business simulator, Monte Carlo risk analysis and constrained optimization.

**Would you place the order?** For the default product, the point forecast
implies a **$28.11 operating profit**. Across 10,000 simulated outcomes the
same plan has an **expected loss of $29.87** and a **50.86% chance of loss**.
The optimizer tests 308 alternatives and explains why none meets every
constraint. These are historical demonstration results with illustrative costs.

![DecisionTwin AI overview with historical sales, scenario metrics and the seven-day forecast](docs/screenshots/submission/overview.png)

## Try the demo

1. Open the [dashboard](https://decisiontwin-ai.amplify.app/) with product **84077**. Switch between daily and weekly sales, then inspect the separate seven-day forecast.
2. In **Digital Twin**, change the selling price from $0.29 to $0.32. In **Risk Analysis**, inspect the distribution and the probability of finishing below a profit target.
3. Reset product assumptions in **Digital Twin**. In **Optimizer**, compare reorder quantities at different prices. Selecting a point previews its assumptions. Only **Apply scenario** changes the active inputs.
4. Run optimization with the defaults. In **Decision Insights**, inspect the binding constraints and run the fixed-cost counterfactual.

[Setup](#getting-started) · [Model evaluation](#selected-model-performance) · [Benchmarks](#demonstration-results) · [Tests](#automated-testing) · [AWS deployment](#aws-amplify-deployment)

## Project Status

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Python](https://img.shields.io/badge/Python-3.12-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-Frontend-blue)
![Database](https://img.shields.io/badge/database-DuckDB-yellow)
![Deployment](https://img.shields.io/badge/AWS%20Amplify-Production-green)

The historical demo is live on AWS Amplify. The submission build passed
41 frontend unit tests and 12 Chromium end-to-end tests.

## The Problem

Retail businesses frequently make pricing and inventory
decisions using point forecasts that do not explicitly
account for uncertainty.

A strategy that appears profitable under a single forecast
may result in significant losses, inventory shortages,
or excess procurement when actual sales differ from
expectations.

DecisionTwin AI addresses this problem by combining
forecasting, probabilistic simulation, and constrained
optimization within an interactive decision-support
workspace.

## Key Features

### Retail Analytics

- Historical product sales and revenue analysis
- Twenty selected retail products
- Interactive product selection
- Ninety days of product-level sales history

### Sales Forecasting

- Seven-day sales forecasting
- Six competing forecasting methods
- Leakage-aware temporal feature engineering
- Chronological training, validation, and test splits
- Empirical prediction intervals
- Product-specific forecast evaluation

### Digital Twin Simulation

- Interactive selling price adjustments
- Configurable unit procurement costs
- Opening inventory and reorder quantities
- Fixed and inventory holding expenses
- Assumed price elasticity
- Revenue, profit, inventory, and cash flow calculations

### Monte Carlo Risk Analysis

- 10,000 bootstrap draws per product
- Historical forecast residual sampling
- Expected profit and profit distributions
- Probability of operating loss
- Stockout probability
- Expected inventory fill rate
- Conditional Value at Risk (CVaR)

### Mathematical Optimization

- Constrained discrete grid search
- Risk-adjusted objective function
- Procurement budget constraints
- Inventory capacity constraints
- Profitability and service-level requirements
- Explicit detection of infeasible strategies

### Explainable Decision Intelligence

- Numerical constraint violation analysis
- Diagnostic candidates distinguished from recommendations
- Fixed-cost counterfactual experiments
- Transparent business assumption reporting

## System Architecture

```mermaid
flowchart TD
    A[UCI Online Retail II Dataset]
    B[Data Validation and ETL]
    C[DuckDB Analytical Warehouse]
    D[Temporal Feature Engineering]
    E[Forecasting Experiments]
    F[Residual Calibration]
    G[Python Simulation and Optimization]
    H[Browser-Compatible JSON Export]
    I[React and TypeScript dashboard]
    J[Web Workers for weighted simulation and grid search]
    K[Constraint checks and decision insights]
    L[Vite production build]
    M[AWS Amplify Gen 3 static hosting]

    A --> B --> C --> D --> E --> F
    F --> G --> H --> L --> M
    M --> I
    I -->|Scenario and constraints| J
    J -->|Weighted results| K
    K --> I
```

**Offline pipeline.** Python prepares transactions, evaluates models, calibrates
uncertainty and generates numerical benchmarks. The [exporter](src/export/export_demo_data.py)
writes product history, forecasts, assumptions and weighted residuals to
[the demonstration dataset](frontend/public/data/decisiontwin-demo.json).

**Browser runtime.** Amplify serves the Vite build. React loads the validated
export and shares the active product and scenario across views. TypeScript
calculates point outcomes. [Web Workers](frontend/src/workers) run simulations,
optimization and sensitivity analysis. The browser discards stale responses
when inputs change. The demo needs no production Python server or live DuckDB connection.

## Technology Stack

| Layer | Technologies |
|---|---|
| Programming | Python, TypeScript, SQL |
| Data Processing | Pandas, NumPy, PyArrow |
| Analytical Database | DuckDB |
| Machine Learning | Scikit-learn |
| Statistical Modeling | Empirical residual bootstrapping |
| Optimization | Constrained discrete grid search |
| Frontend | React, TypeScript, Vite |
| Visualization | Recharts, SVG, Matplotlib |
| Background Computing | Web Workers |
| Testing | Pytest, Vitest, Playwright |
| Cloud Hosting | AWS Amplify Gen 3, Basic plan |
| Version Control | Git, GitHub |

## Dataset

The project uses the Online Retail II dataset from the
UCI Machine Learning Repository.

- Original transaction records: 1,067,371
- Reconciled transaction records: 1,044,848
- Selected retail products: 20
- Modeling features: 30
- Historical calibration residuals: 1,694
- Exported product-day observations: 1,800
- Currency: USD

The original dataset covers retail transactions from
December 2009 through December 2011.

The application demonstrates a historical forecast for
December 1–7, 2011, using observations through
November 30, 2011.

The raw dataset is not distributed in this repository.

## Data Engineering

The data pipeline performs:

1. Excel worksheet ingestion.
2. Cross-sheet overlap reconciliation.
3. Transaction classification.
4. Missing-value and duplicate-candidate identification.
5. Merchandise filtering.
6. DuckDB warehouse construction.
7. Daily product-level aggregation.
8. Temporal feature engineering.

Potentially ambiguous duplicate records and anomalous
transactions are flagged for review rather than
automatically treated as confirmed errors.

The analytical warehouse contains product, customer,
country, and calendar dimensions with transaction-level
facts and analytical views.

Customer and invoice identifiers are not included in
the exported public demonstration dataset.

### SQL pipeline

[Warehouse construction](src/warehouse/build_warehouse.py) loads the reconciled
Parquet file into `fact_transactions`, then executes [schema.sql](database/schema.sql).
The schema separates sales, cancellations and records requiring review.
`vw_daily_product_sales` groups transactions by product and calendar date.
It tracks gross units, cancellations, net units and sales value separately.
Daily selling price is gross sales value divided by gross units, with a null
price when no units sold. The forecast target uses **gross units sold**.

The [daily panel](docs/features/daily_dataset_summary.json) contains 14,288
product-days, including 4,399 days with zero recorded sales. The
[feature pipeline](src/features/build_features.py) uses lagged sales, rolling
statistics, price history, cancellation history and calendar features.
After warm-up and split-boundary exclusions, the
[feature report](docs/features/feature_summary.json) records 11,788 training,
1,100 validation and 480 test rows.

## Forecasting Methodology

The following forecasting methods were evaluated:

- Historical product mean
- Previous-week baseline
- 28-day moving average
- Ridge regression
- Random Forest regression
- Histogram Gradient Boosting regression

Model selection was based on chronological validation
performance rather than held-out test performance.

The 28-day moving average achieved the lowest weekly
validation MAE among the evaluated candidates and was
selected for the demonstration.

The target sums sales over seven consecutive days. The selected forecast
multiplies the preceding 28-day daily mean by seven. The dashboard displays
one weekly total. It does not allocate predicted sales to individual days.

Training targets end by August 31, 2011. Validation covers September and
October, followed by the November holdout. A target window must fit wholly
inside its split. [Calibration](src/models/calibrate_forecast.py) uses weekly
training residuals (actual minus predicted sales). Adding each product’s
5th and 95th residual percentiles to its forecast and flooring both bounds
at zero gives the nominal 90% empirical interval.

### Selected Model Performance

The table uses **non-overlapping weekly forecasts** across 20 products.
See the [validation comparison](docs/models/model_comparison.csv) for 160
validation forecasts and the [held-out report](docs/models/final_test_summary.json)
for 80 test forecasts. The report separately lists all 480 overlapping test origins.

| Evaluation Metric | Result |
|---|---:|
| Weekly validation MAE | 280.52 units |
| Weekly validation WAPE | 55.94% |
| Held-out weekly MAE | 364.49 units |
| Held-out weekly RMSE | 546.03 units |
| Held-out weekly WAPE | 57.11% |
| Nominal prediction interval coverage | 90% |
| Observed weekly test interval coverage | 86.25% |

Weekly mean absolute error (MAE) rose from 280.52 to 364.49 units.
Weighted absolute percentage error (WAPE) divides total absolute error by
total actual sales. The interval covered 69 of 80 weekly test outcomes,
below its nominal 90% coverage. Each product contributed only four weekly
test forecasts.

The simpler model outperforming the more complex models
is an important empirical finding of this project.

## Business Simulation

Price-adjusted potential sales are estimated using an
assumed constant-elasticity relationship:

    Adjusted Sales = Forecast Sales *
                     (Selling Price / Reference Price)^Elasticity

Inventory-constrained sales are calculated as:

    Units Sold = min(Potential Sales, Available Inventory)

Operating profit is calculated as:

    Operating Profit = Revenue
                       - Cost of Goods Sold
                       - Fixed Expenses
                       - Inventory Holding Cost

Operating cash flow is calculated separately to account
for procurement cash outflows.

The business costs, opening inventory, procurement
quantities, and price elasticity used by the simulator
are illustrative assumptions rather than directly
observed historical business conditions.

## Uncertainty Modeling

The simulation engine samples historical signed forecast
residuals to represent sales uncertainty.

Each product has a reproducible bootstrap distribution
containing 10,000 sampled residuals.

A weighted representation compresses repeated residual
values while preserving their frequencies.

This allows the browser to evaluate equivalent weighted
business outcomes rather than expanding all bootstrap
draws for each strategy.

The [business engine](frontend/src/engine/business.ts) adds each residual
to the forecast, floors the result at zero, applies the price multiplier,
rounds demand to whole units and caps sales at available stock. The
[simulation engine](frontend/src/engine/monteCarlo.ts) uses the same weighted
draws across strategies. For a profit threshold, the empirical cumulative
probability is the weight of outcomes at or below that threshold divided by
total weight. Changing histogram bins leaves this probability unchanged.

## Risk-Aware Optimization

The [optimizer](frontend/src/engine/optimizer.ts) evaluates discrete price and
order combinations. It checks price bounds, procurement budget, available
inventory, maximum loss probability, minimum expected fill rate and minimum
expected profit. Among feasible candidates it maximizes the following score.

    Objective = (1 - Risk Aversion) * Expected Profit
                + Risk Aversion * CVaR

CVaR represents average profit in the worst five percent
of modeled outcomes.

A strategy is considered feasible only when it satisfies
all configured business constraints.

When no feasible strategy exists, the application
displays diagnostic alternatives instead of presenting
an infeasible strategy as a recommendation.

## Demonstration Results

The [saved optimization benchmark](docs/optimization/optimization_summary.json) uses product 84077,

WORLD WAR 2 GLIDERS ASSTD DESIGNS

### Baseline Business Scenario

| Parameter | Value |
|---|---:|
| Seven-day forecast | 1,067.75 units |
| Reference selling price | USD 0.29 |
| Opening inventory | 748 units |
| Reorder quantity | 321 units |
| Deterministic operating profit | USD 28.11 |
| Expected operating profit | USD -29.87 |
| Probability of loss | 50.86% |
| Stockout probability | 39.22% |
| Expected fill rate | 65.88% |

The deterministic scenario appears profitable, while
uncertainty-adjusted expected operating profit is
negative.

### Optimization Benchmark

| Metric | Result |
|---|---:|
| Candidate strategies | 308 |
| Bootstrap draws per candidate | 10,000 |
| Equivalent simulated outcomes | 3,080,000 |
| Feasible strategies | 0 |
| Best risk-adjusted diagnostic price | USD 0.34 |
| Diagnostic reorder quantity | 300 units |
| Diagnostic expected operating profit | USD -5.13 |

The diagnostic strategy improves expected operating
profit by approximately USD 24.75 relative to the
baseline, but remains infeasible.

### Counterfactual Analysis

| Weekly Fixed Expenses | Maximum Expected Profit | Maximum Fill Rate | Feasible Strategies |
|---:|---:|---:|---:|
| USD 100 | USD -3.66 | 78.79% | 0 |
| USD 75 | USD 21.34 | 78.79% | 0 |
| USD 50 | USD 46.34 | 78.79% | 0 |
| USD 25 | USD 71.34 | 78.79% | 0 |
| USD 0 | USD 96.34 | 78.79% | 0 |

Reducing fixed expenses alone does not restore
feasibility under the default decision grid and
constraints.

The highest evaluated fill rate remains below the
required 80% service level.

Maximum expected profit and maximum fill rate may
originate from different candidate strategies.

## Research Visualizations

### Expected Profit Comparison

![Expected Profit](docs/simulation/figures/expected_profit.png)

### Simulated Profit Distributions

![Profit Distributions](docs/simulation/figures/profit_distributions.png)

### Risk-Return Trade-off

![Risk Return](docs/simulation/figures/risk_return_tradeoff.png)

## Dashboard screenshots

These are Playwright captures from the local production build. The scenarios
vary across screenshots. The [browser tests](frontend/e2e/dashboard.e2e.ts)
record the interactions that produced them.

![Optimizer showing multiple reorder quantities, feasibility markers and an unapplied scenario preview](docs/screenshots/submission/multi-series.png)

![Weighted profit histogram and empirical cumulative probability after the price adjustment](docs/screenshots/submission/risk-analysis.png)

[Digital Twin](docs/screenshots/submission/digital-twin.png) ·
[Decision Insights](docs/screenshots/submission/decision-insights.png) ·
[Mobile overview](docs/screenshots/submission/mobile-overview.png)

## Application Workspace

The application provides six integrated sections:

1. Overview
2. Forecast
3. Digital Twin
4. Risk Analysis
5. Optimizer
6. Decision Insights

Business assumptions are shared across pages.
Changing assumptions invalidates previous optimization
results, preventing outdated recommendations.

## Repository Structure

    DecisionTwin-AI/
    ├── data/
    ├── database/
    │   └── schema.sql
    ├── docs/
    │   ├── data-quality/
    │   ├── explainability/
    │   ├── export/
    │   ├── features/
    │   ├── models/
    │   ├── optimization/
    │   └── simulation/
    ├── frontend/
    │   ├── public/data/
    │   ├── src/
    │   │   ├── components/
    │   │   ├── engine/
    │   │   ├── hooks/
    │   │   ├── pages/
    │   │   ├── services/
    │   │   ├── styles/
    │   │   ├── tests/
    │   │   ├── types/
    │   │   └── workers/
    │   ├── e2e/
    │   └── amplify.jsonc
    ├── scripts/
    ├── src/
    │   ├── analytics/
    │   ├── explainability/
    │   ├── export/
    │   ├── features/
    │   ├── ingestion/
    │   ├── models/
    │   ├── optimization/
    │   ├── simulation/
    │   ├── transformation/
    │   ├── validation/
    │   └── warehouse/
    ├── tests/
    ├── requirements.txt
    └── README.md

## Getting Started

### Frontend Demonstration

The exported demonstration dataset is included in
the repository.

The frontend can run independently without downloading
the original dataset or installing Python.

Tested environment:

- Node.js 24.24.0
- npm 11.21.3

For a fresh checkout, run the following commands. If you already have the
repository, start at its root and skip the first two lines.

```bash
git clone https://github.com/Hemanthbug/DecisionTwin-AI.git
cd DecisionTwin-AI
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5178 in your browser.

### Production Build

Run from `frontend/`. The preview server listens on http://127.0.0.1:4178.

```bash
npm run build
npm run preview
```

The production output is generated in frontend/dist/
and can be served as a static website.

### Reproducing the Python Pipeline

Python 3.12 was used during development.

From the repository root:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Download the source dataset:

```bash
mkdir -p data/raw

curl -L \
  "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip" \
  -o data/raw/online_retail_ii.zip

unzip -n data/raw/online_retail_ii.zip -d data/raw
```

Verify that the extracted workbook is located at:

    data/raw/online_retail_II.xlsx

For a fresh research environment, execute:

```bash
python -m src.ingestion.inspect_dataset
python -m src.validation.data_quality_audit
python -m src.transformation.clean_retail_data
python -m src.warehouse.build_warehouse
python -m src.analytics.business_analytics
```

Build the daily inputs in the same Python environment. The checked-in
`build_daily_dataset.py` and `build_features.py` both **read** the daily
panel. This reconstruction uses the published list of 20 products, starts
each series on its first recorded sale and fills calendar gaps through
November 30. It creates the columns needed by the downstream scripts.

```bash
python - <<'PYTHON'
import json
from pathlib import Path
import duckdb

ids = json.loads(Path("docs/features/daily_dataset_summary.json").read_text())["product_ids"]
out = Path("data/processed/daily_product_panel.parquet")
out.parent.mkdir(parents=True, exist_ok=True)
if out.exists():
    raise FileExistsError(out)
with duckdb.connect("database/decisiontwin.duckdb", read_only=True) as db:
    panel = db.execute("""
        WITH starts AS (
            SELECT product_id, min(sales_date) AS first_day
            FROM vw_daily_product_sales
            WHERE product_id IN (SELECT unnest(?)) AND gross_units_sold > 0
            GROUP BY product_id
        ), calendar AS (
            SELECT product_id, day::DATE AS sales_date
            FROM starts, generate_series(first_day, DATE '2011-11-30', INTERVAL 1 DAY) AS t(day)
        )
        SELECT sales_date, product_id,
               coalesce(gross_units_sold, 0)::BIGINT AS gross_units_sold,
               coalesce(cancelled_units, 0)::BIGINT AS cancelled_units,
               coalesce(gross_sales_value, 0) AS gross_sales_value,
               weighted_average_selling_price
        FROM calendar LEFT JOIN vw_daily_product_sales USING (product_id, sales_date)
        ORDER BY product_id, sales_date
    """, [ids]).df()
assert len(panel) == 14288 and panel.product_id.nunique() == 20
panel.to_parquet(out, index=False)
PYTHON
```

Continue from the repository root. The final export regenerates the
frontend demo JSON. Rebuild the frontend to serve the regenerated data.

```bash
python -m src.features.build_features
python -m src.models.train_baselines
python -m src.models.train_models
python -m src.models.calibrate_forecast
python -m src.simulation.business_engine
python -m src.simulation.monte_carlo
python -m src.simulation.visualize_simulations
python -m src.optimization.decision_optimizer
python -m src.explainability.explanation_engine
python -m src.export.export_demo_data
```

The warehouse construction process intentionally avoids
overwriting an existing database.

Use a fresh project environment when reproducing the
complete pipeline.

## Automated Testing

| Testing Layer | Passing Tests |
|---|---:|
| Frontend unit tests (Vitest) | 41 |
| End-to-end tests (Playwright, Chromium) | 12 |

The earlier Python test report recorded 59 passing tests. That count is
separate from the frontend submission checks.

### Python

After generating the research artifacts:

```bash
python -m pytest tests/unit/ -v
```

### TypeScript

```bash
cd frontend
npm run typecheck
npm run test
npm run build
```

### Browser Testing

From `frontend/`, stop any manual preview server on port 4178. Playwright starts its own server using the production build.

```bash
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium
npm run test:e2e
```

The browser tests verify navigation, scenario calculations,
optimization, explanations, product switching, stale-result
protection, and mobile responsiveness.

The test count represents passing tests, not code coverage.

## Numerical Reproducibility

Python and TypeScript implementations are tested against
a shared numerical benchmark.

Verification includes:

- Sales forecasts across all twenty products
- Expected profit
- Probability of loss
- Expected fill rate
- Downside risk
- Optimization candidate counts
- Risk-adjusted objective values
- Counterfactual experiment results

## AWS Amplify Deployment

| Submission detail | Verified value or configuration |
|---|---|
| Production application | [decisiontwin-ai.amplify.app](https://decisiontwin-ai.amplify.app/) |
| Amplify app and environment | `decisiontwin-ai` / `production` |
| Region and plan | `us-east-2` · Basic |
| Active deployment | [`a8ud2w1fd3`](https://a8ud2w1fd3--decisiontwin-ai.amplify.app/) · `SUCCEEDED` |
| Production check | HTTP 200 at the root URL on December 20, 2026 |
| Preview environment | [preview-qakl--decisiontwin-ai.amplify.app](https://preview-qakl--decisiontwin-ai.amplify.app/) · latest `7t7s5lgrih` |
| Repository connection | GitHub `Hemanthbug/DecisionTwin-AI`, root directory `frontend` |
| Frontend configuration | [amplify.jsonc](frontend/amplify.jsonc) · Vite output `frontend/dist/` |

The release uses a static frontend. Vite bundles the React application,
worker scripts and public data. During preflight, all nine local build files
matched the successful preview byte for byte. Production uses an instant
rollout. Every change goes to the preview environment first and reaches
production only after the owner approves it.

Full skill installation, usage timeline and deployment history:
[docs/hackathon/amplify-skill-usage.md](docs/hackathon/amplify-skill-usage.md).
Hackathon materials: [article](docs/hackathon/article.md) ·
[demo video script](docs/hackathon/demo-video-script.md) ·
[submission checklist](docs/hackathon/submission-checklist.md).

### AWS Agent Toolkit evidence

- **Installation.** The local installation inventory lists `aws-amplify` for
  Universal agents (including Codex) and Claude Code. The installed Codex
  skill at `~/.agents/skills/aws-amplify/SKILL.md` reports v3. Its SHA-256
  matches the December 15 preflight record,
  `14ff3d0279a0b3cd783ef6f13881cd97fbfe05a9ff7fe2bf0679a6974cfff551`.
- **Usage.** The agent read the installed skill, identified Gen 3 from the
  frontend configuration and consulted the app, environment, deployment
  and prebuilt deployment references. AWS CLI 2.43.7 was used to check
  access, app settings, the preview and production status. The local
  installation and preflight records are excluded from Git. The checks
  below omit account identifiers, credentials and local profile names.
- **Production verification.** The deployment lookup and environment lookup
  both returned the active deployment with status `SUCCEEDED` (`a8ud2w1fd3` on December 20, 2026). The public HTTP check
  verified the stable URL independently. The installation record alone
  does not establish who initiated the production upload.

With authorized AWS credentials, run these read-only checks from the repository root.

```bash
cd frontend
aws --version
aws amplifygen3 app list --region us-east-2
aws sts get-caller-identity --region us-east-2 --query Account --output text > /dev/null
aws amplifygen3 app get --app decisiontwin-ai --region us-east-2
aws amplifygen3 env get --app decisiontwin-ai --env production --region us-east-2
aws amplifygen3 deployment list --app decisiontwin-ai -e production --region us-east-2
curl -sS -o /dev/null -w '%{http_code}\n' https://decisiontwin-ai.amplify.app/
```

### Hosting cost assumptions

The December 15 console preflight recorded a **$0 monthly Basic subscription**,
overages disabled, 100 GB of transfer and 1,000,000 requests. The demo assumes
traffic stays within those recorded allowances and requires no separate
hosted database or inference endpoint. This is a planning assumption, not
a billing statement. Check the account console and [AWS pricing and spend
limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)
before increasing traffic or enabling paid services.

## Security and Privacy

The public demonstration bundle contains aggregated
product-level information rather than customer or
invoice identifiers.

The project excludes:

- Raw transaction datasets
- Local analytical databases
- Environment credentials
- Installed development dependencies
- Temporary testing artifacts

A preliminary pattern-based release audit and npm
dependency audit were performed during development.

These checks do not constitute a comprehensive security
assessment.

## Limitations

- Historical recorded sales are a proxy for demand.
- The dataset does not establish actual inventory levels
  or procurement expenses.
- Price elasticity is assumed rather than causally
  estimated.
- Historical residuals may not represent future
  uncertainty.
- The product-level test period is limited.
- Optimization is restricted to the evaluated grid.
- Counterfactual scenarios are conditional simulations,
  not verified operational interventions.
- The platform is a decision-support demonstration,
  not a guarantee of profitable business outcomes.

## Future improvements

- Evaluate rolling forecast windows across more seasons and products, and
  report coverage by product and sales volume.
- Incorporate inventory snapshots and stockout records to estimate missed sales.
- Estimate price response from controlled experiments and validate it on new data.
- Extend the decision grid to include supplier lead times and shared budgets
  across products. Compare the resulting policies against observed outcomes.

## Dataset Attribution

Chen, D. (2012). Online Retail II.
UCI Machine Learning Repository.

DOI: https://doi.org/10.24432/C5CG6D

Dataset license: Creative Commons Attribution 4.0
International (CC BY 4.0).

https://creativecommons.org/licenses/by/4.0/

The original dataset was transformed, reconciled,
filtered, aggregated, and used to construct forecasting
and simulation artifacts.

The dataset license applies to the source data. No separate software license is specified in the repository root.

## Project Vision

DecisionTwin AI demonstrates how data science can move
beyond prediction toward transparent, uncertainty-aware
business decision intelligence.

The objective is not simply to predict what might happen,
but to help users understand which decisions are feasible,
why a strategy may fail, and how alternative business
assumptions affect outcomes.

