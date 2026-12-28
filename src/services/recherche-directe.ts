import type { CriteresRecherche } from "@/domain/types";
import { lieuCorrespond } from "@/lib/lieux";
import type { FournisseurAnnonces } from "@/providers/interfaces";
import type { AnnonceListee, Listes } from "@/providers/listes";
import { sansAccents } from "@/providers/lecteurs/commun";
import type { DepotOffres } from "@/repositories/interfaces";
import { LOYER_MAX, LOYER_MIN } from "./eligibilite";
import type { ServiceEvaluationOffres } from "./evaluation";
import type { ServiceOffres } from "./offres";

/** The results pages of a site are read again after this long. */
const DUREE_LISTE_MS = 10 * 60_000;
/** New ads read for one search, and how long the visitor waits at most. */
const ANNONCES_MAX = 12;
const ATTENTE_MAX_MS = 5_000;
/** Pages read at the same time, all visitors together: the sites must not be overloaded. */
const SIMULTANEES = 6;

const COURT = /par nuit|\/ ?nuit|nuitee|par jour|courte duree|estivale/;

export interface BilanDirect {
  /** New offers found on the sites for this search. */
  nouvelles: number;
  muets: string[];
}

/** Looks for new ads on the source sites at the moment of a search, rates them and adds them to the offers. */
export class ServiceRechercheDirecte {
  private listes = new Map<string, { quand: number; liste: Promise<Listes>; lues: Set<string> }>();
  private enCours = 0;
  private attente: (() => void)[] = [];

  constructor(
    private lister: (gouvernorat: string | null) => Promise<Listes>,
    private annonces: FournisseurAnnonces,
    private evaluation: ServiceEvaluationOffres,
    private offres: ServiceOffres,
    private depot: DepotOffres,
  ) {}

  async actualiser(c: CriteresRecherche, gouvernorats: string[]): Promise<BilanDirect> {
    let nouvelles = 0;
    const muets = new Set<string>();
    const travail = async () => {
      const connues = await this.depot.urlsConnues(new Date(Date.now() - 45 * 86_400_000));
      const zones = gouvernorats.length ? gouvernorats.slice(0, 2) : [null];
      await Promise.all(zones.map(async (g) => {
        const entree = this.liste(g);
        const { annonces, muets: m } = await entree.liste;
        m.forEach((s) => muets.add(s));
        const aLire = this.choisir(annonces.filter((a) => !connues.has(a.url) && !entree.lues.has(a.url)), c)
          .slice(0, Math.ceil(ANNONCES_MAX / zones.length));
        aLire.forEach((a) => entree.lues.add(a.url));
        await Promise.all(aLire.map((a) => this.limiter(async () => {
          const r = await this.evaluation.analyser(await this.annonces.extraireAnnonce(a.url));
          if (r.statut === "INDISPONIBLE") entree.lues.delete(a.url); // the AI was down: read it again later
          if (await this.offres.enregistrer(r)) nouvelles++;
        }).catch(() => {}))); // one unreadable ad must not stop the search
      }));
    };
    // what is not finished in time goes on in the background and will be there for the next search
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      travail().catch(() => {}),
      new Promise((r) => { minuterie = setTimeout(r, ATTENTE_MAX_MS); }),
    ]);
    clearTimeout(minuterie);
    return { nouvelles, muets: [...muets] };
  }

  private liste(gouvernorat: string | null) {
    const cle = gouvernorat ?? "";
    const deja = this.listes.get(cle);
    if (deja && Date.now() - deja.quand < DUREE_LISTE_MS) return deja;
    const entree = { quand: Date.now(), liste: this.lister(gouvernorat), lues: new Set<string>() };
    this.listes.set(cle, entree);
    entree.liste.then((l) => { if (l.muets.length) entree.quand = 0; }, () => { entree.quand = 0; }); // try again next time
    return entree;
  }

  /** Ads that can match first: right price, then right neighbourhood. */
  private choisir(annonces: AnnonceListee[], c: CriteresRecherche): AnnonceListee[] {
    const prixOk = (a: AnnonceListee) => a.prix == null || (a.prix >= LOYER_MIN && a.prix <= Math.min(c.budgetMax ?? LOYER_MAX, LOYER_MAX));
    const bonLieu = (a: AnnonceListee) => Boolean(c.quartier) &&
      (lieuCorrespond(c.quartier!, a.texte.split("|")[0]!) || a.texte.includes(sansAccents(c.quartier!)));
    const possibles = annonces.filter((a) => prixOk(a) && !COURT.test(a.texte));
    return [...possibles.filter(bonLieu), ...possibles.filter((a) => !bonLieu(a))];
  }

  private async limiter(f: () => Promise<void>): Promise<void> {
    if (this.enCours >= SIMULTANEES) await new Promise<void>((r) => this.attente.push(r));
    else this.enCours++;
    try {
      await f();
    } finally {
      const suivant = this.attente.shift();
      if (suivant) suivant(); // the place is handed over
      else this.enCours--;
    }
  }
}
