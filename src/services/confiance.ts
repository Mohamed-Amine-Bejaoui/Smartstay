import type { NiveauConfiance } from "@/domain/types";

/** What the reliability of an estimate depends on. */
export interface EntreeConfiance {
  /** Training ads the AI knows in this neighbourhood. */
  annoncesQuartier: number;
  surfaceM2: number | null;
  chambres: number | null;
  sallesDeBain: number | null;
  /** Ad read by a dedicated reader (Tayara, Mubawab) rather than guessed from an unknown site. */
  siteConnu: boolean;
}

/**
 * How much the AI knows about this home, 0-100 (internal, used to weight the ranking):
 *   neighbourhood knowledge up to 45 pts (>= 50 similar ads: 45, 20-49: 35, 5-19: 20, 1-4: 10)
 *   + surface given 30 + bedrooms given 10 + bathrooms given 5 + known site 10.
 */
export function pointsInformation(x: EntreeConfiance): number {
  const n = x.annoncesQuartier;
  const quartier = n >= 50 ? 45 : n >= 20 ? 35 : n >= 5 ? 20 : n >= 1 ? 10 : 0;
  return quartier + (x.surfaceM2 != null ? 30 : 0) + (x.chambres != null ? 10 : 0) + (x.sallesDeBain != null ? 5 : 0) + (x.siteConnu ? 10 : 0);
}

/** "Within this share of the real rent" is what the displayed reliability measures. */
export const MARGE_FIABILITE = 30;

/**
 * Reliability shown to users: out of 100 estimates of this kind, how many fall within 30 % of the real rent.
 * Measured on the 517 real ads of 2026 kept aside when the model was evaluated (model_outputs/holdout_predictions.csv):
 * with the studio and 2026 corrections of the predictor:
 *   >= 80 pts: 73 % (334 ads) | 70-79 pts: 67 % (110 ads) | < 70 pts: 58 % (73 ads).
 * Measure again after retraining the model.
 */
export function noteConfiance(x: EntreeConfiance): number {
  const p = pointsInformation(x);
  return p >= 80 ? 73 : p >= 70 ? 67 : 58;
}

/** >= 70 high (green), 60-69 medium (yellow), < 60 low (red). */
export function niveauDepuisNote(note: number): NiveauConfiance {
  return note >= 70 ? "ELEVE" : note >= 60 ? "MOYEN" : "FAIBLE";
}

/** What the score means and why, in words a non-specialist understands. */
export function raisonConfiance(x: EntreeConfiance): string {
  const n = x.annoncesQuartier;
  const mesure = `Sur 100 estimations comme celle-ci, environ ${noteConfiance(x)} tombent à moins de ${MARGE_FIABILITE} % du vrai loyer.`;
  const base = n === 0 ? "Quartier peu connu de l'IA" : `L'IA connaît ${n} annonce${n > 1 ? "s" : ""} de ce quartier`;
  const manque = [x.surfaceM2 == null ? "la surface" : "", x.chambres == null ? "le nombre de chambres" : ""].filter(Boolean);
  return `${mesure} ${manque.length ? `${base} ; l'annonce n'indique pas ${manque.join(" ni ")}.` : `${base}.`}`;
}

export const SITES_CONNUS = new Set(["tayara.tn", "mubawab.tn"]);
