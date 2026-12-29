# SmartStay Tunis

SmartStay finds the **best long-term rental offers** in Tunisia. An AI model trained on thousands of
Tunisian ads estimates the fair monthly rent of every offer, and the app ranks offers by how far below the
market they are priced.

* **Meilleures offres** (`/recherche`, home page): describe what you want (governorate, neighbourhood, type,
  budget, rooms, surface, furnished) → usual rent for that request + the **top 5 deals** among current offers.
* **Évaluer un lien** (`/analyze`): paste a Tayara / Mubawab link → verdict (below / within / above the market),
  AI estimate, 80 % market range and reliability. No account needed. Rated Tayara / Mubawab ads also join the pool of offers.
* **Comparer** (`/comparer`): choose 2 to 4 offers with "⇄ Comparer" and see them side by side.
* **Favoris**: save offers (account required); each one is checked online when the page opens.

Ads older than 60 days rank lower among the best deals and carry the label "Annonce ancienne". So do homes in a basement
and ads whose text contradicts the listed price or surface ("Attention…"). Places can be typed in Arabic.

## Run

Everything (website, AI service, offer collection) lives in this folder and starts with **one command**:

```bash
npm run dev          # http://localhost:3000 — Ctrl+C stops everything
```

It starts the AI service (`ai/`, Python), then the website, then keeps the offers fresh automatically
(collection at start-up if the last one is older than 20 h, then every 6 h while the app runs).
Logs: `logs/ia.log`, `logs/collecte.log`.

First time only:

```bash
npm install
cp .env.example .env                              # then set PYTHON (AUTH_SECRET is created automatically)
<python> -m pip install -r ai/requirements.txt    # packages of the AI service
npx prisma db push                                # creates the database
```

`PYTHON` in `.env` is the Python that runs the AI (e.g. `PYTHON="D:/nouv/python.exe"`). If the AI cannot
start, the website still works and shows "Estimation indisponible".

Manual commands (optional): `npm run offres:collecter -- --max 400` (collect now),
`npm run offres:recalculer` (re-apply the rules to stored offers; needs the AI running), `npm run dev:site` (website only).

### Updating the AI model
The model is in `ai/smartstay_model_outputs/` (`smartstay_rent_model.cbm` + `_metadata.json`). After
retraining it with `final.ipynb`, copy these two files here and restart the app.

## Deploy (free, Render)

The app is deployed as one Docker container (website + AI) on Render's free plan: `Dockerfile`,
`docker/start.sh` and `render.yaml`. Push to GitHub, then on Render: **New → Blueprint** → this repository.
Every `git push` redeploys. The container starts from `prisma/seed.db` (stored offers, no accounts); on the
free plan its data is reset each time the service sleeps (after 15 min without visitors).

## How it works

```
collector / pasted link -> site reader -> eligibility check -> AI estimate -> verdict + deal score -> ranking
```

1. **Site readers** (`src/providers/lecteurs/`): `tayara.ts` (page data), `mubawab.ts` (RealEstateListing
   JSON-LD), `generique.ts` (best effort). All return one `AnnonceNormalisee`.
2. **Eligibility** (`src/services/eligibilite.ts`): sales, short-term (night/day/seasonal), offices/land,
   land or sales recognised from the title, withdrawn ads and implausible prices (outside 250–30,000 DT/month) are refused with a clear reason.
3. **AI estimate** (`src/providers/estimation.ts` → `ai/smartstay_api.py` → trained CatBoost model).
4. **Verdict** (`src/services/evaluation.ts`): below the 80 % range = under the market, inside = in the market,
   above = over the market.
5. **Reliability** (`src/services/confiance.ts`): out of 100 estimates of this kind, how many fall within 30 %
   of the real rent, measured on 517 ads kept aside (73 green, 67 yellow, 58 red). Measure again after retraining.
6. **Deal score** (`src/services/offres.ts`): `-(price - estimate) / estimate` × (0.3 + 0.7 × information points/100). Offers more than 25 % below the bottom of the range are flagged as suspicious (likely a
   wrong price or a scam: "Prix suspect") and never ranked, like school-year-only rentals and reposts (same title, or same text on both sites). Before an offer is shown,
   its page is checked if it was last seen online more than 10 min ago: deleted ads are hidden, new prices applied. Offers not seen online for 14 days are hidden, 45 days deleted.
   The **usual rent of a search** is not an AI number: it is the median asked rent of the matching offers online (5 at least,
   budget ignored). With fewer offers the AI answers only if a surface was given; an unknown place gets no number.
   **Warnings** (`src/services/alertes.ts`) are read in the ad's text, stored as codes, and cost 0.3 points in the ranking.
7. **Collector** (`scripts/collecter-offres.ts`): recent ads (≤ 30 days) from 10 governorates on Tayara and
   from Mubawab rental lists; one request every ~2 s; ads already stored are only marked as still online.

8. **Live search** (`src/services/recherche-directe.ts`): when a visitor searches, the newest ads of that governorate are
   read on both sites (list reused for 10 min, at most 12 new ads per search, 6 pages at a time, 5 s at most), rated and
   added to the offers. Every offer shown was confirmed online less than 10 minutes ago; an offer that cannot be
   confirmed is not shown. New offers stay in the database, so later searches are faster and more complete.
9. **Calibration** (`ai/smartstay_predictor.py`): `MARKET_FACTOR` 1.07, `STUDIO_FACTOR` 0.81 and `NO_SURFACE_FACTOR` 1.10
   (ads without a surface) correct the model's average error; measure them again after retraining.
10. **Verdict labels** (`src/components/indicateurs.tsx`): "Prix normal" within ±15 % of the estimate (the AI's typical
   error is ~16 %), "Bonne affaire" / "Un peu cher" beyond, "Excellente affaire" / "Trop cher" outside the 80 % range.
   Checked on 393 ads published after training: median error 15.6 %, 87 % inside the range; against real comparable
   ads, deal labels were right 84 % of the time and expensive labels 78 %.

## Other commands
- `npm run offres:verifier` – checks stored offers and forgets the deleted ones
- `npm test` – readers, eligibility and ranking tests
- `npm run typecheck` – TypeScript check
- `npm run db:studio` – browse users, favourites and offers

## Architecture
- `src/domain` – shared types
- `src/repositories` – users, favourites, offers (Prisma + SQLite)
- `src/providers` – ad readers, AI estimation client
- `src/services` – business logic; wiring in `container.ts`
- `src/components` – offer card, search form, plain-language indicators (verdict, reliability, price bar)
- `src/app` – pages and Server Actions
- `scripts` – launcher (`lancer.mjs`), offer collector, re-scoring
- `ai` – AI service (FastAPI), predictor and trained model
- `prisma` – database schema, `seed.db` (offers used to start the deployed app)
- `docker`, `Dockerfile`, `render.yaml` – free deployment on Render
- `tests` – automated tests (`npm test`)
