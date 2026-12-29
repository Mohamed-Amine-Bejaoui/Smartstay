import type {
  AnnonceNormalisee,
  CriteresRecherche,
  EstimationLoyer,
  OffreNotee,
  PrixHabituel,
  ResultatAnalyse,
} from "@/domain/types";
import { estAncienne } from "@/lib/anciennete";
import { trouverGouvernorat, trouverLieux, type Lieu } from "@/lib/lieux";
import type { FournisseurEstimationLoyer, VerificateurEnLigne } from "@/providers/interfaces";
import { sansAccents } from "@/providers/lecteurs/commun";
import { GOUVERNORATS } from "@/providers/listes";
import type { DepotOffres } from "@/repositories/interfaces";
import { phrasesAlertes, trouverAlertes } from "./alertes";
import { pointsInformation } from "./confiance";
import { LOYER_MAX, LOYER_MIN } from "./eligibilite";
import { entreeConfiance, estSuspecte, positionPrix } from "./evaluation";

/** Offers not seen online for this long are hidden (probably rented). */
export const FRAICHEUR_JOURS = 14;
/** Every offer shown was confirmed online on the source site less than this long ago. */
const VERIFIER_APRES_MS = 10 * 60_000;
/** When a site does not answer, wait before asking again. */
const REESSAYER_APRES_MS = 60_000;
/** Pages checked at the same time for one visitor. */
const LOT = 9;
const LOTS_MAX = 5;

/** Best deals only: an old ad must be 15 points cheaper than a recent one to rank as high. */
const MALUS_ANCIENNE = 0.15;
/** A basement, or a text that contradicts the price or surface: the "deal" may not be one. */
const MALUS_ALERTE = 0.3;
const scoreClassement = (o: OffreNotee) =>
  o.scoreAffaire - (estAncienne(o.publieLe) ? MALUS_ANCIENNE : 0) - (phrasesAlertes(o).length ? MALUS_ALERTE : 0);

/** Fewer similar ads than this say nothing about the usual rent. */
const ANNONCES_MIN = 5;

export type Tri = "affaire" | "prix" | "surface" | "recent";
const TRIS: Record<Tri, (a: OffreNotee, b: OffreNotee) => number> = {
  affaire: (a, b) => scoreClassement(b) - scoreClassement(a),
  prix: (a, b) => a.prix - b.prix,
  surface: (a, b) => (b.surfaceM2 ?? 0) - (a.surfaceM2 ?? 0),
  recent: (a, b) => (b.publieLe?.getTime() ?? 0) - (a.publieLe?.getTime() ?? 0),
};

/** A kept link and its state on the source site now. offre = null when the ad is not in our offers. */
export interface EtatLien {
  sourceUrl: string;
  etat: "EN_LIGNE" | "RETIREE" | "INCONNU";
  offre: OffreNotee | null;
}

export interface Selection {
  offres: OffreNotee[];
  /** Matching offers, reposts counted once. */
  total: number;
  /** Offers left out because their site did not answer. */
  nonVerifiees: number;
}

/**
 * Deal score: how much cheaper than the AI estimate the offer is, weighted by how much the AI knows about the home
 * (pointsInformation, 0-100 -> weight 0.3-1). 0.20 = 20 % below the market with full information; negative = more expensive.
 */
export function scoreAffaire(ecart: number, points: number, suspecte: boolean): number {
  if (suspecte) return -10;
  const poids = 0.3 + 0.7 * Math.min(100, Math.max(0, points)) / 100;
  return Math.round(-ecart * poids * 1000) / 1000;
}

/** The offer as stored, built from an evaluated analysis. */
export function offreDepuisAnalyse(r: Extract<ResultatAnalyse, { statut: "EVALUEE" }>): Omit<OffreNotee, "id" | "vuLe"> {
  const { annonce: a, evaluation: ev } = r;
  const [gouvernorat, quartier] = ev.estimation.quartier.split(" | ");
  return {
    sourceUrl: a.sourceUrl,
    sourceNom: a.sourceNom,
    titre: a.titre.slice(0, 200),
    prix: a.prix!,
    surfaceM2: a.surfaceM2,
    chambres: a.chambres,
    sallesDeBain: a.sallesDeBain,
    typeBien: a.typeBien,
    gouvernorat: gouvernorat ?? "unknown",
    quartier: quartier ?? "unknown",
    lieuAffiche: [a.delegation, a.gouvernorat].filter((x, i, all) => x && all.indexOf(x) === i).join(", "),
    meuble: a.meuble,
    imageUrl: a.imageUrl,
    description: a.description.slice(0, 1500),
    publieLe: a.publieLe ? new Date(a.publieLe) : null,
    estimation: ev.estimation.estimation,
    estimationBas: ev.estimation.bas,
    estimationHaut: ev.estimation.haut,
    annoncesQuartier: ev.estimation.annoncesQuartier,
    ecart: ev.ecart,
    positionPrix: ev.positionPrix,
    confiance: ev.niveauConfiance,
    suspecte: ev.suspecte,
    scolaire: ev.scolaire,
    retiree: false,
    alertes: trouverAlertes(a),
    empreinte: empreinte(a.description),
    scoreAffaire: scoreAffaire(ev.ecart, pointsInformation(entreeConfiance(a, ev.estimation)), ev.suspecte),
  };
}

