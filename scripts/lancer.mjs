/**
 * Starts the whole SmartStay app with one command:
 *   1. the AI service (ai/smartstay_api.py, Python) — skipped if it is already running
 *   2. the website (Next.js)
 *   3. the offer collector, automatically: at start-up if the last collection is older than 20 h, then every 6 h
 * Ctrl+C stops everything. Logs of the AI and of the collector are in logs/.
 *
 *   npm run dev      (development)
 *   npm start        (production, after npm run build)
 */
import { execSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "start" ? "start" : "dev";
const racine = path.resolve(import.meta.dirname, "..");
const dossierLogs = path.join(racine, "logs");
fs.mkdirSync(dossierLogs, { recursive: true });

// --- settings from .env (PYTHON, SMARTSTAY_API_URL) ---
const env = {};
for (const ligne of fs.existsSync(path.join(racine, ".env")) ? fs.readFileSync(path.join(racine, ".env"), "utf8").split(/\r?\n/) : []) {
  const m = ligne.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
// accounts need a private key: create one the first time instead of failing at registration
if (!process.env.AUTH_SECRET && (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32 || env.AUTH_SECRET.startsWith("change-me"))) {
  const fichier = path.join(racine, ".env");
  const contenu = fs.existsSync(fichier) ? fs.readFileSync(fichier, "utf8") : "";
  const ligne = `AUTH_SECRET="${randomBytes(32).toString("base64url")}"`;
  fs.writeFileSync(fichier, /^AUTH_SECRET=.*$/m.test(contenu) ? contenu.replace(/^AUTH_SECRET=.*$/m, ligne) : `${contenu.trimEnd()}\n${ligne}\n`);
}
const PYTHON = process.env.PYTHON || env.PYTHON || "python";
const API = (process.env.SMARTSTAY_API_URL || env.SMARTSTAY_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const PORT_API = new URL(API).port || "8000";
const COLLECTE_TOUTES_LES_HEURES = 6;
const COLLECTE_SI_PLUS_VIEILLE_QUE_HEURES = 20;

const enfants = new Set();
let arret = false;
const dire = (m) => console.log(`\x1b[36m[smartstay]\x1b[0m ${m}`);
const journal = (nom) => fs.openSync(path.join(dossierLogs, nom), "a");

function lancer(commande, args, options) {
  const p = spawn(commande, args, { cwd: racine, ...options });
  enfants.add(p);
  p.on("exit", () => enfants.delete(p));
  return p;
}

function arreterTout() {
  arret = true;
  for (const p of enfants) {
    try {
      if (process.platform === "win32") execSync(`taskkill /pid ${p.pid} /T /F`, { stdio: "ignore" });
      else p.kill("SIGTERM");
    } catch {
      /* already stopped */
    }
  }
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => { arreterTout(); process.exit(0); });
process.on("exit", arreterTout);

async function iaEnLigne() {
  try {
    return (await fetch(`${API}/health`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

let iaPrete = false;
let relances = [];
async function demarrerIA() {
  if (await iaEnLigne()) return dire(`service IA déjà en marche (${API})`), true;
  dire(`démarrage du service IA avec ${PYTHON}…`);
  const sortie = journal("ia.log");
  const p = lancer(PYTHON, ["-m", "uvicorn", "smartstay_api:app", "--host", "127.0.0.1", "--port", PORT_API], {
    cwd: path.join(racine, "ai"),
    stdio: ["ignore", sortie, sortie],
  });
  p.on("error", () => {});
  p.on("exit", () => {
    if (arret || !iaPrete) return; // normal stop, or never started (wrong PYTHON...)
    relances = relances.filter((t) => Date.now() - t < 600_000);
    if (relances.length >= 5) return dire("\x1b[31ml'IA s'arrête sans cesse\x1b[0m : voir logs/ia.log");
    relances.push(Date.now());
    dire("l'IA s'est arrêtée : redémarrage…");
    setTimeout(() => { if (!arret) demarrerIA(); }, 2_000);
  });
  for (let i = 0; i < 60; i++) {
    if (p.exitCode !== null) break;
    if (await iaEnLigne()) return (iaPrete = true), dire("service IA prêt"), true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (p.exitCode === null && p.pid) {
    iaPrete = true;
    dire("l'IA met plus de temps que d'habitude à démarrer : le site s'ouvre, les estimations arriveront ensuite.");
    return false;
  }
  dire("\x1b[31mle service IA n'a pas démarré.\x1b[0m Vérifiez PYTHON dans .env et installez les dépendances :");
  dire(`  ${PYTHON} -m pip install -r ai/requirements.txt      (détails : logs/ia.log)`);
  dire("le site fonctionne quand même, mais affichera « Estimation indisponible ».");
  return false;
}

let collecteEnCours = false;
function collecter() {
  if (collecteEnCours) return;
  collecteEnCours = true;
  const sortie = journal("collecte.log");
  // node directly (not npx): saves ~100 MB of wrapper processes, which matters on small free servers
  const p = lancer(process.execPath, ["--import", "tsx", "--env-file=.env", "scripts/collecter-offres.ts", "--si-ancien", String(COLLECTE_SI_PLUS_VIEILLE_QUE_HEURES)], {
    stdio: ["ignore", sortie, sortie],
  });
  p.on("exit", (code) => {
    collecteEnCours = false;
    if (code) dire(`collecte des offres terminée avec une erreur (voir logs/collecte.log)`);
  });
}

await demarrerIA();

dire(`démarrage du site (${mode === "dev" ? "développement" : "production"})…`);
const site = lancer(process.execPath, [path.join(racine, "node_modules", "next", "dist", "bin", "next"), mode], { stdio: "inherit" });
site.on("exit", (code) => { arreterTout(); process.exit(code ?? 0); });

// let the website start first; the collector is polite and slow (one request every ~2 s) and needs the AI
setTimeout(async () => {
  for (let i = 0; i < 60 && !(await iaEnLigne()); i++) await new Promise((r) => setTimeout(r, 10_000));
  if (!(await iaEnLigne())) return dire("pas de collecte d'offres : l'IA n'est pas disponible.");
  dire(`offres : mise à jour automatique si la dernière collecte a plus de ${COLLECTE_SI_PLUS_VIEILLE_QUE_HEURES} h (journal : logs/collecte.log)`);
  collecter();
}, 15_000);
setInterval(collecter, COLLECTE_TOUTES_LES_HEURES * 3_600_000);
