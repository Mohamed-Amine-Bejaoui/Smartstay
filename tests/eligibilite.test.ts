// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AnnonceNormalisee } from "@/domain/types";
import { estAnneeScolaire, verifierEligibilite } from "@/services/eligibilite";

const location = (x: Partial<AnnonceNormalisee> = {}): AnnonceNormalisee => ({
  sourceUrl: "https://www.tayara.tn/item/1/",
  sourceNom: "tayara.tn",
  titre: "Appartement S+2 à louer",
  transaction: "LOCATION",
  periode: "MOIS",
  prix: 1200,
  surfaceM2: 100,
  chambres: 2,
  sallesDeBain: 1,
  typeBien: "Appartement",
  gouvernorat: "Ariana",
  delegation: "Ennasr",
  meuble: false,
  imageUrl: null,
  publieLe: null,
  retiree: false,
  description: "Bel appartement au 2e étage, calme la nuit, idéal pour les vacances scolaires des enfants",
  lecture: "SITE_CONNU",
  ...x,
});

const motif = (a: AnnonceNormalisee) => {
  const e = verifierEligibilite(a);
  return e.eligible ? "OK" : e.motif;
};

test("a normal monthly rental is accepted without warnings", () => {
  const e = verifierEligibilite(location());
  assert.equal(e.eligible, true);
  assert.deepEqual(e.eligible && e.avertissements, []);
});

test("sales are refused (the Kelibia ad: 158,000 DT)", () => {
  assert.equal(motif(location({ transaction: "VENTE", prix: 158_000 })), "VENTE");
  assert.equal(motif(location({ transaction: "INCONNU", titre: "Appartement à vendre" })), "VENTE");
});

test("short-term rentals are refused", () => {
  assert.equal(motif(location({ periode: "NUIT" })), "COURTE_DUREE");
  assert.equal(motif(location({ description: "Studio meublé 80 DT par nuit" })), "COURTE_DUREE");
  assert.equal(motif(location({ description: "Location estivale juillet-août" })), "COURTE_DUREE");
  assert.equal(motif(location({ titre: "Appartement - 120 DT/nuit" })), "COURTE_DUREE");
});

test("everyday words do not trigger a short-term refusal", () => {
  assert.equal(motif(location({ description: "Quartier calme la nuit, proche plage, idéal vacances et séjour en famille" })), "OK");
});

test("offices, shops and land are refused", () => {
  assert.equal(motif(location({ typeBien: "Autre" })), "TYPE_NON_PRIS_EN_CHARGE");
});

test("missing or implausible prices are refused", () => {
  assert.equal(motif(location({ prix: null })), "PRIX_MANQUANT");
  assert.equal(motif(location({ prix: 0 })), "PRIX_MANQUANT");
  assert.equal(motif(location({ prix: 90 })), "PRIX_INVRAISEMBLABLE"); // a nightly price
  assert.equal(motif(location({ prix: 450_000 })), "PRIX_INVRAISEMBLABLE"); // a sale price
});

test("uncertain readings are accepted with warnings", () => {
  const e = verifierEligibilite(location({ transaction: "INCONNU", lecture: "GENERIQUE", surfaceM2: null }));
  assert.equal(e.eligible, true);
  assert.equal(e.eligible && e.avertissements.length, 3);
});

test("land and sales listed among rentals are refused from their title", () => {
  assert.equal(motif(location({ titre: "Terrain à vendre situé à Basbassia", prix: 350 })), "VENTE");
  assert.equal(motif(location({ titre: "Terrain agricole 2000 m²" })), "TYPE_NON_PRIS_EN_CHARGE");
  assert.equal(motif(location({ titre: "صالة مغربية", prix: 450 })), "TYPE_NON_PRIS_EN_CHARGE"); // furniture
  assert.equal(motif(location({ titre: "S+2 avec salon marocain" })), "OK");
  assert.equal(motif(location({ titre: "Local commercial à louer" })), "TYPE_NON_PRIS_EN_CHARGE");
  assert.equal(motif(location({ titre: "Appartement à vendre ou à louer" })), "OK");
  assert.equal(motif(location({ titre: "Villa avec grand terrain à louer" })), "OK");
});

test("school-year-only rentals are recognised, yearly ones are not", () => {
  for (const d of ["‼️#𝑳𝒐𝒄𝒂𝒕𝒊𝒐𝒏 𝒔𝒄𝒐𝒍𝒂𝒊𝒓𝒆 #", "Location jusqu’à juin", "disponible du 31 janvier jusqua 30 juin", "à louer pour l'année scolaire"])
    assert.equal(estAnneeScolaire("S+2 à Mahdia", d), true, d);
  for (const d of ["location annuelle ou scolaire", "proche des établissements scolaires", "Location à l'année"])
    assert.equal(estAnneeScolaire("S+2 à Mahdia", d), false, d);
});
