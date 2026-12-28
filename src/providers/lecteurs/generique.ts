import * as cheerio from "cheerio";
import type { AnnonceNormalisee, Periode, Transaction, TypeBien } from "@/domain/types";
import type { LecteurAnnonce } from "../interfaces";
import { jsonLd, meubleDepuisTexte, nombre, nomSite, sansAccents } from "./commun";

/** Best-effort reader for sites without a dedicated reader. Everything it cannot confirm stays INCONNU / null. */
export const lecteurGenerique: LecteurAnnonce = {
  accepte: () => true,

  lire(url, html) {
    const $ = cheerio.load(html);
    const ld =
      jsonLd($).find((x) => /RealEstateListing|Accommodation|Apartment|House|Residence|Offer|Product/.test(String(x?.["@type"]))) ?? {};
    const meta = (p: string) => $(`meta[property="${p}"]`).attr("content") ?? $(`meta[name="${p}"]`).attr("content");
    const offre = Array.isArray(ld.offers) ? ld.offers[0] ?? {} : ld.offers ?? {};
    const bien = offre.itemOffered ?? ld;

    const titre = String(ld.name ?? meta("og:title") ?? $("title").text()).trim();
    const description = String(ld.description ?? meta("og:description") ?? meta("description") ?? "");
    const texte = sansAccents(`${titre} ${description}`);

    const tx: Transaction = /a louer|location|for rent|lease/.test(texte) ? "LOCATION"
      : /a vendre|\bvente\b|for sale/.test(texte) ? "VENTE" : "INCONNU";
    const periode: Periode = /par nuit|\/ ?nuit|nuitee|per night|par jour/.test(texte) ? "NUIT"
      : /par mois|\/ ?mois|mensuel|per month/.test(texte) ? "MOIS" : "INCONNU";
    const typeBien: TypeBien = /villa|maison|house/.test(texte) ? "Villa"
      : /appartement|studio|duplex|apartment|\bs ?\+ ?\d/.test(texte) ? "Appartement" : "Autre";

    return {
      sourceUrl: url,
      sourceNom: nomSite(url),
      titre,
      transaction: tx,
      periode,
      prix: nombre(offre.price ?? ld.priceRange),
      surfaceM2: nombre(bien.floorSize?.value),
      chambres: nombre(bien.numberOfBedrooms ?? bien.numberOfRooms),
      sallesDeBain: nombre(bien.numberOfBathroomsTotal),
      typeBien,
      gouvernorat: bien.address?.addressRegion ?? bien.address?.addressLocality ?? null,
      delegation: bien.address?.addressLocality ?? null,
      meuble: meubleDepuisTexte(`${titre} ${description}`),
      description,
      imageUrl: meta("og:image") ?? null,
      publieLe: ld.datePosted ?? null,
      retiree: false,
      lecture: "GENERIQUE",
    } satisfies AnnonceNormalisee;
  },
};
