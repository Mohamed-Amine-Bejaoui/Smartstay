import { sansAccents } from "@/providers/lecteurs/commun";

/**
 * Things in the ad's own text that a cheap price may hide. Stored as short codes ("SOUS_SOL;PRIX:1850;SURFACE:169").
 * Nearly every "sous-sol" is a parking place: only the home itself being in a basement counts.
 */
const SOUS_SOL = /\b(studio|appartement|appart|appt|logement|s ?\+ ?\d)(?: (?:s ?\+ ?\d|meublee?|vide|neuf|situee?|a louer|en location))* (?:au |en )?(?:sous|demi)[ -]?sol\b/;
const MONTANT = /(?<![\d.,+])(\d{1,2}[ .,]\d{3}|\d{3,5})(?:[.,]0{2,3})? ?(?:dt\b|tnd\b|dinars?\b|d\b|دينار)/g;
/** Amounts that are not the rent of the home as advertised. */
const AUTRE_MONTANT = /caution|garantie|commission|honoraire|frais|syndic|avance|meublee? (a |: ?)?$|ancien prix|au lieu de|vente/;
const SURFACE_TITRE = /(\d{2,4}) ?(?:m2\b|m²)/g;
const AUTRE_SURFACE = /(terrasse|jardin|balcon|terrain)\D*$/;

const ECART_PRIX = 1.05;
const ECART_SURFACE = 0.12;

interface Texte { titre: string; description: string; prix: number | null; surfaceM2: number | null; typeBien: string }

export function trouverAlertes(a: Texte): string {
  const texte = sansAccents(`${a.titre} . ${a.description}`).replace(/\s+/g, " ");
  const alertes: string[] = [];
  if (a.typeBien !== "Villa" && SOUS_SOL.test(texte)) alertes.push("SOUS_SOL");

  if (a.prix) {
    const prix = a.prix;
    const montants = [...texte.matchAll(MONTANT)].map((m) => ({ n: Number(m[1]!.replace(/[ .,]/g, "")), avant: texte.slice(Math.max(0, m.index - 35), m.index) }));
    const loyers = montants.filter((m) => !AUTRE_MONTANT.test(m.avant)).map((m) => m.n);
    const memePrix = montants.some(({ n }) => Math.abs(n - prix) <= prix * (ECART_PRIX - 1));
    const plusChers = loyers.filter((n) => n > prix * ECART_PRIX && n <= prix * 2); // above: a sale price or a deposit
    if (!memePrix && plusChers.length) alertes.push(`PRIX:${Math.min(...plusChers)}`);
  }

  if (a.surfaceM2) {
    const titre = a.titre.toLowerCase();
    const surface = a.surfaceM2;
    const surfaces = [...titre.matchAll(SURFACE_TITRE)].filter((m) => !AUTRE_SURFACE.test(titre.slice(0, m.index))).map((m) => Number(m[1]));
    if (surfaces.length && surfaces.every((n) => Math.abs(n - surface) > surface * ECART_SURFACE)) alertes.push(`SURFACE:${surfaces[0]}`);
  }
  return alertes.join(";");
}

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

/** The warnings to show, in plain words. The price may have been corrected by the owner since the ad was read. */
export function phrasesAlertes(o: { alertes: string; prix: number | null; surfaceM2: number | null }): string[] {
  return o.alertes.split(";").flatMap((code) => {
    const [type, valeur] = code.split(":");
    const n = Number(valeur);
    if (type === "SOUS_SOL") return ["Logement en sous-sol : vérifiez la lumière et l'humidité à la visite."];
    if (type === "PRIX" && o.prix && n > o.prix * ECART_PRIX) return [`Le texte de l'annonce parle de ${fmt(n)} DT, pas de ${fmt(o.prix)} DT : demandez le vrai prix.`];
    if (type === "SURFACE" && o.surfaceM2) return [`Le titre dit ${fmt(n)} m², la fiche dit ${fmt(o.surfaceM2)} m² : demandez la vraie surface.`];
    return [];
  });
}
