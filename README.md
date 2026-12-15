# DecisionTwin AI

### Uncertainty-Aware Retail Decision Intelligence Platform

DecisionTwin AI transforms historical retail transactions
into actionable, risk-aware business decision insights
through sales forecasting, digital twin simulation,
Monte Carlo uncertainty modeling, constrained mathematical
optimization, and explainable counterfactual analysis.

Rather than relying on a single sales prediction, the
platform evaluates how pricing, procurement, inventory,
and operating expenses interact under uncertain sales
conditions.

## Project Status

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Python](https://img.shields.io/badge/Python-3.12-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-Frontend-blue)
![Tests](https://img.shields.io/badge/tests-90%20passed-brightgreen)
![Database](https://img.shields.io/badge/database-DuckDB-yellow)
![Deployment](https://img.shields.io/badge/AWS%20Amplify-Planned-orange)

- Live application: Deployment pending
- Hackathon: AWS Amplify Your Ideas
- Application type: Historical retail decision-support demo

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
    I[React and TypeScript Dashboard]
    J[Weighted Monte Carlo Engine]
    K[Web Worker Optimization]
    L[Explainable Decision Insights]
    M[AWS Amplify Hosting - Planned]

    A --> B --> C --> D --> E --> F
    F --> G --> H --> I
    I --> J --> K --> L
    I --> M
```

The Python environment performs offline research,
data processing, model evaluation, and benchmark generation.

The production application executes forecasting-related
calculations, simulation, optimization, and explanations
locally within the browser.

A dedicated production Python API server is not required.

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
| Visualization | Recharts, Matplotlib |
| Background Computing | Web Workers |
| Testing | Pytest, Vitest, Playwright |
| Cloud Hosting | AWS Amplify (planned) |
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
- Currency: GBP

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

### Selected Model Performance

| Evaluation Metric | Result |
|---|---:|
| Weekly validation MAE | 280.52 units |
| Weekly validation WAPE | 55.94% |
| Held-out weekly MAE | 364.49 units |
| Held-out weekly RMSE | 546.03 units |
| Held-out weekly WAPE | 57.11% |
| Nominal prediction interval coverage | 90% |
| Observed weekly test interval coverage | 86.25% |

The results demonstrate substantial forecasting
uncertainty. They are not presented as evidence of
high-accuracy forecasting.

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

## Risk-Aware Optimization

The optimization engine maximizes:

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

The default demonstration uses product 84077:

WORLD WAR 2 GLIDERS ASSTD DESIGNS

### Baseline Business Scenario

| Parameter | Value |
|---|---:|
| Seven-day forecast | 1,067.75 units |
| Reference selling price | GBP 0.29 |
| Opening inventory | 748 units |
| Reorder quantity | 321 units |
| Deterministic operating profit | GBP 28.11 |
| Expected operating profit | GBP -29.87 |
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
| Best risk-adjusted diagnostic price | GBP 0.34 |
| Diagnostic reorder quantity | 300 units |
| Diagnostic expected operating profit | GBP -5.13 |

The diagnostic strategy improves expected operating
profit by approximately GBP 24.75 relative to the
baseline, but remains infeasible.

### Counterfactual Analysis

| Weekly Fixed Expenses | Maximum Expected Profit | Maximum Fill Rate | Feasible Strategies |
|---:|---:|---:|---:|
| GBP 100 | GBP -3.66 | 78.79% | 0 |
| GBP 75 | GBP 21.34 | 78.79% | 0 |
| GBP 50 | GBP 46.34 | 78.79% | 0 |
| GBP 25 | GBP 71.34 | 78.79% | 0 |
| GBP 0 | GBP 96.34 | 78.79% | 0 |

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

From the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5178 in your browser.

### Production Build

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
python -m src.features.build_daily_dataset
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
| Python unit tests | 59 |
| TypeScript unit tests | 24 |
| Playwright browser tests | 7 |
| Total | 90 |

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

Install the isolated Chromium testing browser:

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

The application is designed for deployment using AWS
Amplify Hosting and the AWS Agent Toolkit Amplify skill.

The deployment architecture avoids a dedicated production
Python server by executing the decision engine in the
browser.

The public deployment, hosting configuration, and
deployment evidence will be documented after verification.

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

## Project Vision

DecisionTwin AI demonstrates how data science can move
beyond prediction toward transparent, uncertainty-aware
business decision intelligence.

The objective is not simply to predict what might happen,
but to help users understand which decisions are feasible,
why a strategy may fail, and how alternative business
assumptions affect outcomes.

