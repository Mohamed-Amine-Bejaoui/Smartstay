import type { AnnonceNormalisee, Eligibilite } from "@/domain/types";
import { sansAccents } from "@/providers/lecteurs/commun";
import { phrasesAlertes, trouverAlertes } from "./alertes";

// Same limits as the data the AI model was trained on (long-term rentals, TND per month).
export const LOYER_MIN = 250;
export const LOYER_MAX = 30_000;

// specific phrases only: "calme la nuit" or "ideal pour les vacances" must not refuse a yearly rental
const COURTE_DUREE = /courte duree|par nuit|\/ ?nuit|nuitee|par jour|\/ ?jour|location estivale|location saisonniere|location de vacances|ليلة/;
const VENTE = /\ba vendre\b|\bvente\b/;
// The title wins over the category chosen by the seller: some sites list land for sale among rented flats.
const TITRE_VENTE = /\ba vendre\b|\bvente\b|للبيع/;
const TITRE_LOCATION = /\blouer\b|\blocation\b|للكراء|للايجار/;
const TITRE_NON_HABITATION = /\bterrains?\b|\blocal (commercial|industriel)\b|\bbureaux?\b|\bentrepot\b|\bhangar\b|\bfonds? de commerce\b|\bsalon (marocain|complet)\b|\bjardins? d\W?enfants?\b|\bcreche\b|قطعة ارض|صالة مغربية/;
const TITRE_HABITATION = /\bappart|\bvillas?\b|\bmaisons?\b|\bstudios?\b|\bduplex\b|\btriplex\b|\bpenthouse\b|\betage\b|\bs ?(\+|plus) ?\d|دار|منزل|شقة|فيلا|استديو/;

// Let for the school year only (about September to June), not for the whole year.
const ANNEE_SCOLAIRE = /location\W*scolaire|(annee|rentree|periode|saison)\W*scolaire|jusqu\W*(a|au|en|fin)?\W*(la\W*)?(fin\W*)?(du\W*|de\W*)?(mois\W*(de\W*|d\W*)?)?(\d{1,2}\W*)?(mai|juin)\b|(سنة|السنة|الموسم) ?ال?دراسي/;
const TOUTE_ANNEE = /annuel|toute l\W?annee(?!\W*scolaire)|\ba l\W?annee(?!\W*scolaire)/;

/** True when the home is only let for the school year: the tenant must leave in summer. */
export function estAnneeScolaire(titre: string, description: string): boolean {
  const texte = sansAccents(`${titre} ${description}`);
  return ANNEE_SCOLAIRE.test(texte) && !TOUTE_ANNEE.test(texte);
}

const fmt = (n: number) => n.toLocaleString("fr-FR");

/**
 * Decides whether an ad is something the model can price: a long-term residential rental with a monthly price.
 * Anything else is refused with a clear reason instead of a misleading verdict.
 */
export function verifierEligibilite(a: AnnonceNormalisee): Eligibilite {
  const texte = sansAccents(`${a.titre} ${a.description}`);
  const titre = sansAccents(a.titre);

  if (a.retiree) {
    return { eligible: false, motif: "ANNONCE_RETIREE", message: "Cette annonce n'est plus disponible (louée ou supprimée)." };
  }
  if (
    a.transaction === "VENTE" ||
    (a.transaction === "INCONNU" && VENTE.test(texte)) ||
    (TITRE_VENTE.test(titre) && !TITRE_LOCATION.test(titre))
  ) {
    return {
      eligible: false,
      motif: "VENTE",
      message: `Cette annonce est une vente${a.prix ? ` (${fmt(a.prix)} DT)` : ""}. SmartStay évalue uniquement les locations longue durée.`,
    };
  }
  if (a.periode === "NUIT" || a.periode === "SEMAINE" || COURTE_DUREE.test(texte)) {
    return {
      eligible: false,
      motif: "COURTE_DUREE",
      message: "Cette annonce est une location courte durée (à la nuit, au jour ou saisonnière). SmartStay évalue uniquement les loyers mensuels.",
    };
  }
  if (a.typeBien === "Autre" || (TITRE_NON_HABITATION.test(titre) && !TITRE_HABITATION.test(titre))) {
    return {
      eligible: false,
      motif: "TYPE_NON_PRIS_EN_CHARGE",
      message: "Type de bien non pris en charge : SmartStay évalue les appartements, maisons et villas à usage d'habitation.",
    };
  }
  if (a.prix == null || a.prix <= 0) {
    return { eligible: false, motif: "PRIX_MANQUANT", message: "Le prix de cette annonce n'a pas pu être lu." };
  }
  if (a.prix < LOYER_MIN || a.prix > LOYER_MAX) {
    return {
      eligible: false,
      motif: "PRIX_INVRAISEMBLABLE",
      message: `Un loyer de ${fmt(a.prix)} DT par mois est hors de la plage habituelle (${fmt(LOYER_MIN)} à ${fmt(LOYER_MAX)} DT). Il s'agit souvent d'un prix à la nuit ou d'un prix de vente.`,
    };
  }

  const avertissements: string[] = [];
  if (estAnneeScolaire(a.titre, a.description)) {
    avertissements.push("Location pour l'année scolaire seulement : le logement n'est pas disponible l'été. Ces loyers sont souvent plus bas qu'à l'année.");
  }
  avertissements.push(...phrasesAlertes({ ...a, alertes: trouverAlertes(a) }));
  if (a.transaction === "INCONNU") avertissements.push("Le site n'indique pas clairement qu'il s'agit d'une location.");
  if (a.lecture === "GENERIQUE") avertissements.push("Site non reconnu : certaines informations ont pu être mal lues.");
  if (a.surfaceM2 == null) avertissements.push("Surface non indiquée : l'estimation est moins précise.");
  if (!a.gouvernorat && !a.delegation) avertissements.push("Localisation non indiquée : l'estimation est moins précise.");
  return { eligible: true, avertissements };
}
