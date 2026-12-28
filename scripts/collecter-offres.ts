/**
 * Collects current long-term rental offers from Tayara and Mubawab, rates each one with the SmartStay AI,
 * and stores them for the "best offers" ranking.
 *
 *   npm run offres:collecter               (default: read up to 400 new ads, about 20 minutes)
 *   npm run offres:collecter -- --max 800
 *   ... --si-ancien 20     only if the last collection is more than 20 hours old (used by the app launcher)
 *
 * Needs the AI service running (python -m uvicorn smartstay_api:app --port 8000).
 * Polite by design: one request at a time, ~2 s apart; ads already stored are not re-read.
 */
import { fetchPublicPage } from "@/providers/web";
import { lecteurMubawab } from "@/providers/lecteurs/mubawab";
import { lecteurTayara } from "@/providers/lecteurs/tayara";
import { nettoyerAnnonce, nextData, sansAccents } from "@/providers/lecteurs/commun";
import type { LecteurAnnonce } from "@/providers/interfaces";
import fs from "node:fs";
import path from "node:path";
import { depotOffres } from "@/repositories/prisma";
import { serviceEvaluation, serviceOffres } from "@/services/container";
import { LOYER_MAX, LOYER_MIN } from "@/services/eligibilite";
import { FRAICHEUR_JOURS } from "@/services/offres";

const arg = (nom: string, defaut: number) => {
  const i = process.argv.indexOf(`--${nom}`);
  return i > 0 ? Number(process.argv[i + 1]) : defaut;
};
const MAX_NOUVELLES = arg("max", 400);
const AGE_MAX_JOURS = arg("jours", 30);
const PAGES = arg("pages", 2);
const SI_ANCIEN_HEURES = arg("si-ancien", 0);
/** Written after each complete collection (its date = last collection). */
const MARQUEUR = path.join(process.cwd(), "logs", "derniere-collecte.txt");

const TAYARA_GOUVERNORATS = ["tunis", "ariana", "ben-arous", "la-manouba", "nabeul", "sousse", "monastir", "mahdia", "sfax", "bizerte"];
const TAYARA_CATEGORIES = ["appartements", "maisons-et-villas"];
const TAYARA_SOUS_CATEGORIES = new Set(["60be84bd50ab95b45b08a09c", "60be84bd50ab95b45b08a09d"]);
const MUBAWAB_LISTES = [
  "https://www.mubawab.tn/fr/sc/appartements-a-louer",
  "https://www.mubawab.tn/fr/sc/villas-et-maisons-de-luxe-a-louer",
  "https://www.mubawab.tn/fr/sc/maisons-a-louer",
];
const NUIT = /par nuit|\/ ?nuit|nuitee|par jour|courte duree|estivale/;

const pause = () => new Promise((r) => setTimeout(r, 1800 + Math.random() * 600));
const log = (...m: unknown[]) => console.log(new Date().toLocaleTimeString("fr-FR"), ...m);

interface Candidat { url: string; lecteur: LecteurAnnonce; groupe: string }

async function page(url: string): Promise<string | null> {
  try {
    return await fetchPublicPage(url);
  } catch (e) {
    log("  échec", url, (e as Error).message);
    return null;
  } finally {
    await pause();
  }
}

/** Tayara listing pages: the hits already carry price, date and category, so most non-candidates are skipped here. */
async function candidatsTayara(connues: Set<string>, vues: string[]): Promise<Candidat[]> {
  const out: Candidat[] = [];
  const limite = Date.now() - AGE_MAX_JOURS * 86_400_000;
  for (const gouv of TAYARA_GOUVERNORATS) {
    for (const cat of TAYARA_CATEGORIES) {
      for (let p = 1; p <= PAGES; p++) {
        const html = await page(`https://www.tayara.tn/listing/c/immobilier/${cat}/l/${gouv}/${p > 1 ? `?page=${p}` : ""}`);
        const hits: any[] = (html && nextData(html)?.props?.pageProps?.searchedListingsAction?.newHits) || [];
        if (hits.length === 0) break;
        for (const h of hits) {
          const url = `https://www.tayara.tn/item/${h.id}/`;
          const date = Date.parse(h.metadata?.publishedOn ?? "");
          const prix = Number(h.price);
          if (!h.id || !TAYARA_SOUS_CATEGORIES.has(h.metadata?.subCategory) || !(date >= limite)) continue;
          if (!(prix >= LOYER_MIN && prix <= LOYER_MAX) || NUIT.test(sansAccents(`${h.title} ${h.description}`))) continue;
          if (connues.has(url)) vues.push(url);
          else out.push({ url, lecteur: lecteurTayara, groupe: `tayara/${gouv}` });
        }
      }
    }
  }
  return out;
}

