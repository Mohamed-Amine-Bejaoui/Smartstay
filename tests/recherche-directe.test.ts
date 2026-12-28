// Live search: what is read on the sites when a visitor searches.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AnnonceListee, Listes } from "@/providers/listes";
import { ServiceRechercheDirecte } from "@/services/recherche-directe";

const ad = (n: string, x: Partial<AnnonceListee> = {}): AnnonceListee => ({ url: n, site: "tayara", prix: 800, texte: "la marsa | appartement", ...x });

function service(listes: () => Promise<Listes>, connues: string[] = []) {
  const lues: string[] = [];
  let appels = 0, simultanees = 0, max = 0;
  const s = new ServiceRechercheDirecte(
    () => (appels++, listes()),
    { extraireAnnonce: async (url: string) => {
      lues.push(url); max = Math.max(max, ++simultanees);
      await new Promise((r) => setTimeout(r, 3)); simultanees--;
      if (url === "casse") throw new Error("illisible");
      return { sourceUrl: url };
    } } as never,
    { analyser: async (a: unknown) => a } as never,
    { enregistrer: async () => true } as never,
    { urlsConnues: async () => new Set(connues) } as never,
  );
  return { s, lues, stats: () => ({ appels, max }) };
}

test("reads only new ads that fit the budget, the wanted neighbourhood first", async () => {
  const { s, lues } = service(async () => ({ muets: [], annonces: [
    ad("cher", { prix: 5000 }), ad("connue"), ad("ailleurs", { texte: "ennasr | s+2" }), ad("nuit", { texte: "la marsa | 80 dt par nuit" }), ad("ici"), ad("casse"),
  ] }), ["connue"]);
  const r = await s.actualiser({ quartier: "La Marsa", budgetMax: 1000 }, ["Tunis"]);
  assert.deepEqual(lues, ["ici", "casse", "ailleurs"]);
  assert.equal(r.nouvelles, 2); // the unreadable ad does not stop the others
});

test("the list is reused for the next searches and an ad is read once", async () => {
  const { s, lues, stats } = service(async () => ({ muets: [], annonces: Array.from({ length: 20 }, (_, i) => ad(`a${i}`)) }));
  await s.actualiser({}, ["Tunis"]);
  await s.actualiser({}, ["Tunis"]);
  assert.equal(stats().appels, 1);
  assert.equal(new Set(lues).size, 20);
  assert.equal(lues.length, 20);
  assert.ok(stats().max <= 6);
});

test("silent sites are reported and asked again next time", async () => {
  const { s, stats } = service(async () => ({ muets: ["Tayara"], annonces: [] }));
  assert.deepEqual((await s.actualiser({}, [])).muets, ["Tayara"]);
  await s.actualiser({}, []);
  assert.equal(stats().appels, 2);
});
