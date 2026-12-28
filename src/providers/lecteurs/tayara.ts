import type { AnnonceNormalisee, Periode, Transaction, TypeBien } from "@/domain/types";
import type { LecteurAnnonce } from "../interfaces";
import { meubleDepuisTexte, nextData, nombre, nomSite, sansAccents, typeDepuisTitre } from "./commun";

// Tayara real-estate sub-categories
const SOUS_CATEGORIES: Record<string, { type: TypeBien; periode?: Periode }> = {
  "60be84bd50ab95b45b08a09c": { type: "Appartement" },
  "60be84bd50ab95b45b08a09d": { type: "Villa" }, // maisons et villas
  "60be84bd50ab95b45b08a09e": { type: "Appartement", periode: "NUIT" }, // locations de vacances
  "60be84bd50ab95b45b08a0a3": { type: "Autre" }, // colocations
  "60be84bd50ab95b45b08a0a1": { type: "Autre" }, // terrains
  "60be84bd50ab95b45b08a09f": { type: "Autre" }, // bureaux
  "60be84bd50ab95b45b08a0a0": { type: "Autre" }, // commerces
  "60be84bd50ab95b45b08a0a2": { type: "Autre" }, // autres
};

function transaction(valeur: unknown): Transaction {
  const v = sansAccents(String(valeur ?? ""));
  if (v.includes("louer") || v.includes("location")) return "LOCATION";
  if (v.includes("vendre") || v.includes("vente")) return "VENTE";
  return "INCONNU";
}

export const lecteurTayara: LecteurAnnonce = {
  accepte: (url) => /(^|\.)tayara\.tn$/i.test(url.hostname),

  lire(url, html) {
    const ad = nextData(html)?.props?.pageProps?.adDetails;
    if (!ad) throw new Error("Annonce Tayara illisible");

    const params: Record<string, unknown> = Object.fromEntries(
      (ad.adParams ?? []).map((p: any) => [String(p.label ?? ""), p.value]),
    );
    const sousCat = SOUS_CATEGORIES[ad.subCategoryId ?? ""] ?? { type: "Autre" as TypeBien };
    let typeBien = sousCat.type;
    const titre = String(ad.title ?? "").trim();
    // sellers sometimes file a villa under "appartements" (and the reverse): the title wins
    if (typeBien !== "Autre") {
      const t = sansAccents(titre); // also reads titles written in decorative letters
      if (/\b(villa|maison)\b|فيلا|منزل/.test(t)) typeBien = "Villa";
      else if (/\b(appartement|studio|duplex|s\s?\+\s?\d)\b|شقة/.test(t)) typeBien = "Appartement";
    }
    const description = String(ad.description ?? "");
    const tx = transaction(params["Type de transaction"]);

    return {
      sourceUrl: url,
      sourceNom: nomSite(url),
      titre,
      transaction: tx,
      periode: sousCat.periode ?? (tx === "LOCATION" ? "MOIS" : "INCONNU"),
      prix: nombre(ad.price),
      surfaceM2: nombre(params["Superficie"]),
      chambres: nombre(params["Chambres"]),
      sallesDeBain: nombre(params["Salles de bains"]),
      typeBien: typeDepuisTitre(typeBien, titre),
      gouvernorat: ad.location?.governorate ?? null,
      delegation: ad.location?.delegation ?? null,
      meuble: meubleDepuisTexte(`${titre} ${description}`),
      description,
      imageUrl: Array.isArray(ad.images) && ad.images.length ? String(ad.images[0]) : null,
      publieLe: ad.publishedOn ?? null,
      retiree: Boolean(ad.sold || ad.deleted),
      lecture: "SITE_CONNU",
    } satisfies AnnonceNormalisee;
  },
};
