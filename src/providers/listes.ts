import { nextData, sansAccents } from "./lecteurs/commun";
import { fetchPublicPage } from "./web";

/** An ad seen in a results page of a source site, before its own page is read. */
export interface AnnonceListee {
  url: string;
  site: "tayara" | "mubawab";
  /** Text shown in the list (title, description, place), without accents; empty when the list does not give it. */
  texte: string;
  /** Null when the list does not give it. */
  prix: number | null;
}

/** Governorates as the model names them -> their name in Tayara and Mubawab addresses. */
const ADRESSES: Record<string, { tayara: string; mubawab: string[] }> = {
  Tunis: { tayara: "tunis", mubawab: ["tunis", "la-marsa"] }, Ariana: { tayara: "ariana", mubawab: ["ariana"] },
  "Ben Arous": { tayara: "ben-arous", mubawab: ["ben-arous"] }, "La Manouba": { tayara: "la-manouba", mubawab: ["la-manouba"] },
  Nabeul: { tayara: "nabeul", mubawab: ["nabeul", "hammamet"] }, Sousse: { tayara: "sousse", mubawab: ["sousse"] },
  Monastir: { tayara: "monastir", mubawab: ["monastir"] }, Mahdia: { tayara: "mahdia", mubawab: ["mahdia"] },
  Sfax: { tayara: "sfax", mubawab: ["sfax"] }, Bizerte: { tayara: "bizerte", mubawab: ["bizerte"] },
  Gabes: { tayara: "gabès", mubawab: [] }, Medenine: { tayara: "médenine", mubawab: ["djerba"] }, Beja: { tayara: "béja", mubawab: [] },
  "Le Kef": { tayara: "le-kef", mubawab: [] }, "Sidi Bouzid": { tayara: "sidi-bouzid", mubawab: [] }, Kairouan: { tayara: "kairouan", mubawab: [] },
  Gafsa: { tayara: "gafsa", mubawab: [] }, Jendouba: { tayara: "jendouba", mubawab: [] }, Kasserine: { tayara: "kasserine", mubawab: [] },
  Siliana: { tayara: "siliana", mubawab: [] }, Zaghouan: { tayara: "zaghouan", mubawab: [] }, Tozeur: { tayara: "tozeur", mubawab: [] },
  Kebili: { tayara: "kebili", mubawab: [] }, Tataouine: { tayara: "tataouine", mubawab: [] },
};
export const GOUVERNORATS = Object.keys(ADRESSES);

const SOUS_CATEGORIES_LOGEMENT = new Set(["60be84bd50ab95b45b08a09c", "60be84bd50ab95b45b08a09d"]);
const CATEGORIES_TAYARA = ["appartements", "maisons-et-villas"];
const AGE_MAX_JOURS = 30;
const memeNom = (a: string, b: string) => sansAccents(a).replace(/[^a-z]/g, "").replace(/^la/, "") === sansAccents(b).replace(/[^a-z]/g, "").replace(/^la/, "");

async function listeTayara(gouvernorat: string | null, categorie: string, timeoutMs: number): Promise<AnnonceListee[]> {
  const lieu = gouvernorat ? `l/${encodeURIComponent(ADRESSES[gouvernorat]!.tayara)}/` : "";
  const html = await fetchPublicPage(`https://www.tayara.tn/listing/c/immobilier/${categorie}/${lieu}`, timeoutMs);
  const hits: any[] = nextData(html)?.props?.pageProps?.searchedListingsAction?.newHits ?? [];
  const limite = Date.now() - AGE_MAX_JOURS * 86_400_000;
  return hits
    .filter((h) => h.id && SOUS_CATEGORIES_LOGEMENT.has(h.metadata?.subCategory) && Date.parse(h.metadata?.publishedOn ?? "") >= limite)
    // when a governorate has few ads, Tayara completes the page with ads from elsewhere
    .filter((h) => !gouvernorat || memeNom(String(h.location?.governorate ?? ""), gouvernorat))
    .map((h) => ({
      url: `https://www.tayara.tn/item/${h.id}/`, site: "tayara" as const, prix: Number(h.price) || 0,
      texte: sansAccents(`${h.location?.delegation ?? ""} | ${h.title} ${h.description}`),
    }));
}

async function listeMubawab(chemin: string, timeoutMs: number): Promise<AnnonceListee[]> {
  const html = await fetchPublicPage(`https://www.mubawab.tn/fr/${chemin}`, timeoutMs);
  const vues = new Map<string, AnnonceListee>();
  for (const m of html.matchAll(/https:\/\/www\.mubawab\.tn\/fr\/a\/(\d+)\/([^"'\s<>]+)/g)) {
    let titre = m[2]!;
    try {
      titre = decodeURIComponent(titre);
    } catch {
      /* keep the raw address */
    }
    if (!vues.has(m[1]!)) vues.set(m[1]!, { url: m[0], site: "mubawab", prix: null, texte: sansAccents(titre.replace(/-/g, " ")) });
  }
  return [...vues.values()];
}

export interface Listes {
  annonces: AnnonceListee[];
  /** Sites that did not answer. */
  muets: string[];
}

/** The newest rental ads of a governorate (or of the whole country), read now on both sites. */
export async function dernieresAnnonces(gouvernorat: string | null, timeoutMs = 5_000): Promise<Listes> {
  const chemins = gouvernorat ? (ADRESSES[gouvernorat]?.mubawab ?? []).map((v) => `ct/${v}/immobilier-a-louer`)
    : ["sc/appartements-a-louer", "sc/maisons-a-louer"];
  const taches: { site: string; liste: Promise<AnnonceListee[]> }[] = [
    ...CATEGORIES_TAYARA.map((c) => ({ site: "Tayara", liste: listeTayara(gouvernorat, c, timeoutMs) })),
    ...chemins.map((c) => ({ site: "Mubawab", liste: listeMubawab(c, timeoutMs) })),
  ];
  const r = await Promise.allSettled(taches.map((t) => t.liste));
  const lues = r.map((x) => (x.status === "fulfilled" ? x.value : []));
  const sites = [...new Set(taches.map((t) => t.site))];
  return {
    // one ad of each list in turn, so that every site and type is represented
    annonces: Array.from({ length: Math.max(0, ...lues.map((l) => l.length)) }, (_, i) => lues.map((l) => l[i])).flat()
      .filter((a): a is AnnonceListee => a !== undefined),
    muets: sites.filter((s) => taches.every((t, i) => t.site !== s || r[i]!.status === "rejected")),
  };
}
