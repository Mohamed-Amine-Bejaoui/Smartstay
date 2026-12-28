/**
 * Checks that the stored offers are still online and forgets the deleted ones (the collector also does it at the end).
 *
 *   npm run offres:verifier                 (offers not seen for 12 hours)
 *   npm run offres:verifier -- --heures 3
 */
import { serviceOffres } from "@/services/container";

const i = process.argv.indexOf("--heures");
const heures = i > 0 ? Number(process.argv[i + 1]) : 12;

serviceOffres.verifierAnciennes(heures, 2_000, () => new Promise((r) => setTimeout(r, 1_800 + Math.random() * 600)))
  .then((b) => console.log(`${b.verifiees} offres vérifiées, dont ${b.retirees} retirées des sites`))
  .catch((e) => { console.error("ERREUR", (e as Error).message); process.exitCode = 1; })
  .finally(() => process.exit());
