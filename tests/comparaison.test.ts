import { test } from "node:test";
import assert from "node:assert/strict";
import type { OffreNotee } from "@/domain/types";
import { equipements, lireIds, meilleureValeur, plusAvantageuse } from "@/lib/comparaison";

const o = (id: string, x: Partial<OffreNotee> = {}) =>
  ({ id, titre: "Appartement", description: "", prix: 800, surfaceM2: 80, scoreAffaire: 0.1, suspecte: false, scolaire: false, retiree: false, alertes: "", ...x }) as OffreNotee;

test("amenities: mentioned, denied or not stated", () => {
  const lu = (description: string) => Object.fromEntries(equipements(o("a", { description })).map((e) => [e.nom, e.present]));
  const a = lu("3ème étage sans ascenseur, climatisé, balcon, place de parking, chauffe-eau, aux Jardins de Carthage");
  assert.equal(a["Ascenseur"], false);
  assert.equal(a["Climatisation"], true);
  assert.equal(a["Balcon ou terrasse"], true);
  assert.equal(a["Parking ou garage"], true);
  assert.equal(a["Chauffage"], null); // a water heater is not heating
  assert.equal(a["Jardin"], null); // the neighbourhood, not a garden
  assert.equal(lu("chauffage central et jardin")["Chauffage"], true);
  assert.equal(lu("bien chauffé")["Chauffage"], true);
});

test("the recommended offer is online, credible and cheaper than usual", () => {
  assert.equal(plusAvantageuse([o("a"), o("b", { scoreAffaire: 0.3 })])?.id, "b");
  assert.equal(plusAvantageuse([o("a"), o("c", { scoreAffaire: 0.05 }), o("b", { scoreAffaire: 0.3, retiree: true })])?.id, "a");
  assert.equal(plusAvantageuse([o("a"), o("b", { scolaire: true })]), null);
  assert.equal(plusAvantageuse([o("a", { scoreAffaire: -0.1 }), o("b", { scoreAffaire: -0.2 })]), null);
});

test("best value: ties and missing values are not highlighted", () => {
  assert.equal(meilleureValeur([o("a", { prix: 700 }), o("b")], (x) => x.prix, "min"), "a");
  assert.equal(meilleureValeur([o("a"), o("b")], (x) => x.prix, "min"), null);
  assert.equal(meilleureValeur([o("a"), o("b", { surfaceM2: null })], (x) => x.surfaceM2, "max"), null);
});

test("page address: at most 4 distinct valid ids", () => {
  const id = (n: number) => `0000000${n}`;
  assert.deepEqual(lireIds([1, 1, 2, 3, 4, 5].map(id).join(",")), [1, 2, 3, 4].map(id));
  assert.deepEqual(lireIds("<script>,';drop"), []);
  assert.deepEqual(lireIds(undefined), []);
});
