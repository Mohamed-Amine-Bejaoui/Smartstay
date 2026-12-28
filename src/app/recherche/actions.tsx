"use server";
import { OffreCarte } from "@/components/offre-carte";
import { lireCriteres, lireTri, type ParamsRecherche } from "@/lib/criteres";
import { liensGardes } from "@/lib/favoris";
import { serviceOffres } from "@/services/container";

const PAR_PAGE = 6;

/** The next offers of a search, after the ones already on the page. */
export async function voirPlusAction(params: ParamsRecherche, montrees: string[]) {
  const deja = Array.isArray(montrees) ? montrees.filter((x) => typeof x === "string").slice(0, 2000) : [];
  const p = params && typeof params === "object" ? params : {};
  const [{ offres, total }, gardes] = await Promise.all([
    serviceOffres.meilleures(lireCriteres(p), PAR_PAGE, lireTri(p.tri), deja),
    liensGardes(),
  ]);
  return {
    ids: offres.map((o) => o.id),
    restantes: Math.max(0, total - deja.length - offres.length),
    cartes: offres.map((o) => <OffreCarte key={o.id} offre={o} garde={gardes.has(o.sourceUrl)} />),
  };
}
