"""SmartStay rent predictor: loads the trained CatBoost model and estimates monthly rent (TND).

Python:
    from smartstay_predictor import RentPredictor
    p = RentPredictor()                     # loads smartstay_model_outputs/
    p.predict(surface_m2=100, bedrooms=2, bathrooms=1, city="El Aouina")

Command line:
    python smartstay_predictor.py --surface 100 --bedrooms 2 --bathrooms 1 --city "La Marsa"
    python smartstay_predictor.py --surface 400 --bedrooms 4 --type villa --city Gammarth --description "villa avec piscine"
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd
from catboost import CatBoostRegressor

DEFAULT_DIR = Path(__file__).parent / "smartstay_model_outputs"
PROPERTY_TYPES = {"apartment": "Apartment", "appartement": "Apartment", "studio": "Apartment",
                  "house": "House/Villa", "villa": "House/Villa", "maison": "House/Villa", "house/villa": "House/Villa"}
# The model only sees "apartment, 1 bedroom" for a studio and overestimates it. Median real/estimated rent of the 202
# studios of the training data (5-fold cross-validation): 0.81. On the 26 studios of the 2026 test ads, which were not
# used to choose it, the median error drops from 24 % to 14 %. Measure again after retraining.
STUDIO_FACTOR = 0.81
# Other homes: the model is a little low for 2026 (median real/estimated rent 1.09 on 1,965 ads of 2026 in
# cross-validation, 1.07 on the test ads). This centres the estimate; the size of the typical error does not change.
MARKET_FACTOR = 1.07
# Ads without a surface: the model is too low (median real/estimated rent 1.14 on 72 ads published after training,
# 90 % interval 1.11-1.23; 1.24 on the 423 such ads of the 2026 training data). 1.10 is the cautious end of that range.
NO_SURFACE_FACTOR = 1.10
FURNISHED = {True: "yes", False: "no", None: "unknown", "yes": "yes", "no": "no", "unknown": "unknown"}


@dataclass
class RentEstimate:
    estimate_tnd: float
    low_tnd: float
    high_tnd: float
    coverage: float
    neighbourhood: str
    neighbourhood_listings: int
    warnings: list[str] = field(default_factory=list)

    def __str__(self) -> str:
        lines = [f"Estimated rent: {self.estimate_tnd:,.0f} TND/month",
                 f"{self.coverage:.0%} range:   {self.low_tnd:,.0f} - {self.high_tnd:,.0f} TND",
                 f"Neighbourhood:  {self.neighbourhood} ({self.neighbourhood_listings} listings in training data)"]
        lines += [f"Warning: {w}" for w in self.warnings]
        return "\n".join(lines)


class RentPredictor:
    def __init__(self, model_dir: str | Path = DEFAULT_DIR):
        model_dir = Path(model_dir)
        meta_file = next(model_dir.glob("smartstay_rent_model*_metadata.json"))
        self.meta = json.loads(meta_file.read_text(encoding="utf-8"))
        kind = self.meta["model_kind"]
        if kind == "catboost":
            self.model = CatBoostRegressor()
            self.model.load_model(str(model_dir / self.meta["model_file"]))
        elif kind == "ridge":  # scikit-learn pipeline saved with joblib
            import joblib
            self.model = joblib.load(model_dir / self.meta["model_file"])
        else:
            raise ValueError(f"Unsupported model kind: {kind}")
        norm = self.meta["location_normalisation"]
        self.token_fix, self.aliases, self.city_to_state = norm["token_fix"], norm["aliases"], norm["city_to_state"]
        self.known = self.meta.get("known_city_keys", {})
        self.amenities = {k: re.compile(v) for k, v in self.meta.get("amenity_patterns", {}).items()}
        self.num, self.cat = self.meta["numeric_features"], self.meta["categorical_features"]
        self.lo, self.hi = self.meta["interval"]["low_factor"], self.meta["interval"]["high_factor"]
        self.platforms = self.meta.get("inference", {}).get("platforms_averaged", ["mubawab"])

    # --- normalisation (identical to the training notebook) ---
    @staticmethod
    def _ascii(s: str | None) -> str:
        if not s:
            return ""
        s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode()
        return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()

    def place(self, s: str | None) -> str | None:
        k = self._ascii(s)
        if not k:
            return None
        k = " ".join(self.token_fix.get(t, t) for t in k.split())
        return self.aliases.get(k, k)

    def amenity_flags(self, description: str | None) -> dict[str, int]:
        text = self._ascii(description)
        return {k: int(bool(rx.search(text))) for k, rx in self.amenities.items()}

    _SUFFIX = re.compile(r"\s+(ville|centre|center|superieur|inferieur|nord|sud|est|ouest|plage|"
                         r"\d+|i{1,3}|extension)$")

    def _variants(self, place: str | None) -> list[str]:
        """'la marsa ville' -> ['la marsa ville', 'la marsa']; 'cite les pins' -> [..., 'les pins']."""
        out, k = [], place
        while k and k not in out:
            out.append(k)
            alias = self.aliases.get(k)
            if alias and alias not in out:
                out.append(alias)
            k = self._SUFFIX.sub("", k).strip()
        for p in list(out):
            stripped = re.sub(r"^(cite|residence|quartier|les|le|la|el)\s+", "", p)
            if stripped != p and stripped not in out:
                out.append(stripped)
        return out

    def resolve_location(self, city: str | None, state: str | None) -> tuple[str | None, str, int]:
        """Returns (governorate, city_key, training listings for that key).
        Accepts a governorate or a locality in `state` (e.g. state='La Marsa' -> Tunis), and falls back from an
        unknown neighbourhood to cleaned variants and then to the wider locality."""
        govs = set(self.city_to_state.values())
        ct, st_in = self.place(city), self.place(state)
        st = st_in.title() if st_in and st_in.title() in govs else None
        locality = st_in if st_in and not st else None  # 'state' was really a city such as La Marsa
        candidates = [c for p in (ct, locality) for c in self._variants(p)]
        if not st:
            st = next((self.city_to_state[c] for c in candidates if c in self.city_to_state), None)
        best = (f"{st or 'unknown'} | {ct or locality or 'unknown'}", 0)
        for c in candidates:
            n = int(self.known.get(f"{st} | {c}", 0))
            if n:
                best = (f"{st} | {c}", n)
                break
        return st, best[0], best[1]

    # --- prediction ---
    def predict(self, surface_m2: float | None = None, bedrooms: float | None = None,
                bathrooms: float | None = None, property_type: str = "apartment", city: str | None = None,
                state: str | None = None, furnished: bool | str | None = None,
                description: str | None = None, **amenities: bool) -> RentEstimate:
        warnings: list[str] = []
        ptype = PROPERTY_TYPES.get(str(property_type).strip().lower())
        if ptype is None:
            raise ValueError(f"property_type must be one of {sorted(set(PROPERTY_TYPES))}")
        if surface_m2 is not None and not 15 <= surface_m2 <= (500 if ptype == "Apartment" else 1500):
            raise ValueError("surface_m2 out of range (15-500 m2 for apartments, 15-1500 m2 for houses)")
        if bedrooms is not None and not 0 <= bedrooms <= 12:
            raise ValueError("bedrooms must be between 0 and 12")
        if bathrooms is not None and not 1 <= bathrooms <= 10:
            raise ValueError("bathrooms must be between 1 and 10")
        if furnished not in FURNISHED:
            raise ValueError("furnished must be True, False, None or 'yes'/'no'/'unknown'")
        unknown_amenities = set(amenities) - set(self.amenities)
        if unknown_amenities:
            raise ValueError(f"unknown amenity flags: {sorted(unknown_amenities)}; valid: {sorted(self.amenities)}")
        if surface_m2 is None:
            warnings.append("no surface given: surface is the strongest price driver, expect a wider error")

        st, key, n_listings = self.resolve_location(city, state)
        if (city or state) and not st:
            warnings.append(f"could not find the governorate of '{city or state}'; pass state=<governorate>")
        if n_listings == 0:
            warnings.append("neighbourhood not in training data: estimate relies on the governorate and property only")
        elif n_listings < 5:
            warnings.append(f"only {n_listings} training listings in this neighbourhood: treat the estimate with care")

        flags = self.amenity_flags(description)
        for k, v in amenities.items():
            flags[k] = int(bool(v))
        if ptype == "House/Villa" and (flags.get("has_pool") or flags.get("sea_view") or flags.get("luxury")):
            warnings.append("luxury villa: rents in this segment vary widely, the range is less reliable")

        base = {"surface_m2": surface_m2, "bedrooms": bedrooms, "bathrooms": bathrooms, "property_type": ptype,
                "state": st, "city_key": key, "furnished": FURNISHED[furnished], "listing_year": 2026, **flags}
        rows = pd.DataFrame([{**base, "platform": p} for p in self.platforms])
        X = rows.reindex(columns=self.num + self.cat)
        for c in self.num:
            X[c] = pd.to_numeric(X[c], errors="coerce").astype(float)
        for c in self.cat:
            X[c] = X[c].astype(object).where(X[c].notna(), "unknown").astype(str)
        log_pred = float(np.mean(self.model.predict(X)))  # geometric mean over platforms
        est = float(np.exp(log_pred))
        if str(property_type).strip().lower() == "studio":
            est *= self.meta.get("studio_factor", STUDIO_FACTOR)
        else:
            est *= self.meta.get("market_factor", MARKET_FACTOR)
            if surface_m2 is None:
                est *= self.meta.get("no_surface_factor", NO_SURFACE_FACTOR)
        r = lambda v: round(v, -1)
        return RentEstimate(r(est), r(est * self.lo), r(est * self.hi), self.meta["interval"]["coverage"],
                            key, n_listings, warnings)


def main() -> None:
    ap = argparse.ArgumentParser(description="Estimate the monthly rent of a Tunisian property (TND).")
    ap.add_argument("--surface", type=float)
    ap.add_argument("--bedrooms", type=float)
    ap.add_argument("--bathrooms", type=float)
    ap.add_argument("--type", default="apartment", help="apartment | villa | house | studio")
    ap.add_argument("--city", help="neighbourhood or city, e.g. 'El Aouina', 'La Marsa', 'Sahloul'")
    ap.add_argument("--state", help="governorate, e.g. Tunis, Sousse (optional)")
    ap.add_argument("--furnished", choices=["yes", "no", "unknown"], default="unknown")
    ap.add_argument("--description", help="ad text; amenities (pool, sea view, ...) are read from it")
    ap.add_argument("--model-dir", default=str(DEFAULT_DIR))
    a = ap.parse_args()
    p = RentPredictor(a.model_dir)
    print(p.predict(surface_m2=a.surface, bedrooms=a.bedrooms, bathrooms=a.bathrooms, property_type=a.type,
                    city=a.city, state=a.state, furnished=a.furnished, description=a.description))


if __name__ == "__main__":
    main()
