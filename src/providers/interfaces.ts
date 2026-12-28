import type { AnnonceNormalisee, EstimationLoyer } from "@/domain/types";

/** Reads one ad page of a given site into the common shape. */
export interface LecteurAnnonce {
  /** True when this reader knows the site of `url`. */
  accepte(url: URL): boolean;
  lire(url: string, html: string): AnnonceNormalisee;
  /** Only the price, much faster than reading the whole ad (used to check that an offer is still online). */
  lirePrix?(html: string): number | null;
}

export interface FournisseurAnnonces {
  extraireAnnonce(url: string): Promise<AnnonceNormalisee>;
}

/** Monthly rent estimate from the SmartStay AI model. Throws EstimationIndisponible when the model cannot answer. */
export interface FournisseurEstimationLoyer {
  estimer(annonce: AnnonceNormalisee): Promise<EstimationLoyer>;
}

export class EstimationIndisponible extends Error {}

/** The ad page no longer exists: rented or deleted. */
export class AnnonceRetiree extends Error {}

/** INCONNU: the site did not answer, so nothing can be concluded. */
export type EtatEnLigne = { etat: "EN_LIGNE"; prix: number | null } | { etat: "RETIREE" } | { etat: "INCONNU" };

export interface VerificateurEnLigne {
  verifier(url: string): Promise<EtatEnLigne>;
}
