import { sansAccents } from "@/providers/lecteurs/commun";
import { GOUVERNORATS } from "@/providers/listes";

/** The governorate named by the user ("Gabès", "manouba"), or undefined. */
export const trouverGouvernorat = (saisie: string): string | undefined => {
  const cle = (s: string) => mots(s).filter((m) => m !== "la" && m !== "le").join("");
  return GOUVERNORATS.find((g) => cle(g) === cle(saisie.split(",")[0]!));
};

/** A place present among the stored offers: the model's neighbourhood name and the name written in the ad. */
export interface Lieu {
  gouvernorat: string;
  quartier: string;
  lieuAffiche: string;
}

const MOTS_VIDES = new Set(["el", "al", "la", "le", "les", "l", "d", "de", "du", "des", "cite", "ville", "quartier", "berges"]);
const SYNONYMES: Record<string, string> = { khzema: "khezama", jerba: "djerba" };

const mots = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
const colle = (s: string) => mots(s).join("");
/** "El Nasr", "Ennasr", "Cité Ennasr 2" -> "nasr", "nasr", "nasr 2" (the Arabic article is written in many ways). */
const motsUtiles = (s: string) =>
  mots(s).filter((m) => !MOTS_VIDES.has(m)).map((m) => SYNONYMES[m] ?? m.replace(/^e([b-df-hj-np-tv-z])\1/, "$1"));

/** True when a and b differ by at most one letter (added, removed or replaced). */
function presque(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra === rb.slice(1) || ra.slice(1) === rb;
}

function correspond(saisie: string, nom: string, tolerant: boolean): boolean {
  const [a, b] = [colle(saisie), colle(nom)];
  if (a === b || (a.length >= 5 && b.startsWith(a))) return true; // "lamarsa", "boumhel"
  const cherches = motsUtiles(saisie);
  const presents = motsUtiles(nom);
  return cherches.length > 0 && cherches.every((c) =>
    presents.some((p) => p === c || (c.length >= 3 && p.startsWith(c)) || (tolerant && c.length >= 5 && presque(c, p))));
}

/**
 * Finds the places meant by what the user typed, whatever the spelling ("Khzema", "El Nasr", "lamarsa", "Sfax Ville").
 * A governorate name typed as a neighbourhood means the whole governorate. Typos are tolerated only if nothing matches exactly.
 */
export function trouverLieux(saisie: string, lieux: Lieu[]): Lieu[] {
  const texte = saisie.split(",")[0]!;
  if (motsUtiles(texte).length === 0 && !mots(texte).length) return [];
  // "Gabès" is a city: it must not find "Route de Gabès", which is in Sfax
  if (!mots(saisie).includes("route")) {
    const sansRoutes = lieux.filter((l) => !/^route\b/.test(l.quartier));
    if (sansRoutes.length < lieux.length) {
      const trouves = trouverLieux(saisie, sansRoutes);
      return trouves.length || trouverGouvernorat(saisie) ? trouves : trouverLieux(`route ${saisie}`, lieux);
    }
  }
  const gouvernorat = lieux.filter((l) => colle(l.gouvernorat) === colle(texte));
  if (gouvernorat.length) return gouvernorat;
  for (const tolerant of [false, true]) {
    const trouves = lieux.filter((l) =>
      correspond(texte, l.quartier, tolerant) || correspond(texte, l.lieuAffiche.split(",")[0], tolerant));
    if (trouves.length) return trouves;
  }
  return [];
}

/** True when a place name written in an ad is the one typed by the user. */
export const lieuCorrespond = (saisie: string, nom: string) => nom.trim() !== "" && correspond(saisie, nom, false);