/** Start of the ad's text without punctuation or case; "" when too short to identify a home. */
export function empreinte(description: string): string {
  const t = sansAccents(description).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return t.length < 40 ? "" : t.slice(0, 80);
}

/**
 * The same home is often posted several times: same title, or (on two sites) another title above the same text,
 * or the same title and text filed under two neighbourhoods (an agency reposting it as "Ghazela" and as "Riadh").
 */
function sansDoublons(offres: OffreNotee[]): OffreNotee[] {
  const vus = new Set<string>();
  return offres.filter((o) => {
    const cles = [cleDoublon(o), ...(o.empreinte ? [
      `${o.empreinte}|${o.prix}|${o.quartier}|${o.surfaceM2}`,
      `${cleDoublon(o).split("|")[0]}|${o.empreinte}|${o.prix}|${o.surfaceM2}`,
    ] : [])];
    const nouveau = !cles.some((c) => vus.has(c));
    cles.forEach((c) => vus.add(c));
    return nouveau;
  });
}

const cleDoublon = (o: OffreNotee) => `${sansAccents(o.titre).replace(/[^\p{L}\p{N}]+/gu, " ").trim()}|${o.prix}|${o.quartier}`;

/** A governorate typed in the neighbourhood box ("Gabès") becomes the governorate. */
function normaliser(c: CriteresRecherche): CriteresRecherche {
  const g = c.quartier ? trouverGouvernorat(c.quartier) : undefined;
  return g && (!c.gouvernorat || c.gouvernorat === g) ? { ...c, gouvernorat: g, quartier: undefined } : c;
}

export class ServiceOffres {
  private sansReponse = new Map<string, number>();
  private confirmees = new Map<string, number>();
  private aEnregistrer = new Set<string>();
  private verifications = new Map<string, Promise<{ offre: OffreNotee; confirmee: boolean }>>();

  constructor(
    private depot: DepotOffres,
    private estimateur: FournisseurEstimationLoyer,
    private enLigne: VerificateurEnLigne,
  ) {}

  /**
   * Adds an analysed ad to the pool of offers: evaluated rentals from known sites only. Anyone can rate any link,
   * so an unknown page must never be able to place itself in the rankings.
   */
  async enregistrer(r: ResultatAnalyse): Promise<boolean> {
    if (r.statut !== "EVALUEE" || r.annonce.lecture !== "SITE_CONNU") return false;
    await this.depot.enregistrer(offreDepuisAnalyse(r));
    return true;
  }

  /** The n first offers for these criteria, all confirmed online, without reposts of the same home. */
  async meilleures(criteres: CriteresRecherche, n = 5, tri: Tri = "affaire", exclure: string[] = []): Promise<Selection> {
    const c = normaliser(criteres);
    const uniques = await this.correspondantes(c);
    const candidates = uniques.filter((o) => !exclure.includes(o.id)).sort(TRIS[tri]);
    const offres: OffreNotee[] = [];
    let total = uniques.length;
    let nonVerifiees = 0;
    const avant = new Map(this.sansReponse); // to tell the sites that failed during this search
    const sansReponse: OffreNotee[] = [];
    const garder = ({ offre: o, confirmee }: { offre: OffreNotee; confirmee: boolean }) => {
      if (!confirmee) return void (nonVerifiees++, sansReponse.push(o));
      if (o.retiree || o.suspecte || (c.budgetMax && o.prix > c.budgetMax)) total--;
      else offres.push(o);
    };
    for (let lot = 0; lot < LOTS_MAX && offres.length < n && candidates.length; lot++) {
      (await Promise.all(candidates.splice(0, Math.max(LOT, n - offres.length)).map((o) => this.actualiser(o)))).forEach(garder);
    }
    offres.sort(TRIS[tri]);
    // a site that was slow for a moment must not push a better deal out of the top: those offers get one more try
    const dernier = offres.length >= n ? offres[n - 1] : undefined;
    // only the ones the site failed to answer during this search: a site that does not answer is left alone for a minute
    const aRevoir = sansReponse
      .filter((o) => this.sansReponse.get(o.sourceUrl) !== avant.get(o.sourceUrl) && (!dernier || TRIS[tri](o, dernier) < 0))
      .slice(0, n); // best first, at most n
    if (aRevoir.length) {
      nonVerifiees -= aRevoir.length;
      aRevoir.forEach((o) => this.sansReponse.delete(o.sourceUrl));
      (await Promise.all(aRevoir.map((o) => this.actualiser(o)))).forEach(garder);
      offres.sort(TRIS[tri]);
    }
    return { offres: offres.slice(0, n), total, nonVerifiees };
  }

