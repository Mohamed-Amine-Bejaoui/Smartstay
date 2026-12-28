import type {
  AnnonceNormalisee,
  EstimationLoyer,
  EvaluationOffre,
  PositionPrix,
  ResultatAnalyse,
} from "@/domain/types";
import { EstimationIndisponible, type FournisseurEstimationLoyer } from "@/providers/interfaces";
import { niveauDepuisNote, noteConfiance, raisonConfiance, type EntreeConfiance } from "./confiance";
import { estAnneeScolaire, verifierEligibilite } from "./eligibilite";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

/** Position of the asked price relative to the model's 80 % range. */
export function positionPrix(prix: number, e: Pick<EstimationLoyer, "bas" | "haut">): PositionPrix {
  if (prix < e.bas) return "EN_DESSOUS_MARCHE";
  if (prix > e.haut) return "AU_DESSUS_MARCHE";
  return "DANS_MARCHE";
}

/**
 * An offer this far below the bottom of the model's range is more likely a mistake (wrong price, sale, nightly
 * price) or a scam than a real bargain: it is flagged, and kept out of the rankings.
 */
export const estSuspecte = (prix: number, e: Pick<EstimationLoyer, "bas">) => prix < e.bas * 0.75;

export const entreeConfiance = (a: AnnonceNormalisee, e: EstimationLoyer): EntreeConfiance => ({
  annoncesQuartier: e.annoncesQuartier,
  surfaceM2: a.surfaceM2,
  chambres: a.chambres,
  sallesDeBain: a.sallesDeBain,
  siteConnu: a.lecture === "SITE_CONNU",
});

export class ServiceEvaluationOffres {
  constructor(private estimateur: FournisseurEstimationLoyer) {}

  async analyser(annonce: AnnonceNormalisee): Promise<ResultatAnalyse> {
    const eligibilite = verifierEligibilite(annonce);
    if (!eligibilite.eligible) {
      return { statut: "REFUSEE", annonce, motif: eligibilite.motif, message: eligibilite.message };
    }

    let estimation: EstimationLoyer;
    try {
      estimation = await this.estimateur.estimer(annonce);
    } catch (e) {
      // never show an invented number when the model cannot answer
      const message = e instanceof EstimationIndisponible ? e.message : "Erreur inattendue du service d'estimation.";
      return { statut: "INDISPONIBLE", annonce, message: `Estimation indisponible pour le moment. ${message}` };
    }

    const prix = annonce.prix!; // checked by verifierEligibilite
    const ecart = (prix - estimation.estimation) / estimation.estimation;
    const position = positionPrix(prix, estimation);
    const pct = Math.abs(Math.round(ecart * 100));
    const comparaison = pct < 3 ? "au même niveau que" : `${pct} % ${ecart > 0 ? "plus cher" : "moins cher"} que`;
    const entree = entreeConfiance(annonce, estimation);
    const note = noteConfiance(entree);
    const suspecte = estSuspecte(prix, estimation);
    const evaluation: EvaluationOffre = {
      suspecte,
      scolaire: estAnneeScolaire(annonce.titre, annonce.description),
      positionPrix: position,
      estimation,
      ecart,
      niveauConfiance: niveauDepuisNote(note),
      noteConfiance: note,
      raisonConfiance: raisonConfiance(entree),
      explication:
        (suspecte
          ? "Ce prix est beaucoup trop bas pour être une simple bonne affaire : erreur de prix, vente, prix à la nuit ou arnaque possible. Ne versez aucun argent avant d'avoir visité. "
          : "") +
        `Ce logement est proposé à ${fmt(prix)} DT par mois, ${comparaison} le prix habituel pour un logement ` +
        `comparable (${fmt(estimation.estimation)} DT). ${Math.round(estimation.couverture * 10)} logements comparables ` +
        `sur 10 se louent entre ${fmt(estimation.bas)} et ${fmt(estimation.haut)} DT.`,
      avertissements: [...eligibilite.avertissements, ...estimation.avertissements.map(traduireAvertissement)],
    };
    return { statut: "EVALUEE", annonce, evaluation };
  }
}

/** The model's warnings are in English; show them in French. */
function traduireAvertissement(w: string): string {
  if (w.startsWith("no surface")) return "Surface non indiquée : la surface est le premier facteur du prix.";
  if (w.startsWith("neighbourhood not in training")) return "Quartier peu connu du modèle : l'estimation s'appuie sur le gouvernorat.";
  if (w.startsWith("only ")) return "Peu d'annonces de référence dans ce quartier : estimation à prendre avec prudence.";
  if (w.startsWith("luxury villa")) return "Villa haut de gamme : les loyers de ce segment varient beaucoup.";
  if (w.startsWith("could not find the governorate")) return "Gouvernorat non reconnu : l'estimation est moins précise.";
  return w;
}
