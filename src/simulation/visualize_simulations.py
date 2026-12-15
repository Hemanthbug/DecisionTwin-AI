from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd


ROOT = Path(__file__).resolve().parents[2]

RESULT_PATH = (
    ROOT / "experiments/monte_carlo_results.parquet"
)

SUMMARY_PATH = (
    ROOT / "docs/simulation/monte_carlo_comparison.csv"
)

OUTPUT_DIR = ROOT / "docs/simulation/figures"


def main():

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    results = pd.read_parquet(RESULT_PATH)

    summary = pd.read_csv(SUMMARY_PATH)

    # 1. Profit distributions

    fig, ax = plt.subplots(
        figsize=(12, 7)
    )

    for name, group in results.groupby("scenario"):

        ax.hist(

            group["operating_profit"],

            bins=60,

            alpha=0.35,

            density=True,

            label=name,

        )

    ax.axvline(
        0,
        linestyle="--",
        label="Break-even",
    )

    ax.set_title(
        "DecisionTwin AI - Simulated Profit Distributions"
    )

    ax.set_xlabel("Weekly operating profit (GBP)")

    ax.set_ylabel("Probability density")

    ax.legend(fontsize=8)

    fig.tight_layout()

    fig.savefig(
        OUTPUT_DIR / "profit_distributions.png",
        dpi=200,
    )

    plt.close(fig)

    # 2. Expected profitability

    ordered = summary.sort_values(
        "expected_profit"
    )

    fig, ax = plt.subplots(
        figsize=(11, 6)
    )

    ax.barh(

        ordered["scenario"],

        ordered["expected_profit"],

    )

    ax.axvline(
        0, linestyle="--"
    )

    ax.set_title(
        "Expected Weekly Operating Profit"
    )

    ax.set_xlabel("Expected profit (GBP)")

    fig.tight_layout()

    fig.savefig(
        OUTPUT_DIR / "expected_profit.png",
        dpi=200,
    )

    plt.close(fig)

    # 3. Risk-return comparison

    fig, ax = plt.subplots(
        figsize=(12, 7)
    )

    ax.scatter(

        summary["probability_of_loss_pct"],

        summary["expected_profit"],

        s=100,

    )

    for _, row in summary.iterrows():

        ax.annotate(

            row["scenario"],

            (
                row["probability_of_loss_pct"],
                row["expected_profit"],
            ),

            xytext=(5, 8),

            textcoords="offset points",

            fontsize=8,

        )

    ax.set_title(
        "DecisionTwin AI - Risk versus Expected Profit"
    )

    ax.set_xlabel("Probability of loss (%)")

    ax.set_ylabel("Expected operating profit (GBP)")

    ax.margins(0.15)

    ax.grid(alpha=0.2)

    fig.tight_layout()

    fig.savefig(
        OUTPUT_DIR / "risk_return_tradeoff.png",
        dpi=200,
    )

    plt.close(fig)

    print("Visualizations saved to:")

    print(OUTPUT_DIR)


if __name__ == "__main__":
    main()
