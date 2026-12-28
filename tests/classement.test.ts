// Verdict and "best deal" ranking rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { EstimationLoyer } from "@/domain/types";
import { estSuspecte, positionPrix } from "@/services/evaluation";
import { scoreAffaire } from "@/services/offres";
import { niveauDepuisNote, noteConfiance, pointsInformation } from "@/services/confiance";

const e: EstimationLoyer = {
  estimation: 1000, bas: 700, haut: 1600, couverture: 0.8, quartier: "Ariana | ennasr", annoncesQuartier: 100, avertissements: [],
};

test("verdict follows the model's range", () => {
  assert.equal(positionPrix(650, e), "EN_DESSOUS_MARCHE");
  assert.equal(positionPrix(700, e), "DANS_MARCHE");
  assert.equal(positionPrix(1600, e), "DANS_MARCHE");
  assert.equal(positionPrix(1700, e), "AU_DESSUS_MARCHE");
});

test("cheaper than the estimate scores higher, and reliability matters", () => {
  assert.ok(scoreAffaire(-0.2, 90, false) > scoreAffaire(-0.1, 90, false));
  assert.ok(scoreAffaire(-0.2, 90, false) > scoreAffaire(-0.2, 40, false));
  assert.ok(scoreAffaire(0.1, 90, false) < 0);
});

test("reliability out of 100 and its colour level", () => {
  const complet = { annoncesQuartier: 98, surfaceM2: 100, chambres: 2, sallesDeBain: 1, siteConnu: true };
  assert.equal(pointsInformation(complet), 100);
  assert.equal(noteConfiance(complet), 73); // never 100: no estimate is certain
  assert.equal(niveauDepuisNote(noteConfiance(complet)), "ELEVE");
  const sansSurface = { ...complet, surfaceM2: null };
  assert.equal(noteConfiance(sansSurface), 67);
  assert.equal(niveauDepuisNote(67), "MOYEN");
  assert.equal(noteConfiance({ ...sansSurface, annoncesQuartier: 0 }), 58);
  assert.equal(niveauDepuisNote(58), "FAIBLE");
});

test("prices far below the range are suspicious and never ranked first", () => {
  assert.equal(estSuspecte(500, e), true); // < 0.75 x 700
  assert.equal(estSuspecte(600, e), false);
  assert.ok(scoreAffaire(-0.5, 100, true) < scoreAffaire(0.3, 10, false));
});
