"""SmartStay rent estimation API (wraps smartstay_predictor.RentPredictor).

Run (from this folder):
    python -m uvicorn smartstay_api:app --host 127.0.0.1 --port 8000

Endpoints:
    GET  /health    -> {"status": "ok", "model": ...}
    POST /estimate  -> monthly rent estimate (TND) with an 80 % range
"""
from __future__ import annotations

from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from smartstay_predictor import RentPredictor

predictor = RentPredictor()
app = FastAPI(title="SmartStay rent estimation", version="1.0")


class EstimateRequest(BaseModel):
    surface_m2: float | None = Field(None, description="living surface in m2")
    bedrooms: float | None = None
    bathrooms: float | None = None
    property_type: Literal["apartment", "studio", "villa"] = "apartment"
    city: str | None = Field(None, max_length=120, description="neighbourhood or delegation, e.g. 'Ennasr'")
    state: str | None = Field(None, max_length=120, description="governorate, e.g. 'Ariana'")
    furnished: bool | None = None
    description: str | None = Field(None, max_length=5000, description="ad title + text (amenity keywords)")


class EstimateResponse(BaseModel):
    estimate_tnd: float
    low_tnd: float
    high_tnd: float
    coverage: float
    neighbourhood: str
    neighbourhood_listings: int
    warnings: list[str]


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model": predictor.meta.get("configuration"), "trained_rows": predictor.meta.get("trained_rows")}


@app.get("/locations")
def locations() -> dict:
    """Governorates and neighbourhoods known to the model (for search forms), with training listing counts."""
    by_state: dict[str, list[dict]] = {}
    for key, n in predictor.known.items():
        state, _, hood = key.partition(" | ")
        if state not in ("unknown", "") and hood not in ("unknown", ""):
            by_state.setdefault(state, []).append({"name": hood, "listings": int(n)})
    return {
        "governorates": [
            {"name": s, "listings": sum(h["listings"] for h in hs),
             "neighbourhoods": sorted(hs, key=lambda h: -h["listings"])}
            for s, hs in sorted(by_state.items(), key=lambda kv: -sum(h["listings"] for h in kv[1]))
        ]
    }


@app.post("/estimate", response_model=EstimateResponse)
def estimate(req: EstimateRequest) -> EstimateResponse:
    try:
        r = predictor.predict(**req.model_dump())
    except ValueError as e:  # invalid characteristics (out-of-range surface, bedrooms, ...)
        raise HTTPException(status_code=422, detail=str(e))
    return EstimateResponse(**{k: getattr(r, k) for k in EstimateResponse.model_fields})
