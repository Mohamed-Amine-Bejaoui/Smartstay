import type { OffreNotee } from "@/domain/types";
import { phrasesAlertes } from "@/services/alertes";
import { sansAccents } from "@/providers/lecteurs/commun";

export const COMPARER_MAX = 4;

/** "a,b,c" from the page address -> at most 4 distinct offer ids. */
export function lireIds(v: unknown): string[] {
  const brut = typeof v === "string" ? v.split(",") : [];
  return [...new Set(brut.map((x) => x.trim()).filter((x) => /^[\w-]{8,64}$/.test(x)))].slice(0, COMPARER_MAX);
}

const EQUIPEMENTS: [string, string][] = [
  ["Parking ou garage", "parking|garage"],
  ["Ascenseur", "ascenseur"],
  ["Climatisation", "clim\\w*"],
  ["Chauffage", "chauffage|chauffee?s?(?![\\s-]*(eau|bain))\\b"],
  ["Balcon ou terrasse", "balcons?|terrasses?"],
  ["Jardin", "jardins?\\b(?! de carthage| d.el menzah)"],
  ["Piscine", "piscine"],
];

/** Amenities as written in the ad: true = mentioned, false = "sans ...", null = the ad does not say. */
export function equipements(o: Pick<OffreNotee, "titre" | "description">): { nom: string; present: boolean | null }[] {
  const texte = sansAccents(`${o.titre} ${o.description}`);
  return EQUIPEMENTS.map(([nom, motif]) => {
    if (new RegExp(`\\b(sans|pas d[e'’]?|non)\\s*(${motif})`).test(texte)) return { nom, present: false };
    return { nom, present: new RegExp(`\\b(${motif})`).test(texte) ? true : null };
  });
}

/** Offers that can be recommended: online, credible price, let all year. */
export const recommandable = (o: OffreNotee) => !o.retiree && !o.suspecte && !o.scolaire;

/** The offer with the best deal score, without a warning, or null when fewer than two can be compared or none is below its usual price. */
export function plusAvantageuse(offres: OffreNotee[]): OffreNotee | null {
  const possibles = offres.filter((o) => recommandable(o) && phrasesAlertes(o).length === 0);
  if (possibles.length < 2) return null;
  const meilleure = possibles.reduce((a, b) => (b.scoreAffaire > a.scoreAffaire ? b : a));
  return meilleure.scoreAffaire > 0 ? meilleure : null;
}

/** Id of the only offer with the lowest (or highest) value; null on a tie or with fewer than two values. */
export function meilleureValeur(offres: OffreNotee[], valeur: (o: OffreNotee) => number | null, sens: "min" | "max"): string | null {
  const v = offres.filter(recommandable).map((o) => ({ id: o.id, n: valeur(o) })).filter((x): x is { id: string; n: number } => x.n != null);
  if (v.length < 2) return null;
  const cible = Math[sens](...v.map((x) => x.n));
  const gagnants = v.filter((x) => x.n === cible);
  return gagnants.length === 1 ? gagnants[0]!.id : null;
}

export const prixAuM2 = (o: OffreNotee) => (o.surfaceM2 ? Math.round((o.prix / o.surfaceM2) * 10) / 10 : null);
