// Ranking: only offers that are really online, at their current price, without reposts.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { OffreNotee } from "@/domain/types";
import type { EtatEnLigne } from "@/providers/interfaces";
import type { DepotOffres } from "@/repositories/interfaces";
import { empreinte, ServiceOffres } from "@/services/offres";

const ANCIEN = new Date(Date.now() - 3 * 86_400_000);
const offre = (id: string, x: Partial<OffreNotee> = {}): OffreNotee => ({
  id, sourceUrl: id, sourceNom: "tayara.tn", titre: `Appartement ${id}`, prix: 800, surfaceM2: 90, chambres: 2, sallesDeBain: 1,
  typeBien: "Appartement", gouvernorat: "Tunis", quartier: "la marsa", lieuAffiche: "La Marsa, Tunis", meuble: null, imageUrl: null,
  description: "", publieLe: null, estimation: 1000, estimationBas: 700, estimationHaut: 1600, annoncesQuartier: 100, ecart: -0.2,
  positionPrix: "DANS_MARCHE", confiance: "ELEVE", suspecte: false, scolaire: false, retiree: false, alertes: "", empreinte: "", scoreAffaire: 0.2, vuLe: ANCIEN, ...x,
});

function service(offres: OffreNotee[], etats: Record<string, EtatEnLigne>) {
  const modifs: Record<string, Partial<OffreNotee>> = {};
  const demandes: string[] = [];
  const depot = {
    candidates: async () => [...offres], lieux: async () => [],
    confirmer: async () => {},
    modifier: async (id: string, m: Partial<OffreNotee>) => void (modifs[id] = m),
  } as unknown as DepotOffres;
  const enLigne = { verifier: async (url: string) => (demandes.push(url), etats[url] ?? { etat: "EN_LIGNE" as const, prix: 800 }) };
  return { s: new ServiceOffres(depot, null as never, enLigne), modifs, demandes };
}
const ids = (r: { offres: OffreNotee[] }) => r.offres.map((o) => o.id);

test("deleted ads are replaced by the next offers and remembered", async () => {
  const { s, modifs } = service(["a", "b", "c", "d"].map((i) => offre(i)), { a: { etat: "RETIREE" }, c: { etat: "RETIREE" } });
  assert.deepEqual(ids(await s.meilleures({}, 2)), ["b", "d"]);
  assert.equal(modifs.a?.retiree, true);
});

test("ads confirmed a moment ago are not asked again; an offer that cannot be confirmed is not shown", async () => {
  const { s, demandes } = service([offre("a", { vuLe: new Date() }), offre("b")], { b: { etat: "INCONNU" } });
  const r = await s.meilleures({}, 2);
  assert.deepEqual(ids(r), ["a"]);
  assert.equal(r.nonVerifiees, 1);
  await s.meilleures({}, 2);
  assert.deepEqual(demandes, ["b", "b"]); // one more try in the same search, then not asked again for a minute
});

test("a site slow for a moment does not push the best deal out of the top", async () => {
  const offres = [offre("top", { scoreAffaire: 0.44 }), offre("b", { scoreAffaire: 0.2 }), offre("c", { scoreAffaire: 0.03 })];
  const { s, demandes } = service(offres, {});
  let premiere = true;
  const lent = (s as unknown as { enLigne: { verifier: (u: string) => Promise<EtatEnLigne> } }).enLigne;
  const normal = lent.verifier;
  lent.verifier = async (u) => (u === "top" && premiere ? ((premiere = false), demandes.push(u), { etat: "INCONNU" }) : normal(u));
  const r = await s.meilleures({}, 2);
  assert.deepEqual(ids(r), ["top", "b"]);
  assert.equal(r.nonVerifiees, 0);
});

test("the same ad filed under two neighbourhoods appears once", async () => {
  const texte = empreinte("Agence immobilière KCHAOU met à la location un joli appartement s+1 très haut standing");
  const { s } = service([
    offre("riadh", { titre: "Riadh el Andalous à louer s+1", empreinte: texte, quartier: "riadh el andalous" }),
    offre("ghazela", { titre: "Riadh el Andalous à louer s+1", empreinte: texte, quartier: "ghazela", scoreAffaire: 0.19 }),
    offre("autre", { titre: "Riadh el Andalous à louer s+1", empreinte: texte, quartier: "ghazela", prix: 950, surfaceM2: 120, scoreAffaire: 0.1 }),
  ].map((o) => ({ ...o, vuLe: new Date() })), {});
  assert.deepEqual(ids(await s.meilleures({}, 5)), ["riadh", "autre"]);
});

test("a new price changes the score, the order and the budget filter; an absurd one hides the offer", async () => {
  const { s } = service([offre("a"), offre("b", { scoreAffaire: 0.1 }), offre("c", { scoreAffaire: 0.05 })], {
    a: { etat: "EN_LIGNE", prix: 1500 }, c: { etat: "EN_LIGNE", prix: 300 },
  });
  assert.deepEqual(ids(await s.meilleures({}, 3)), ["b", "a"]);
  const autre = service([offre("a"), offre("b")], { a: { etat: "EN_LIGNE", prix: 1500 } });
  assert.deepEqual(ids(await autre.s.meilleures({ budgetMax: 900 }, 2)), ["b"]);
});

