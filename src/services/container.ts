import { depotFavoris, depotOffres, depotUtilisateurs } from "@/repositories/prisma";
import { fournisseurEstimationIA } from "@/providers/estimation";
import { fournisseurAnnoncesWeb as fournisseurAnnonces, verificateurWeb } from "@/providers/web";
import { dernieresAnnonces } from "@/providers/listes";
import { ServiceAnalyseLien } from "./analyse-lien";
import { ServiceAuthentification } from "./auth";
import { ServiceEvaluationOffres } from "./evaluation";
import { ServiceFavoris } from "./favoris";
import { ServiceOffres } from "./offres";
import { ServiceRechercheDirecte } from "./recherche-directe";

// Single place where implementations are chosen.

export const serviceAuth = new ServiceAuthentification(depotUtilisateurs);
export const serviceEvaluation = new ServiceEvaluationOffres(fournisseurEstimationIA);
export const serviceFavoris = new ServiceFavoris(depotFavoris);
export const serviceOffres = new ServiceOffres(depotOffres, fournisseurEstimationIA, verificateurWeb);
export const serviceAnalyseLien = new ServiceAnalyseLien(fournisseurAnnonces, serviceEvaluation, serviceOffres);
export const serviceRechercheDirecte = new ServiceRechercheDirecte(
  dernieresAnnonces, fournisseurAnnonces, serviceEvaluation, serviceOffres, depotOffres,
);
export { fournisseurAnnonces };
