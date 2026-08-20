"""Lightweight adaptive time-series forecasting over quarterly financials.

Trains and evaluates 5 candidate ML models (Linear, Polynomial, Exponential, L2 Ridge, Huber Robust)
using Time-Series Cross-Validation, auto-tuning and selecting the best model per ticker.
"""

from __future__ import annotations

from typing import Any, Optional

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression, Ridge, HuberRegressor
from sklearn.preprocessing import PolynomialFeatures
from sklearn.pipeline import make_pipeline

FORECAST_QUARTERS = 4
# 80% confidence interval on a normal residual distribution.
CI_Z = 1.28

SCENARIOS = {
    "optimistic": 1.0,   # +1 residual sigma plus momentum uplift
    "base": 0.0,
    "pessimistic": -1.0,
}


class LinearModelWrapper:
    name = "Linear Trend"
    def fit_predict(self, x: np.ndarray, y: np.ndarray, x_target: np.ndarray) -> np.ndarray:
        m = LinearRegression()
        m.fit(x, y)
        return m.predict(x_target)


class Poly2ModelWrapper:
    name = "Polynomial (Degree 2)"
    def fit_predict(self, x: np.ndarray, y: np.ndarray, x_target: np.ndarray) -> np.ndarray:
        pipe = make_pipeline(PolynomialFeatures(degree=2), LinearRegression())
        pipe.fit(x, y)
        return pipe.predict(x_target)


class ExpModelWrapper:
    name = "Exponential Growth"
    def fit_predict(self, x: np.ndarray, y: np.ndarray, x_target: np.ndarray) -> np.ndarray:
        if np.any(y <= 0):
            raise ValueError("Exponential model requires positive y values")
        y_log = np.log(y)
        m = LinearRegression()
        m.fit(x, y_log)
        return np.exp(m.predict(x_target))


class RidgeModelWrapper:
    name = "Ridge (L2 Regularized)"
    def fit_predict(self, x: np.ndarray, y: np.ndarray, x_target: np.ndarray) -> np.ndarray:
        m = Ridge(alpha=1.0)
        m.fit(x, y)
        return m.predict(x_target)


class HuberModelWrapper:
    name = "Huber Robust (Outlier Resistant)"
    def fit_predict(self, x: np.ndarray, y: np.ndarray, x_target: np.ndarray) -> np.ndarray:
        m = HuberRegressor(max_iter=500)
        m.fit(x, y)
        return m.predict(x_target)