test("reposts of the same home appear once", async () => {
  const { s } = service([offre("a", { titre: "S+1 meublé" }), offre("b", { titre: "s+1  Meuble" }), offre("c")], {});
  assert.deepEqual(ids(await s.meilleures({}, 5)), ["a", "c"]);
});

test("sorting, and the next offers without the ones already shown", async () => {
  const { s } = service([offre("a", { prix: 900 }), offre("b", { prix: 500 }), offre("c", { prix: 700 })].map((o) => ({ ...o, vuLe: new Date() })), {});
  assert.deepEqual(ids(await s.meilleures({}, 3, "prix")), ["b", "c", "a"]);
  const r = await s.meilleures({}, 2, "prix", ["b"]);
  assert.deepEqual(ids(r), ["c", "a"]);
  assert.equal(r.total, 3);
});

test("an old ad ranks below a similar recent one, but only among the best deals", async () => {
  const vieux = new Date(Date.now() - 90 * 86_400_000);
  const { s } = service([
    offre("vieille", { publieLe: vieux, scoreAffaire: 0.3, prix: 700 }), offre("recente", { publieLe: ANCIEN, scoreAffaire: 0.2 }),
    offre("sansDate", { scoreAffaire: 0.18 }), offre("chere", { publieLe: ANCIEN, scoreAffaire: -0.1 }),
  ].map((o) => ({ ...o, vuLe: new Date() })), {});
  assert.deepEqual(ids(await s.meilleures({}, 4)), ["recente", "sansDate", "vieille", "chere"]);
  assert.equal(ids(await s.meilleures({}, 4, "prix"))[0], "vieille");
});

test("kept links: online, removed, no answer, and links that are not in our offers", async () => {
  const stock: Record<string, OffreNotee> = { a: offre("a"), b: offre("b"), c: offre("c"), d: offre("d", { retiree: true }) };
  const depot = { parUrl: async (u: string) => stock[u] ?? null, confirmer: async () => {}, modifier: async () => {} } as unknown as DepotOffres;
  const etats: Record<string, EtatEnLigne> = { b: { etat: "RETIREE" }, c: { etat: "INCONNU" }, f: { etat: "RETIREE" } };
  const s = new ServiceOffres(depot, null as never, { verifier: async (u) => etats[u] ?? { etat: "EN_LIGNE", prix: 800 } });
  assert.deepEqual((await s.etatsLiens(["a", "b", "c", "d", "e", "f"])).map((e) => `${e.sourceUrl} ${e.etat} ${e.offre !== null}`),
    ["a EN_LIGNE true", "b RETIREE true", "c INCONNU true", "d RETIREE true", "e EN_LIGNE false", "f RETIREE false"]);
});

test("the same text on two sites is one home; a warning ranks an offer lower", async () => {
  const texte = empreinte("On vous propose pour la location un S+3 de très haut standing, jamais habité.");
  const { s } = service([
    offre("a", { empreinte: texte }), offre("b", { empreinte: texte, sourceNom: "mubawab.tn", scoreAffaire: 0.19 }),
    offre("c", { empreinte: texte, prix: 900, scoreAffaire: 0.1 }), offre("cave", { scoreAffaire: 0.35, alertes: "SOUS_SOL" }),
  ].map((o) => ({ ...o, vuLe: new Date() })), {});
  assert.deepEqual(ids(await s.meilleures({}, 5)), ["a", "c", "cave"]);
  assert.equal(empreinte("À louer"), "");
});

test("usual rent: the middle of the asked rents, never a number for a place we do not know", async () => {
  const LIEU = { gouvernorat: "Tunis", quartier: "la marsa", lieuAffiche: "La Marsa, Tunis" };
  const demandes: unknown[] = [];
  const creer = (prix: number[], annoncesQuartier: number) => new ServiceOffres(
    { lieux: async () => [LIEU], candidates: async (c: unknown) => (demandes.push(c), prix.map((p, i) => offre(`o${i}`, { prix: p }))) } as unknown as DepotOffres,
    { estimer: async () => ({ estimation: 1190, bas: 800, haut: 1700, couverture: 0.8, quartier: "Tunis | la marsa", annoncesQuartier, avertissements: [] }) },
    null as never);
  const s = creer([5000, 1000, 2500, 2000, 3000], 100);
  assert.deepEqual(await s.prixHabituel({ quartier: "La Marsa", budgetMax: 1200 }), { source: "ANNONCES", prix: 2500, bas: 1000, haut: 5000, annonces: 5 });
  assert.equal((demandes[0] as { budgetMax?: number }).budgetMax, undefined); // the visitor's budget must not lower the usual rent
  const peu = creer([2500], 100);
  assert.equal(await peu.prixHabituel({ quartier: "La Marsa" }), null);
  assert.equal((await peu.prixHabituel({ quartier: "La Marsa", surfaceMin: 90 }))?.source, "IA");
  assert.equal((await creer([], 0).prixHabituel({ quartier: "asdfgh" }))?.source, "LIEU_INCONNU");
  assert.equal(await creer([], 0).prixHabituel({ gouvernorat: "Sousse", quartier: "La Marsa" }), null); // known, but elsewhere
  assert.equal(await s.prixHabituel({ typeBien: "Villa" }), null);
});