  /** Stored offers matching the criteria, best deals first, each home once. */
  private async correspondantes(c: CriteresRecherche): Promise<OffreNotee[]> {
    const lieux = c.quartier ? await this.lieuxDemandes(c) : undefined;
    if (lieux?.length === 0) return [];
    const depuis = new Date(Date.now() - FRAICHEUR_JOURS * 86_400_000);
    return sansDoublons((await this.depot.candidates(c, depuis, lieux)).sort(TRIS.affaire));
  }

  /** Governorates meant by the criteria (to look for new ads there); empty = the whole country. */
  async gouvernorats(criteres: CriteresRecherche): Promise<string[]> {
    const c = normaliser(criteres);
    if (c.gouvernorat) return [c.gouvernorat];
    if (!c.quartier) return [];
    const connus = [...new Set((await this.lieuxDemandes(c)).map((l) => l.gouvernorat))].filter((g) => GOUVERNORATS.includes(g));
    if (connus.length) return connus;
    const g = (await this.estimerCriteres(c))?.quartier.split(" | ")[0];
    return g && GOUVERNORATS.includes(g) ? [g] : [];
  }

  /** Checks again the offers not seen for some hours and forgets the deleted ones. One page at a time per site. */
  async verifierAnciennes(heures: number, max: number, pause: () => Promise<unknown>): Promise<{ verifiees: number; retirees: number }> {
    const offres = await this.depot.anciennes(new Date(Date.now() - heures * 3_600_000), max);
    const bilan = { verifiees: 0, retirees: 0 };
    await Promise.all([...new Set(offres.map((o) => o.sourceNom))].map(async (site) => {
      for (const o of offres.filter((x) => x.sourceNom === site)) {
        const r = await this.actualiser(o);
        if (r.confirmee) bilan.verifiees++;
        if (r.offre.retiree) bilan.retirees++;
        await pause();
      }
    }));
    await this.enregistrerConfirmees();
    return bilan;
  }

  private async lieuxDemandes(c: CriteresRecherche): Promise<Lieu[]> {
    const lieux = trouverLieux(c.quartier!, await this.depot.lieux());
    return c.gouvernorat ? lieux.filter((l) => l.gouvernorat === c.gouvernorat) : lieux;
  }

  /** Offers chosen by the visitor, in the same order, with their current state (they may be withdrawn by now). */
  async parIds(ids: string[]): Promise<OffreNotee[]> {
    const offres = await this.depot.parIds(ids);
    const triees = ids.map((id) => offres.find((o) => o.id === id)).filter((o): o is OffreNotee => o !== undefined);
    return Promise.all(triees.map((o) => (o.retiree ? o : this.actualiser(o).then((r) => r.offre))));
  }

  /** Are these links still online? A few at a time, in the same order. */
  async etatsLiens(urls: string[]): Promise<EtatLien[]> {
    const etats: EtatLien[] = [];
    for (let i = 0; i < urls.length; i += LOT) {
      etats.push(...await Promise.all(urls.slice(i, i + LOT).map(async (sourceUrl): Promise<EtatLien> => {
        const connue = await this.depot.parUrl(sourceUrl);
        if (!connue) return { sourceUrl, etat: (await this.enLigne.verifier(sourceUrl)).etat, offre: null };
        if (connue.retiree) return { sourceUrl, etat: "RETIREE", offre: connue };
        const { offre, confirmee } = await this.actualiser(connue);
        return { sourceUrl, etat: !confirmee ? "INCONNU" : offre.retiree ? "RETIREE" : "EN_LIGNE", offre };
      })));
    }
    return etats;
  }

  parUrl(url: string) {
    return this.depot.parUrl(url);
  }

  /** Checks on the source site whether the offer is still online and at which price. confirmee = the site answered. */
  private actualiser(o: OffreNotee): Promise<{ offre: OffreNotee; confirmee: boolean }> {
    // several visitors looking at the same offer share one check
    const enCours = this.verifications.get(o.id);
    if (enCours) return enCours;
    const v = this.controler(o).finally(() => this.verifications.delete(o.id));
    this.verifications.set(o.id, v);
    return v;
  }

  /** Remembers that an offer is online; the database is updated once for all the offers of the same second. */
  private confirmer(id: string) {
    if (this.confirmees.size > 20_000) this.confirmees.clear();
    this.confirmees.set(id, Date.now());
    if (this.aEnregistrer.size === 0) setTimeout(() => this.enregistrerConfirmees(), 1_000);
    this.aEnregistrer.add(id);
  }