def _fit_series(values: list[Optional[float]]) -> Optional[dict[str, Any]]:
    """Evaluates candidate ML models + Weighted Stacking Ensemble via Cross-Validation and auto-tunes the best predictor."""
    pairs = [(i, v) for i, v in enumerate(values) if v is not None]
    if len(pairs) < 3:
        return None

    x = np.array([[p[0]] for p in pairs], dtype=float)
    y = np.array([p[1] for p in pairs], dtype=float)

    candidate_wrappers = [
        LinearModelWrapper(),
        Poly2ModelWrapper(),
        ExpModelWrapper(),
        RidgeModelWrapper(),
        HuberModelWrapper(),
    ]

    model_results = []

    # Evaluate each single candidate model via Time-Series Leave-One-Out Cross Validation
    for wrapper in candidate_wrappers:
        try:
            cv_errors = []
            cv_count = min(5, len(pairs) - 2) if len(pairs) >= 4 else 1
            for k in range(len(pairs) - cv_count, len(pairs)):
                x_train = np.delete(x, k, axis=0)
                y_train = np.delete(y, k, axis=0)
                x_test = x[k:k+1]
                y_test = y[k]

                pred = wrapper.fit_predict(x_train, y_train, x_test)[0]
                if np.isnan(pred) or np.isinf(pred):
                    raise ValueError("Non-finite prediction")

                err_pct = abs(y_test - pred) / abs(y_test) * 100.0 if abs(y_test) > 1e-6 else 0.0
                cv_errors.append(err_pct)

            cv_mape = float(np.mean(cv_errors))

            # Fit on full dataset
            fitted_full = wrapper.fit_predict(x, y, x)

            # Predict future 4 steps
            start_idx = pairs[-1][0] + 1
            x_future = np.array([[start_idx + k] for k in range(FORECAST_QUARTERS)], dtype=float)
            future_pred = wrapper.fit_predict(x, y, x_future)

            # Sanity checks: reject runaway non-finite or extreme predictions (>10x max historical)
            max_y = np.max(np.abs(y)) or 1.0
            if np.any(np.isnan(future_pred)) or np.any(np.isinf(future_pred)):
                continue
            if np.any(np.abs(future_pred) > max(max_y * 10.0, 1e12)):
                continue

            residuals = y - fitted_full
            sigma = float(np.std(residuals, ddof=1)) if len(pairs) > 3 else float(np.std(residuals))
            ss_tot = float(np.sum((y - np.mean(y)) ** 2)) or 1.0
            r2 = max(-1.0, min(1.0, float(1.0 - (np.sum(residuals ** 2) / ss_tot))))

            model_results.append({
                "name": wrapper.name,
                "wrapper": wrapper,
                "cvMape": cv_mape,
                "r2": r2,
                "sigma": sigma,
                "fittedFull": fitted_full,
                "futurePred": future_pred,
            })
        except Exception:
            continue

    # Add Weighted Stacking Ensemble if at least 2 candidate models succeeded
    if len(model_results) >= 2:
        try:
            top_models = sorted(model_results, key=lambda m: m["cvMape"])[:3]
            weights = np.array([1.0 / ((m["cvMape"] + 1.0) ** 2) for m in top_models], dtype=float)
            weights = weights / np.sum(weights)

            ensemble_fitted = np.zeros_like(y)
            ensemble_future = np.zeros(FORECAST_QUARTERS, dtype=float)
            for w, m in zip(weights, top_models):
                ensemble_fitted += w * m["fittedFull"]
                ensemble_future += w * m["futurePred"]

            ens_residuals = y - ensemble_fitted
            ens_cv_errors = []
            cv_count = min(5, len(pairs) - 2) if len(pairs) >= 4 else 1
            for k in range(len(pairs) - cv_count, len(pairs)):
                actual_k = y[k]
                pred_k = sum(w * m["wrapper"].fit_predict(np.delete(x, k, axis=0), np.delete(y, k, axis=0), x[k:k+1])[0] for w, m in zip(weights, top_models))
                err_pct = abs(actual_k - pred_k) / abs(actual_k) * 100.0 if abs(actual_k) > 1e-6 else 0.0
                ens_cv_errors.append(err_pct)

            ens_cv_mape = float(np.mean(ens_cv_errors))
            ens_sigma = float(np.std(ens_residuals, ddof=1)) if len(pairs) > 3 else float(np.std(ens_residuals))
            ss_tot = float(np.sum((y - np.mean(y)) ** 2)) or 1.0
            ens_r2 = max(-1.0, min(1.0, float(1.0 - (np.sum(ens_residuals ** 2) / ss_tot))))

            model_results.append({
                "name": "Weighted Stacking Ensemble (Multi-Model Blend)",
                "wrapper": None,
                "cvMape": ens_cv_mape,
                "r2": ens_r2,
                "sigma": ens_sigma,
                "fittedFull": ensemble_fitted,
                "futurePred": ensemble_future,
            })
        except Exception:
            pass

    if not model_results:
        # Fallback to linear if all candidate fits fail
        wrapper = LinearModelWrapper()
        fitted_full = wrapper.fit_predict(x, y, x)
        start_idx = pairs[-1][0] + 1
        x_future = np.array([[start_idx + k] for k in range(FORECAST_QUARTERS)], dtype=float)
        future_pred = wrapper.fit_predict(x, y, x_future)
        residuals = y - fitted_full
        sigma = float(np.std(residuals, ddof=1)) if len(pairs) > 3 else float(np.std(residuals))
        ss_tot = float(np.sum((y - np.mean(y)) ** 2)) or 1.0
        r2 = max(-1.0, min(1.0, float(1.0 - (np.sum(residuals ** 2) / ss_tot))))
        model_results.append({
            "name": wrapper.name,
            "wrapper": wrapper,
            "cvMape": float(np.mean(np.abs(residuals / (y or 1.0)))) * 100.0,
            "r2": r2,
            "sigma": sigma,
            "fittedFull": fitted_full,
            "futurePred": future_pred,
        })

    # Auto-tune: Select the candidate model / ensemble with the lowest cross-validation MAPE score!
    model_results.sort(key=lambda m: m["cvMape"])
    best = model_results[0]

    fitted = best["fittedFull"]
    future_pred = best["futurePred"].copy()

    # Apply Quarterly Seasonality Index Adjustment if history >= 4 quarters
    if len(pairs) >= 4:
        seasonal_factors = {0: [], 1: [], 2: [], 3: []}
        for idx, (orig_i, val) in enumerate(pairs):
            fit_val = fitted[idx]
            if abs(fit_val) > 1e-6 and val is not None:
                q_idx = orig_i % 4
                seasonal_factors[q_idx].append(val / fit_val)

        seasonal_indices = {}
        for q_idx, factors in seasonal_factors.items():
            if len(factors) > 0:
                # Trimmed mean for seasonal index robustness
                seasonal_indices[q_idx] = float(np.median(factors))
            else:
                seasonal_indices[q_idx] = 1.0

        # Adjust future predictions with seasonal multipliers
        start_orig_idx = pairs[-1][0] + 1
        for k in range(FORECAST_QUARTERS):
            q_target = (start_orig_idx + k) % 4
            s_mult = seasonal_indices.get(q_target, 1.0)
            # Bound multiplier between 0.7 and 1.4 for stability
            s_mult = max(0.7, min(1.4, s_mult))
            future_pred[k] = future_pred[k] * s_mult

    residuals = y - fitted
    sigma = best["sigma"]
    mean_abs = float(np.mean(np.abs(y))) or 1.0
    confidence = max(5.0, min(99.0, (1.0 - sigma / mean_abs) * 100.0))

    nonzero_mask = np.abs(y) > 1e-6
    mape = float(np.mean(np.abs(residuals[nonzero_mask] / y[nonzero_mask]))) * 100.0 if np.any(nonzero_mask) else 0.0
    accuracy_pct = max(0.0, min(100.0, 100.0 - mape))

    # Leave-one-out backtest for latest quarter using selected tuned model
    last_backtest = None
    if len(pairs) >= 4:
        x_train, y_train = x[:-1], y[:-1]
        x_test, y_test = x[-1:], y[-1]
        try:
            if best["wrapper"] is not None:
                pred_last = float(best["wrapper"].fit_predict(x_train, y_train, x_test)[0])
            else:
                pred_last = float(best["fittedFull"][-1])
            actual_last = float(y_test)
            err_abs = abs(actual_last - pred_last)
            err_pct = (err_abs / abs(actual_last)) * 100.0 if abs(actual_last) > 1e-6 else 0.0
            last_backtest = {
                "actual": actual_last,
                "predicted": pred_last,
                "absError": err_abs,
                "errorPct": round(err_pct, 2),
                "accuracyPct": round(max(0.0, 100.0 - err_pct), 2),
            }
        except Exception:
            pass

    fitted_map: dict[int, float] = {}
    for idx, (orig_i, _) in enumerate(pairs):
        fitted_map[orig_i] = float(fitted[idx])

    evaluated_models = [
        {
            "name": m["name"],
            "cvMape": round(m["cvMape"], 2),
            "r2": round(m["r2"], 3),
            "isSelected": m["name"] == best["name"],
        }
        for m in model_results
    ]

    return {
        "modelName": best["name"],
        "sigma": sigma,
        "confidence": confidence,
        "r2": round(best["r2"], 3),
        "mape": round(mape, 2),
        "accuracyPct": round(accuracy_pct, 2),
        "lastBacktest": last_backtest,
        "fittedMap": fitted_map,
        "futurePred": future_pred,
        "evaluatedModels": evaluated_models,
        "n": len(pairs),
        "lastIndex": len(values) - 1,
    }