async function candidatsMubawab(connues: Set<string>, vues: string[]): Promise<Candidat[]> {
  const out = new Map<string, Candidat>();
  for (const base of MUBAWAB_LISTES) {
    for (let p = 1; p <= PAGES; p++) {
      const html = await page(p > 1 ? `${base}:p:${p}` : base);
      if (!html) break;
      for (const m of html.matchAll(/https:\/\/www\.mubawab\.tn\/fr\/a\/(\d+)\/[^"'\s<>]+/g)) {
        const url = m[0];
        if (connues.has(url)) vues.push(url);
        else if (!out.has(m[1])) out.set(m[1], { url, lecteur: lecteurMubawab, groupe: "mubawab" });
      }
    }
  }
  return [...out.values()];
}

/** Round-robin over groups so a small run still covers every governorate and both sites. */
function entrelacer(cs: Candidat[]): Candidat[] {
  const groupes = new Map<string, Candidat[]>();
  for (const c of cs) groupes.set(c.groupe, [...(groupes.get(c.groupe) ?? []), c]);
  const out: Candidat[] = [];
  for (let i = 0; out.length < cs.length; i++) for (const g of groupes.values()) if (g[i]) out.push(g[i]);
  return out;
}

async function main() {
  if (SI_ANCIEN_HEURES > 0) {
    const age = fs.existsSync(MARQUEUR) ? (Date.now() - fs.statSync(MARQUEUR).mtimeMs) / 3_600_000 : Infinity;
    if (age < SI_ANCIEN_HEURES) {
      log(`dernière collecte il y a ${age.toFixed(1)} h : rien à faire`);
      return;
    }
  }
  const depuis = new Date(Date.now() - FRAICHEUR_JOURS * 86_400_000);
  const connues = await depotOffres.urlsConnues(depuis);
  const vues: string[] = [];
  log(`début : ${connues.size} offres déjà connues, jusqu'à ${MAX_NOUVELLES} nouvelles annonces à lire`);

  const candidats = entrelacer([...(await candidatsTayara(connues, vues)), ...(await candidatsMubawab(connues, vues))]);
  log(`${candidats.length} nouvelles annonces candidates, ${await depotOffres.marquerVues(vues)} offres connues toujours en ligne`);

  const stats: Record<string, number> = {};
  for (const c of candidats.slice(0, MAX_NOUVELLES)) {
    const html = await page(c.url);
    if (!html) { stats.illisible = (stats.illisible ?? 0) + 1; continue; }
    try {
      const r = await serviceEvaluation.analyser(nettoyerAnnonce(c.lecteur.lire(c.url, html)));
      const cle = r.statut === "REFUSEE" ? `refusée:${r.motif}` : r.statut.toLowerCase();
      stats[cle] = (stats[cle] ?? 0) + 1;
      if (r.statut === "INDISPONIBLE") throw new Error("service IA indisponible : lancez smartstay_api avant la collecte");
      await serviceOffres.enregistrer(r);
    } catch (e) {
      if ((e as Error).message.startsWith("service IA")) throw e;
      stats.illisible = (stats.illisible ?? 0) + 1;
    }
    const lues = Object.values(stats).reduce((a, b) => a + b, 0);
    if (lues % 10 === 0) log(`${lues} lues`, JSON.stringify(stats));
  }

  const anciennes = await serviceOffres.verifierAnciennes(12, 800, pause);
  log(`offres plus anciennes revérifiées : ${anciennes.verifiees}, dont ${anciennes.retirees} retirées des sites`);
  const supprimees = await depotOffres.supprimerAnciennes(new Date(Date.now() - 45 * 86_400_000));
  const bilan = `${JSON.stringify(stats)} | ${supprimees} anciennes supprimées | ${await depotOffres.compter()} offres en base`;
  fs.mkdirSync(path.dirname(MARQUEUR), { recursive: true });
  fs.writeFileSync(MARQUEUR, `${new Date().toISOString()} ${bilan}
`);
  log("terminé", bilan);
}

main()
  .catch((e) => {
    log("ERREUR", (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