  private async enregistrerConfirmees() {
    const ids = [...this.aEnregistrer];
    this.aEnregistrer.clear();
    if (ids.length) await this.depot.confirmer(ids).catch(() => {});
  }

  private async controler(o: OffreNotee): Promise<{ offre: OffreNotee; confirmee: boolean }> {
    if (Date.now() - Math.max(o.vuLe.getTime(), this.confirmees.get(o.id) ?? 0) < VERIFIER_APRES_MS) return { offre: o, confirmee: true };
    if (Date.now() - (this.sansReponse.get(o.sourceUrl) ?? 0) < REESSAYER_APRES_MS) return { offre: o, confirmee: false };

    const r = await this.enLigne.verifier(o.sourceUrl);
    if (r.etat === "RETIREE") {
      await this.depot.modifier(o.id, { retiree: true }).catch(() => {}); // a busy database must not break the page
      return { offre: { ...o, retiree: true }, confirmee: true };
    }
    if (r.etat === "INCONNU") {
      this.sansReponse.set(o.sourceUrl, Date.now());
      return { offre: o, confirmee: false };
    }
    const vuLe = new Date();
    if (r.prix == null || r.prix === o.prix || r.prix < LOYER_MIN || r.prix > LOYER_MAX) {
      this.confirmer(o.id);
      return { offre: { ...o, vuLe }, confirmee: true };
    }
    // the owner changed the price: the estimate does not depend on it, only the verdict does
    const prix = r.prix;
    const ecart = (prix - o.estimation) / o.estimation;
    const marche = { bas: o.estimationBas, haut: o.estimationHaut };
    const suspecte = estSuspecte(prix, marche);
    const points = pointsInformation({ ...o, siteConnu: true });
    const maj = { vuLe, prix, ecart, suspecte, positionPrix: positionPrix(prix, marche), scoreAffaire: scoreAffaire(ecart, points, suspecte) };
    await this.depot.modifier(o.id, maj).catch(() => {});
    return { offre: { ...o, ...maj }, confirmee: true };
  }

  /**
   * Usual rent for a search: the middle of the rents asked now for similar homes, whatever the visitor's budget.
   * With too few ads, the AI answers only when it has a real home to price (a surface); otherwise null: no number is
   * better than a wrong one.
   */
  async prixHabituel(criteres: CriteresRecherche): Promise<PrixHabituel | null> {
    const c = normaliser({ ...criteres, budgetMax: undefined });
    if (!c.gouvernorat && !c.quartier) return null;
    const prix = (await this.correspondantes(c)).map((o) => o.prix).sort((a, b) => a - b);
    if (prix.length >= ANNONCES_MIN) {
      const rang = (p: number) => {
        const i = (prix.length - 1) * p;
        const [a, b] = [prix[Math.floor(i)]!, prix[Math.ceil(i)]!];
        return Math.round((a + (b - a) * (i % 1)) / 10) * 10;
      };
      const large = prix.length >= 10;
      return { source: "ANNONCES", prix: rang(0.5), bas: rang(large ? 0.1 : 0), haut: rang(large ? 0.9 : 1), annonces: prix.length };
    }
    const connu = !c.quartier || (await this.lieuxDemandes(c)).length > 0;
    if (connu && !c.surfaceMin) return null;
    if (!connu && trouverLieux(c.quartier!, await this.depot.lieux()).length) return null; // a real place, in another governorate
    const e = await this.estimerCriteres(c);
    if (!e) return null;
    if (!connu && e.annoncesQuartier === 0) return { source: "LIEU_INCONNU" };
    return c.surfaceMin ? { source: "IA", prix: e.estimation, bas: e.bas, haut: e.haut } : null;
  }

  /** The AI's answer for the characteristics the visitor wants (null if it is unavailable). */
  private async estimerCriteres(c: CriteresRecherche): Promise<EstimationLoyer | null> {
    const lieu = c.quartier ? (await this.lieuxDemandes(c))[0] : undefined; // the model's spelling, if we know it
    const recherche: AnnonceNormalisee = {
      sourceUrl: "", sourceNom: "", titre: "", description: "", transaction: "LOCATION", periode: "MOIS", prix: null,
      surfaceM2: c.surfaceMin ?? null, chambres: c.chambresMin ?? null, sallesDeBain: null,
      typeBien: c.typeBien ?? "Appartement", gouvernorat: lieu?.gouvernorat ?? c.gouvernorat ?? null, delegation: lieu?.quartier ?? c.quartier ?? null,
      meuble: c.meuble ?? null, imageUrl: null, publieLe: null, retiree: false, lecture: "SITE_CONNU",
    };
    try {
      return await this.estimateur.estimer(recherche);
    } catch {
      return null;
    }
  }

  compter() {
    return this.depot.compter();
  }
}
