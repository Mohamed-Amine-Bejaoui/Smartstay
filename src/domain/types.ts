// SmartStay evaluates LONG-TERM residential rentals, priced PER MONTH (TND).

export type Transaction = "LOCATION" | "VENTE" | "INCONNU";
export type Periode = "MOIS" | "NUIT" | "SEMAINE" | "INCONNU";
export type TypeBien = "Appartement" | "Villa" | "Autre";

/** An ad read from any site, converted to one common shape. */
export interface AnnonceNormalisee {
  sourceUrl: string;
  sourceNom: string;
  titre: string;
  transaction: Transaction;
  periode: Periode;
  /** Advertised price in TND (per `periode`), null when the page shows none. */
  prix: number | null;
  surfaceM2: number | null;
  chambres: number | null;
  sallesDeBain: number | null;
  typeBien: TypeBien;
  /** Governorate (e.g. "Ariana"), or the locality when the site gives no governorate (e.g. "La Marsa"). */
  gouvernorat: string | null;
  /** Delegation or neighbourhood (e.g. "Ennasr"). */
  delegation: string | null;
  meuble: boolean | null;
  description: string;
  /** Main photo of the ad (hosted by the source site), if any. */
  imageUrl: string | null;
  /** Publication date (ISO), if the site shows it. */
  publieLe: string | null;
  /** True when the site marks the ad as rented/sold or deleted. */
  retiree: boolean;
  /** SITE_CONNU: dedicated reader (Tayara, Mubawab). GENERIQUE: best-effort reading of an unknown site. */
  lecture: "SITE_CONNU" | "GENERIQUE";
}

export type MotifRefus =
  | "VENTE"
  | "ANNONCE_RETIREE"
  | "COURTE_DUREE"
  | "TYPE_NON_PRIS_EN_CHARGE"
  | "PRIX_MANQUANT"
  | "PRIX_INVRAISEMBLABLE";

export type Eligibilite =
  | { eligible: true; avertissements: string[] }
  | { eligible: false; motif: MotifRefus; message: string };

/** Monthly rent estimate returned by the SmartStay AI model. */
export interface EstimationLoyer {
  estimation: number;
  bas: number;
  haut: number;
  /** Share of real rents expected inside [bas, haut], e.g. 0.8. */
  couverture: number;
  quartier: string;
  annoncesQuartier: number;
  avertissements: string[];
}

export type PositionPrix = "EN_DESSOUS_MARCHE" | "DANS_MARCHE" | "AU_DESSUS_MARCHE" | "DONNEES_INSUFFISANTES";
export type NiveauConfiance = "FAIBLE" | "MOYEN" | "ELEVE";

export interface EvaluationOffre {
  positionPrix: PositionPrix;
  estimation: EstimationLoyer;
  /** (asked price - estimate) / estimate, e.g. 0.12 = 12 % above the estimate. */
  ecart: number;
  niveauConfiance: NiveauConfiance;
  /** The price is too low to be credible (wrong price, sale, nightly price or scam): never shown as a good deal. */
  suspecte: boolean;
  /** Let for the school year only: cannot be called a good deal compared with yearly rents. */
  scolaire: boolean;
  /** Measured chance (out of 100) that the estimate is within 30 % of the real rent. */
  noteConfiance: number;
  /** One-sentence reason for that reliability, for users. */
  raisonConfiance: string;
  explication: string;
  avertissements: string[];
}

export type ResultatAnalyse =
  | { statut: "EVALUEE"; annonce: AnnonceNormalisee; evaluation: EvaluationOffre }
  | { statut: "REFUSEE"; annonce: AnnonceNormalisee; motif: MotifRefus; message: string }
  | { statut: "INDISPONIBLE"; annonce: AnnonceNormalisee; message: string };

/** What the user is looking for (all fields optional). */
export interface CriteresRecherche {
  gouvernorat?: string;
  quartier?: string;
  typeBien?: "Appartement" | "Villa";
  budgetMax?: number;
  chambresMin?: number;
  surfaceMin?: number;
  meuble?: boolean;
}

/** Usual rent for a search. */
export type PrixHabituel =
  /** Asked rents of similar ads online now. [bas, haut]: 8 ads out of 10 when there are at least 10, else all of them. */
  | { source: "ANNONCES"; prix: number; bas: number; haut: number; annonces: number }
  | { source: "IA"; prix: number; bas: number; haut: number }
  | { source: "LIEU_INCONNU" };

/** A collected offer with its AI rating (as stored). */
export interface OffreNotee {
  id: string;
  sourceUrl: string;
  sourceNom: string;
  titre: string;
  prix: number;
  surfaceM2: number | null;
  chambres: number | null;
  sallesDeBain: number | null;
  typeBien: string;
  gouvernorat: string;
  quartier: string;
  lieuAffiche: string;
  meuble: boolean | null;
  imageUrl: string | null;
  description: string;
  publieLe: Date | null;
  estimation: number;
  estimationBas: number;
  estimationHaut: number;
  annoncesQuartier: number;
  ecart: number;
  positionPrix: string;
  confiance: string;
  suspecte: boolean;
  /** Let for the school year only: kept out of the rankings. */
  scolaire: boolean;
  /** No longer online (rented or deleted): kept out of the rankings. */
  retiree: boolean;
  /** Warnings found in the ad's text, as codes (see services/alertes.ts); "" = none. */
  alertes: string;
  /** Start of the ad's text, to recognise the same home posted twice. */
  empreinte: string;
  scoreAffaire: number;
  vuLe: Date;
}
