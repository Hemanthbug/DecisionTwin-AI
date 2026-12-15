import numpy as np
import pandas as pd
import pytest

from src.features.build_features import (
    FEATURE_COLUMNS,
    TARGET,
    engineer_product_features,
    build_features,
    enforce_split_boundaries,
)


@pytest.fixture
def sample_data():

    return pd.DataFrame({

        "product_id": ["TEST001"] * 60,

        "sales_date": pd.date_range(
            "2011-07-15",
            periods=60,
            freq="D",
        ),

        "gross_units_sold": np.arange(1, 61),

        "cancelled_units": np.zeros(
            60,
            dtype=int,
        ),

        "weighted_average_selling_price": (
            [5.0] * 60
        ),

    })


def test_lag_features(sample_data):

    result = engineer_product_features(
        sample_data
    )

    assert result.iloc[28]["sales_lag_1"] == 28

    assert result.iloc[28]["sales_lag_7"] == 22

    assert result.iloc[28]["sales_lag_28"] == 1


def test_rolling_mean(sample_data):

    result = engineer_product_features(
        sample_data
    )

    expected = np.mean(
        np.arange(22, 29)
    )

    assert (
        result.iloc[28]["sales_rolling_mean_7"]
        == pytest.approx(expected)
    )


def test_forecasting_target(sample_data):

    result = engineer_product_features(
        sample_data
    )

    expected = sum(range(29, 36))

    assert result.iloc[28][TARGET] == expected


def test_no_future_sales_leakage(sample_data):

    original = engineer_product_features(
        sample_data
    )

    modified = sample_data.copy()

    modified.loc[
        28:, "gross_units_sold"
    ] = 99999

    modified.loc[
        28:, "cancelled_units"
    ] = 500

    modified.loc[
        28:, "weighted_average_selling_price"
    ] = 1000.0

    changed = engineer_product_features(
        modified
    )

    pd.testing.assert_series_equal(

        original.loc[28, FEATURE_COLUMNS],

        changed.loc[28, FEATURE_COLUMNS],

    )

    assert (
        original.loc[28, TARGET]
        != changed.loc[28, TARGET]
    )


def test_no_cross_product_leakage(sample_data):

    second_product = sample_data.copy()

    second_product["product_id"] = "TEST002"

    second_product["gross_units_sold"] = 1000

    combined = pd.concat(
        [sample_data, second_product],
        ignore_index=True,
    )

    result = build_features(combined)

    product_two = result.loc[
        result["product_id"] == "TEST002"
    ].reset_index(drop=True)

    assert pd.isna(
        product_two.iloc[0]["sales_lag_1"]
    )

    assert (
        product_two.iloc[28]["sales_lag_1"]
        == 1000
    )


def test_historical_price(sample_data):

    sample_data.loc[
        27:29, "weighted_average_selling_price"
    ] = np.nan

    sample_data.loc[
        30, "weighted_average_selling_price"
    ] = 10.0

    result = engineer_product_features(
        sample_data
    )

    # Day 30 must not use its actual price.
    assert (
        result.iloc[30]["last_observed_price"]
        == 5.0
    )

    assert (
        result.iloc[30]["days_since_last_price"]
        == 4
    )

    assert (
        result.iloc[31]["last_observed_price"]
        == 10.0
    )


def test_split_boundaries(sample_data):

    engineered = engineer_product_features(
        sample_data
    )

    result = enforce_split_boundaries(
        engineered
    )

    training = result.loc[
        result["split"] == "train"
    ]

    assert (
        training["target_end_date"]
        <= pd.Timestamp("2011-08-31")
    ).all()

    # August 26 is the last valid training origin.
    assert (
        training["sales_date"].max()
        == pd.Timestamp("2011-08-25")
    )


def test_incomplete_targets(sample_data):

    result = engineer_product_features(
        sample_data
    )

    assert (
        result[TARGET].tail(6).isna().all()
    )


def test_calendar_gap_detection(sample_data):

    incomplete = sample_data.drop(
        index=10
    )

    with pytest.raises(
        ValueError,
        match="calendar gaps",
    ):

        engineer_product_features(
            incomplete
        )
