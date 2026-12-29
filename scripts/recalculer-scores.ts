/**
 * Applies the current rules to every stored offer (run after changing the rules; no site is contacted).
 * Removes offers that are no longer accepted (sales, land...), and asks the AI for a new estimate of studios, of
 * offers without a surface and of offers whose furnished status was misread, so the AI service must be running.
 *
 *   npm run offres:recalculer
 */
import type { AnnonceNormalisee } from "@/domain/types";
import { prisma } from "@/lib/prisma";
import { chambresDepuisTitre, estStudio, meubleDepuisTexte, typeDepuisTitre } from "@/providers/lecteurs/commun";
import { trouverAlertes } from "@/services/alertes";
import { niveauDepuisNote, noteConfiance, pointsInformation, SITES_CONNUS } from "@/services/confiance";
import { serviceEvaluation } from "@/services/container";
import { estAnneeScolaire, verifierEligibilite } from "@/services/eligibilite";
import { estSuspecte } from "@/services/evaluation";
import { empreinte, offreDepuisAnalyse, scoreAffaire } from "@/services/offres";

async function main() {
  const bilan = { recalculees: 0, reestimees: 0, retirees: 0, scolaires: 0, suspectes: 0, alertes: 0 };
  for (const o of await prisma.offre.findMany()) {
    const meuble = meubleDepuisTexte(`${o.titre} ${o.description}`) ?? o.meuble; // the stored text may be cut
    const [delegation, gouvernorat] = [o.lieuAffiche.split(",")[0]?.trim() || null, o.lieuAffiche.split(",")[1]?.trim() ?? o.gouvernorat];
    const annonce: AnnonceNormalisee = {
      ...o, meuble, chambres: chambresDepuisTitre(o.titre, o.chambres), delegation, gouvernorat, transaction: "LOCATION", periode: "MOIS", lecture: SITES_CONNUS.has(o.sourceNom) ? "SITE_CONNU" : "GENERIQUE",
      typeBien: typeDepuisTitre(o.typeBien === "Villa" ? "Villa" : "Appartement", o.titre), publieLe: o.publieLe?.toISOString() ?? null, retiree: false,
    };
    const e = verifierEligibilite(annonce);
    if (!e.eligible) {
      await prisma.offre.delete({ where: { id: o.id } });
      console.log(`retirée (${e.motif}) : ${o.titre.slice(0, 70)}`);
      bilan.retirees++;
      continue;
    }
    if (annonce.chambres !== o.chambres || meuble !== o.meuble || annonce.typeBien !== o.typeBien || estStudio(annonce) || o.surfaceM2 == null) {
      const r = await serviceEvaluation.analyser(annonce);
      if (r.statut !== "EVALUEE") throw new Error(`service IA indisponible (${r.message})`);
      const { lieuAffiche: _, description: __, ...champs } = offreDepuisAnalyse(r);
      await prisma.offre.update({ where: { id: o.id }, data: { ...champs, retiree: o.retiree } });
      bilan.reestimees++;
      if (champs.scolaire) bilan.scolaires++;
      if (champs.suspecte) bilan.suspectes++;
      if (champs.alertes) bilan.alertes++;
      continue;
    }
    const entree = { ...o, siteConnu: SITES_CONNUS.has(o.sourceNom) };
    const suspecte = estSuspecte(o.prix, { bas: o.estimationBas });
    const alertes = trouverAlertes(o);
    const scolaire = estAnneeScolaire(o.titre, o.description);
    await prisma.offre.update({
      where: { id: o.id },
      data: {
        confiance: niveauDepuisNote(noteConfiance(entree)), suspecte, scolaire, alertes, empreinte: empreinte(o.description),
        scoreAffaire: scoreAffaire(o.ecart, pointsInformation(entree), suspecte),
      },
    });
    bilan.recalculees++;
    if (scolaire) bilan.scolaires++;
    if (suspecte) bilan.suspectes++;
    if (alertes) bilan.alertes++;
  }
  console.log(bilan);
}

main()
  .catch((e) => {
    console.error("ERREUR", (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
