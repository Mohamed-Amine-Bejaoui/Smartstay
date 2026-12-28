// Warnings read in real ads: they must catch the real cases without accusing the normal ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireCriteres } from "@/lib/criteres";
import { chambresDepuisTitre } from "@/providers/lecteurs/commun";
import { phrasesAlertes, trouverAlertes } from "@/services/alertes";
import { estAnneeScolaire } from "@/services/eligibilite";

const a = (titre: string, description = "", x = {}) =>
  trouverAlertes({ titre, description, prix: 1000, surfaceM2: 100, typeBien: "Appartement", ...x });

test("a home in a basement is flagged, a parking place or a villa with a basement is not", () => {
  assert.equal(a("studio s+1", "studio sous sol s+1 a hammem sousse"), "SOUS_SOL");
  assert.equal(a("Appartement meublé en sous-sol"), "SOUS_SOL");
  for (const t of ["Un appartement s+3 avec parking sous sol", "S+2, place de parking au sous-sol", "cellier situé au sous-sol"]) assert.equal(a(t), "", t);
  assert.equal(a("Villa S+4", "maison en sous-sol", { typeBien: "Villa" }), "");
});

test("a higher rent in the text is flagged, other amounts are not", () => {
  assert.equal(a("S+2", "prix 1 850 TND"), "PRIX:1850");
  assert.equal(a("Villa", "vide : 1500 dt meuble : 1800 dt"), "PRIX:1500");
  for (const t of ["loyer 1000 dt, caution 1500 dt", "commission de l'agence 1800dt", "loyer 1030 dt", "possibilité de loyer meublé à 1400dt", "prix de vente 350000 dt", "Prix : 1500 dt meublé\n1000 dt sans meubles", "loyer 900 dt"])
    assert.equal(a("S+2", t), "", t);
  assert.equal(phrasesAlertes({ alertes: "PRIX:1850", prix: 1600, surfaceM2: null }).length, 1);
  assert.equal(phrasesAlertes({ alertes: "PRIX:1850", prix: 1850, surfaceM2: null }).length, 0); // corrected since by the owner
  assert.equal(phrasesAlertes({ alertes: "", prix: 1850, surfaceM2: null }).length, 0);
});

test("another surface in the title is flagged, a terrace or a distance is not", () => {
  assert.equal(a("S+4 de 169 m² à El Menzah", "", { surfaceM2: 196 }), "SURFACE:169");
  for (const t of ["S+3 avec terrasse de 60 m²", "S+2 à 200m du rond point", "S+2 de 105 m²"]) assert.equal(a(t), "", t);
});

test("bedrooms come from S+N in the title, except studios and titles with several homes", () => {
  assert.equal(chambresDepuisTitre("Appartement S1 meublé", 2), 1);
  assert.equal(chambresDepuisTitre("Duplex S+4 Marsa", 3), 4);
  assert.equal(chambresDepuisTitre("Studio s+0", 1), 1);
  assert.equal(chambresDepuisTitre("S+1 et S+2 à louer", 2), 2);
  assert.equal(chambresDepuisTitre("Bel appartement", 3), 3);
});

test("'until the month of June' is a school-year rental", () => {
  assert.equal(estAnneeScolaire("S+2", "à louer du premier janvier jusqu'au mois de juin"), true);
  assert.equal(estAnneeScolaire("S+2", "contrat pour 12 mois, jardin d'hiver"), false);
});

test("places typed in Arabic are understood", () => {
  const q = (quartier: string) => lireCriteres({ quartier }).quartier;
  for (const [ar, fr] of [["المرسى", "La Marsa"], ["المرسي", "La Marsa"], ["مرسى", "La Marsa"], ["حي النصر 2", "Ennasr 2"], ["البحيرة ٢", "Lac 2"], ["سوسة", "Sousse"], ["أريانة", "Ariana"], ["اريانه", "Ariana"]])
    assert.equal(q(ar!), fr, ar);
  assert.equal(q("Khezama"), "Khezama");
  assert.equal(q("كلمة"), "كلمة");
});
