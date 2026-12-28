import type { ResultatAnalyse } from "@/domain/types";
import type { FournisseurAnnonces } from "@/providers/interfaces";
import type { ServiceEvaluationOffres } from "./evaluation";
import type { ServiceOffres } from "./offres";

const DUREE_CACHE_MS = 6 * 3_600_000;
const TAILLE_CACHE = 500;
/** Bump when the shape of ResultatAnalyse changes, so old cached results are never shown. */
const VERSION_CACHE = 6;

type Cache = Map<string, { quand: number; resultat: ResultatAnalyse }>;
// kept on globalThis so it survives hot reloads in development (the class itself is reloaded)
const g = globalThis as unknown as { smartstayCache?: { version: number; donnees: Cache } };
function cache(): Cache {
  if (g.smartstayCache?.version !== VERSION_CACHE) g.smartstayCache = { version: VERSION_CACHE, donnees: new Map() };
  return g.smartstayCache.donnees;
}

/** Rates the ad behind a link. Results are cached, and every rated rental joins the pool of offers. */
export class ServiceAnalyseLien {
  constructor(
    private annonces: FournisseurAnnonces,
    private evaluation: ServiceEvaluationOffres,
    private offres: ServiceOffres,
  ) {}

  async analyser(url: string): Promise<ResultatAnalyse> {
    const cle = url.trim();
    const c = cache();
    const enCache = c.get(cle);
    if (enCache && Date.now() - enCache.quand < DUREE_CACHE_MS) return enCache.resultat;

    const resultat = await this.evaluation.analyser(await this.annonces.extraireAnnonce(cle));
    // an unavailable AI must not be cached: the next visit retries
    if (resultat.statut !== "INDISPONIBLE") {
      if (c.size >= TAILLE_CACHE) c.delete(c.keys().next().value!);
      c.set(cle, { quand: Date.now(), resultat });
    }
    await this.offres.enregistrer(resultat).catch(() => false); // never block the answer on the database
    return resultat;
  }
}
