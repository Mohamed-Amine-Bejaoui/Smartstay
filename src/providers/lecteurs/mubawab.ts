import * as cheerio from "cheerio";
import type { AnnonceNormalisee, Periode, Transaction, TypeBien } from "@/domain/types";
import type { LecteurAnnonce } from "../interfaces";
import { jsonLd, meubleDepuisTexte, nombre, nomSite, sansAccents, typeDepuisTitre } from "./commun";

const PERIODES: Record<string, Periode> = { MON: "MOIS", DAY: "NUIT", WEE: "SEMAINE" };

export const lecteurMubawab: LecteurAnnonce = {
  accepte: (url) => /(^|\.)mubawab\.tn$/i.test(url.hostname),

  lirePrix(html) {
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      if (!m[1]!.includes("RealEstateListing")) continue;
      const data = JSON.parse(m[1]!);
      const ld = (Array.isArray(data) ? data : data["@graph"] ?? [data]).find((x: any) => x?.["@type"] === "RealEstateListing");
      if (ld) return nombre(ld.offers?.price);
    }
    throw new Error("Annonce Mubawab illisible ou retirée");
  },

  lire(url, html) {
    const $ = cheerio.load(html);
    const ld = jsonLd($).find((x) => x?.["@type"] === "RealEstateListing");
    if (!ld) throw new Error("Annonce Mubawab illisible ou retirée");
    const offre = ld.offers ?? {};
    const bien = offre.itemOffered ?? {};

    const fonction = String(offre.businessFunction ?? "");
    const tx: Transaction = /LeaseOut/i.test(fonction) ? "LOCATION" : /Sell/i.test(fonction) ? "VENTE" : "INCONNU";
    const unite = String(offre.priceSpecification?.unitCode ?? "");
    const periode: Periode = PERIODES[unite] ?? (tx === "LOCATION" ? "MOIS" : "INCONNU");

    // "Type de bien" label shown on the page is more reliable than the JSON-LD @type
    let libelle = "";
    $(".adMainFeatureContent").each((_, el) => {
      const t = $(el).text().replace(/\s+/g, " ").trim();
      if (t.startsWith("Type de bien")) libelle = sansAccents(t.replace("Type de bien", ""));
    });
    let typeBien: TypeBien = /Apartment|Residence/.test(String(bien["@type"])) ? "Appartement"
      : /House|SingleFamilyResidence/.test(String(bien["@type"])) ? "Villa" : "Autre";
    if (/villa|maison/.test(libelle)) typeBien = "Villa";
    else if (/appartement|studio|duplex|penthouse|riad/.test(libelle)) typeBien = "Appartement";
    else if (/bureau|local|terrain|commerce|chambre|depot|hangar/.test(libelle)) typeBien = "Autre";

    // detail lines such as "120 m²", "3 Chambres", "2 Salles de bains"
    const details: Record<string, number | null> = {};
    $(".adDetailFeature").each((_, el) => {
      const t = sansAccents($(el).text().replace(/\s+/g, " "));
      if (/m²|m2/.test(t) && !/jardin|terrasse|balcon|garage/.test(t)) details.surface = nombre(t);
      else if (t.includes("chambre")) details.chambres = nombre(t);
      else if (t.includes("salle")) details.sdb = nombre(t);
    });

    const titre = String(ld.name ?? "").trim();
    const description = String(ld.description ?? "");
    return {
      sourceUrl: url,
      sourceNom: nomSite(url),
      titre,
      transaction: tx,
      periode,
      prix: nombre(offre.price),
      surfaceM2: details.surface ?? nombre(bien.floorSize?.value),
      chambres: details.chambres ?? nombre(bien.numberOfBedrooms),
      sallesDeBain: details.sdb ?? nombre(bien.numberOfBathroomsTotal),
      typeBien: typeDepuisTitre(typeBien, titre),
      gouvernorat: bien.address?.addressLocality ?? null, // locality such as "La Marsa"; the model maps it to Tunis
      delegation: bien.containedInPlace?.name ?? null,
      meuble: meubleDepuisTexte(`${titre} ${description}`),
      description,
      imageUrl: $('meta[property="og:image"]').attr("content") ?? null,
      publieLe: ld.datePosted ?? null,
      retiree: false,
      lecture: "SITE_CONNU",
    } satisfies AnnonceNormalisee;
  },
};
