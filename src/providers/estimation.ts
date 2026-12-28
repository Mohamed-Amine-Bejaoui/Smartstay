import type { AnnonceNormalisee, EstimationLoyer } from "@/domain/types";
import { estStudio } from "./lecteurs/commun";
import { EstimationIndisponible, type FournisseurEstimationLoyer } from "./interfaces";

const API_URL = (process.env.SMARTSTAY_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const TIMEOUT_MS = 8_000;

/** Keeps a value only when it is inside the range the model was trained on. */
const dansIntervalle = (v: number | null, min: number, max: number) => (v != null && v >= min && v <= max ? v : null);

/** Calls the SmartStay Python API (smartstay_api.py), which runs the trained CatBoost model. */
export const fournisseurEstimationIA: FournisseurEstimationLoyer = {
  async estimer(a: AnnonceNormalisee): Promise<EstimationLoyer> {
    const villa = a.typeBien === "Villa";
    const corps = {
      surface_m2: dansIntervalle(a.surfaceM2, 15, villa ? 1500 : 500),
      bedrooms: dansIntervalle(a.chambres, 0, 12),
      bathrooms: dansIntervalle(a.sallesDeBain, 1, 10),
      property_type: villa ? "villa" : estStudio(a) ? "studio" : "apartment",
      city: a.delegation,
      state: a.gouvernorat,
      furnished: a.meuble,
      description: `${a.titre} ${a.description}`.slice(0, 5000),
    };

    let res: Response;
    try {
      res = await fetch(`${API_URL}/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      throw new EstimationIndisponible("Le service d'estimation ne répond pas.");
    }
    if (!res.ok) throw new EstimationIndisponible(`Le service d'estimation a refusé la demande (${res.status}).`);

    const r = await res.json();
    return {
      estimation: r.estimate_tnd,
      bas: r.low_tnd,
      haut: r.high_tnd,
      couverture: r.coverage,
      quartier: r.neighbourhood,
      annoncesQuartier: r.neighbourhood_listings,
      avertissements: r.warnings ?? [],
    };
  },
};

export interface Gouvernorat {
  nom: string;
  annonces: number;
  quartiers: { nom: string; annonces: number }[];
}

/** Governorates and neighbourhoods the model knows (for the search form). Empty list if the AI is unavailable. */
export async function listerLieux(): Promise<Gouvernorat[]> {
  try {
    const res = await fetch(`${API_URL}/locations`, { signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86_400 } });
    if (!res.ok) return [];
    const data = await res.json();
    return data.governorates.map((g: any) => ({
      nom: g.name,
      annonces: g.listings,
      quartiers: g.neighbourhoods.map((h: any) => ({ nom: h.name, annonces: h.listings })),
    }));
  } catch {
    return [];
  }
}
