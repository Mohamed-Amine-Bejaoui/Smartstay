// What people type in "Quartier" must find the offers, whatever the spelling.
import { test } from "node:test";
import assert from "node:assert/strict";
import { trouverGouvernorat, trouverLieux, type Lieu } from "@/lib/lieux";
import { lireSuite } from "@/lib/suite";

const L = (gouvernorat: string, quartier: string, lieuAffiche: string): Lieu => ({ gouvernorat, quartier, lieuAffiche });
const LIEUX = [
  L("Sousse", "khezama", "Khzema, Sousse"), L("Sousse", "hammam sousse", "Hammam Sousse, Sousse"), L("Sousse", "sousse", "Sousse Ville, Sousse"),
  L("Ariana", "ennasr", "Ennasr, Ariana"), L("Ariana", "cite ennasr 2", "Cité Ennasr 2, Ariana"), L("Ariana", "charguia 1", "La Charguia 1, Ariana"),
  L("Tunis", "lac 1", "Les Berges Du Lac 1, Tunis"), L("Tunis", "lac 2", "Lac 2, Tunis"), L("Tunis", "la marsa", "La Marsa, Tunis"),
  L("Sfax", "sfax", "Sfax Ville, Sfax"), L("Sfax", "route soukra", "Route Soukra, Sfax"), L("Ben Arous", "bou mhel", "Boumhel, Ben Arous"),
];
const chercher = (s: string) => trouverLieux(s, LIEUX).map((l) => l.quartier);

test("every usual spelling finds the neighbourhood", () => {
  for (const s of ["Khzema", "khezama", "KHZEMA"]) assert.deepEqual(chercher(s), ["khezama"], s);
  for (const s of ["Ennasr", "El Nasr", "nasr"]) assert.deepEqual(chercher(s), ["ennasr", "cite ennasr 2"], s);
  for (const s of ["La Marsa", "lamarsa", "Marsa", "mersa"]) assert.deepEqual(chercher(s), ["la marsa"], s);
  for (const s of ["Boumhel", "Bou Mhel"]) assert.deepEqual(chercher(s), ["bou mhel"], s);
  assert.deepEqual(chercher("Sfax Ville"), ["sfax"]);
  assert.deepEqual(chercher("route sokra"), ["route soukra"]);
});

test("a city does not find the road of the same name elsewhere", () => {
  const avec = [...LIEUX, L("Sfax", "route de gabes", "Route de GABES, Sfax"), L("Sfax", "route manzel chaker", "Route MANZEL CHAKER, Sfax")];
  const q = (s: string) => trouverLieux(s, avec).map((l) => l.quartier);
  assert.deepEqual(q("Gabès"), []);
  assert.deepEqual(q("route de gabes"), ["route de gabes"]);
  assert.deepEqual(q("manzel chaker"), ["route manzel chaker"]);
  assert.equal(trouverGouvernorat("gabès"), "Gabes");
  assert.equal(trouverGouvernorat("Manouba"), "La Manouba");
  assert.equal(trouverGouvernorat("La Marsa"), undefined);
});

test("numbers matter, and 'lac' is not found inside 'La Charguia'", () => {
  assert.deepEqual(chercher("Les Berges du Lac"), ["lac 1", "lac 2"]);
  assert.deepEqual(chercher("Lac 2"), ["lac 2"]);
});

test("a governorate typed as a neighbourhood means the whole governorate; unknown places find nothing", () => {
  assert.equal(chercher("Sousse").length, 3);
  assert.deepEqual(chercher("Paris"), []);
  assert.deepEqual(chercher("??"), []);
});

test("after login, only our own pages can be opened", () => {
  assert.equal(lireSuite("/analyze?url=https%3A%2F%2Fwww.tayara.tn%2F"), "/analyze?url=https%3A%2F%2Fwww.tayara.tn%2F");
  for (const s of ["https://evil.tn", "//evil.tn", "/\\evil.tn", "/favorites/../x", null]) assert.equal(lireSuite(s), null);
});