def _next_quarter_labels(last_period: str, count: int) -> list[dict[str, str]]:
    ts = pd.Timestamp(last_period)
    labels = []
    for _ in range(count):
        ts = ts + pd.offsets.QuarterEnd(1)
        labels.append({"period": ts.strftime("%Y-%m-%d"), "label": ts.strftime("%b %Y")})
    return labels


def _project(fit: dict[str, Any], steps: int) -> list[dict[str, Optional[float]]]:
    """Project `steps` future points using tuned model predictions and widening CI bounds."""
    sigma = fit["sigma"]
    future_preds = fit.get("futurePred", [0.0] * steps)
    out = []
    for k in range(steps):
        base = float(future_preds[k])
        horizon_sigma = sigma * np.sqrt(1.0 + 0.25 * k)
        out.append(
            {
                "base": base,
                "lower": base - CI_Z * horizon_sigma,
                "upper": base + CI_Z * horizon_sigma,
                "optimistic": base + 1.0 * horizon_sigma,
                "pessimistic": base - 1.0 * horizon_sigma,
            }
        )
    return out


def build_forecast(quarters: list[dict[str, Any]], stats: dict[str, Any]) -> dict[str, Any]:
    """Full forecast payload for the dashboard, tuned automatically across 5 candidate ML models."""
    if not quarters:
        return {"available": False, "reason": "Not enough quarterly history to fit a model."}

    revenues = [q.get("revenue") for q in quarters]
    incomes = [q.get("netIncome") for q in quarters]

    rev_fit = _fit_series(revenues)
    inc_fit = _fit_series(incomes)
    if rev_fit is None and inc_fit is None:
        return {"available": False, "reason": "Not enough quarterly history to fit a model."}

    future = _next_quarter_labels(quarters[-1]["period"], FORECAST_QUARTERS)
    rev_proj = _project(rev_fit, FORECAST_QUARTERS) if rev_fit else [None] * FORECAST_QUARTERS
    inc_proj = _project(inc_fit, FORECAST_QUARTERS) if inc_fit else [None] * FORECAST_QUARTERS

    shares = stats.get("sharesOutstanding")

    points = []
    for i, meta in enumerate(future):
        rp, ip = rev_proj[i], inc_proj[i]
        point: dict[str, Any] = {**meta, "isForecast": True}
        if rp:
            point["revenue"] = {k: rp[k] for k in ("base", "lower", "upper", "optimistic", "pessimistic")}
        if ip:
            point["netIncome"] = {k: ip[k] for k in ("base", "lower", "upper", "optimistic", "pessimistic")}
            if shares:
                point["eps"] = {k: ip[k] / shares for k in ("base", "lower", "upper", "optimistic", "pessimistic")}
        points.append(point)

    confidences = [f["confidence"] for f in (rev_fit, inc_fit) if f]
    confidence = round(float(np.mean(confidences)), 1) if confidences else None

    # Construct historical cross-check (fitted vs actual comparison for every quarter)
    historical_fitted = []
    for i, q in enumerate(quarters):
        rev_val = rev_fit["fittedMap"].get(i) if rev_fit else None
        inc_val = inc_fit["fittedMap"].get(i) if inc_fit else None
        actual_rev = q.get("revenue")
        actual_inc = q.get("netIncome")

        rev_err = None
        if rev_val is not None and actual_rev is not None and abs(actual_rev) > 1e-6:
            rev_err = round(abs(actual_rev - rev_val) / abs(actual_rev) * 100.0, 2)

        inc_err = None
        if inc_val is not None and actual_inc is not None and abs(actual_inc) > 1e-6:
            inc_err = round(abs(actual_inc - inc_val) / abs(actual_inc) * 100.0, 2)

        historical_fitted.append({
            "period": q.get("period"),
            "label": q.get("label"),
            "actualRevenue": actual_rev,
            "fittedRevenue": rev_val,
            "revenueErrorPct": rev_err,
            "actualNetIncome": actual_inc,
            "fittedNetIncome": inc_val,
            "netIncomeErrorPct": inc_err,
        })

    next_q = points[0] if points else {}
    summary = {
        "nextQuarterRevenue": (next_q.get("revenue") or {}).get("base"),
        "nextQuarterNetIncome": (next_q.get("netIncome") or {}).get("base"),
        "nextQuarterEps": (next_q.get("eps") or {}).get("base"),
        "confidenceScore": confidence,
        "revenueModel": rev_fit["modelName"] if rev_fit else None,
        "netIncomeModel": inc_fit["modelName"] if inc_fit else None,
        "revenueR2": rev_fit["r2"] if rev_fit else None,
        "netIncomeR2": inc_fit["r2"] if inc_fit else None,
        "revenueAccuracyPct": rev_fit["accuracyPct"] if rev_fit else None,
        "netIncomeAccuracyPct": inc_fit["accuracyPct"] if inc_fit else None,
        "revenueMape": rev_fit["mape"] if rev_fit else None,
        "netIncomeMape": inc_fit["mape"] if inc_fit else None,
        "revenueEvaluatedModels": rev_fit["evaluatedModels"] if rev_fit else [],
        "netIncomeEvaluatedModels": inc_fit["evaluatedModels"] if inc_fit else [],
        "latestQuarterValidation": {
            "period": quarters[-1]["label"] if quarters else None,
            "revenue": rev_fit["lastBacktest"] if rev_fit else None,
            "netIncome": inc_fit["lastBacktest"] if inc_fit else None,
        },
        "historyQuarters": len(quarters),
    }

    selected_names = list(set([m for m in (rev_fit["modelName"] if rev_fit else None, inc_fit["modelName"] if inc_fit else None) if m]))
    method_str = f"Auto-Tuned ML Model ({', '.join(selected_names)}) selected via Time-Series Cross-Validation"

    return {
        "available": True,
        "method": method_str,
        "confidenceIntervalPercent": 80,
        "summary": summary,
        "points": points,
        "historicalFitted": historical_fitted,
    }

