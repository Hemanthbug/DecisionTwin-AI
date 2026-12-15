# DecisionTwin AI - System Architecture

## Architectural Pattern

Offline analytical pipeline combined with a static
browser-based decision intelligence application.

## Data Layer

- Original UCI Online Retail II transaction dataset.
- Reconciled Parquet transaction data.
- DuckDB analytical warehouse.
- Daily product-level modeling datasets.
- Versioned public JSON export.

## Forecasting Layer

Historical sales and price observations are transformed
into leakage-aware temporal features.

Candidate forecasting methods are compared using
chronological validation.

The selected moving-average forecast is accompanied by
empirical uncertainty derived from historical forecast
residuals.

## Business Simulation Layer

The business engine accepts selling price, procurement
cost, inventory, reorder quantity, fixed expenses,
holding expenses, and assumed elasticity.

It produces inventory-constrained sales, operating
profit, cash flow, and inventory outcomes.

## Probabilistic Layer

Monte Carlo bootstrap samples are represented as
weighted residual frequencies.

Weighted statistics reproduce the expanded sample
distribution while reducing computational work.

## Optimization Layer

A constrained discrete search evaluates candidate
prices and reorder quantities.

The objective balances expected profit and average
profit in the worst five percent of outcomes.

Feasibility is evaluated before recommendation.

## Presentation Layer

React and TypeScript provide an interactive workspace
with six application sections.

Shared workspace state maintains business assumptions
across pages.

Web Workers execute optimization and counterfactual
calculations without blocking the main interface.

Results are invalidated whenever relevant assumptions
or constraints change.

## Deployment Layer

The Vite production output is intended for deployment
to AWS Amplify Hosting.

The Python research environment and analytical database
remain outside the public hosting environment.

## Verification

- Python: 59 passing tests.
- TypeScript: 24 passing tests.
- Playwright: 7 passing tests.
- Cross-language numerical benchmark verification.
- Production JSON checksum verification.

## Architectural Trade-offs

Browser-side computing reduces hosted backend
requirements but places computation on the user's
device.

The application uses bounded optimization searches
to limit browser workload.

A static historical data bundle provides reproducibility
but does not provide live business data synchronization.

The current architecture does not include authentication,
multi-tenant storage, or persistent business accounts.

