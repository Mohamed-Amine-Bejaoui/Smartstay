import { lookup } from "node:dns/promises";
import net from "node:net";
import type { AnnonceNormalisee } from "@/domain/types";
import { AnnonceRetiree, type FournisseurAnnonces, type LecteurAnnonce, type VerificateurEnLigne } from "./interfaces";
import { lecteurGenerique } from "./lecteurs/generique";
import { lecteurMubawab } from "./lecteurs/mubawab";
import { lecteurTayara } from "./lecteurs/tayara";
import { nettoyerAnnonce } from "./lecteurs/commun";

const MAX_PAGE_BYTES = 3_000_000;
const MAX_REDIRECTS = 3;

// --- Security: users give us the URL, so the server must never be pointed at a private address ---

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7)); // IPv4-mapped IPv6
  return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

// Checks the address the hostname actually resolves to, not just its spelling
// (blocks `localhost`, IPv6 loopback, and public names that point at 127.0.0.1).
async function assertSafeUrl(raw: string): Promise<void> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("Lien invalide");
  }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Lien invalide");
  if (u.username || u.password) throw new Error("Lien non autorisé");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new Error("Site introuvable");
  if (addresses.some(isPrivateIp)) throw new Error("Lien non autorisé");
}

async function readLimited(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Page trop volumineuse");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Ad number in a Tayara (/item/<id>) or Mubawab (/a/<id>) link, else null. */
function identifiantAnnonce(url: string): string | null {
  const u = new URL(url);
  if (!/(^|\.)(tayara|mubawab)\.tn$/i.test(u.hostname)) return null;
  return u.pathname.match(/\/(?:item|a)\/(\w+)/)?.[1] ?? null;
}

// Follows redirects by hand so every hop is re-checked (a public page could redirect to an internal one).
export async function fetchPublicPage(raw: string, timeoutMs = 10_000): Promise<string> {
  let url = raw;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeUrl(url);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 SmartStayBot" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error("Redirection invalide");
      url = new URL(location, url).toString();
      continue;
    }
    // Tayara and Mubawab answer a deleted ad with "not found" or by sending the visitor to another page
    const id = identifiantAnnonce(raw);
    if (id && (res.status === 404 || res.status === 410 || identifiantAnnonce(url) !== id)) {
      await res.body?.cancel();
      throw new AnnonceRetiree("Annonce retirée");
    }
    if (!res.ok) throw new Error(`Site inaccessible (${res.status})`);
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) {
      throw new Error("Ce lien n'est pas une page d'annonce");
    }
    return readLimited(res, MAX_PAGE_BYTES);
  }
  throw new Error("Trop de redirections");
}

const LECTEURS: LecteurAnnonce[] = [lecteurTayara, lecteurMubawab];

export const fournisseurAnnoncesWeb: FournisseurAnnonces = {
  async extraireAnnonce(url): Promise<AnnonceNormalisee> {
    const html = await fetchPublicPage(url);
    const lecteur = LECTEURS.find((l) => l.accepte(new URL(url))) ?? lecteurGenerique;
    return nettoyerAnnonce(lecteur.lire(url, html));
  },
};

export const verificateurWeb: VerificateurEnLigne = {
  async verifier(url) {
    try {
      const html = await fetchPublicPage(url, 4_000);
      const lecteur = LECTEURS.find((l) => l.accepte(new URL(url)));
      if (!lecteur) return { etat: "INCONNU" };
      if (lecteur.lirePrix) return { etat: "EN_LIGNE", prix: lecteur.lirePrix(html) };
      const a = lecteur.lire(url, html);
      return a.retiree ? { etat: "RETIREE" } : { etat: "EN_LIGNE", prix: a.prix };
    } catch (e) {
      return { etat: e instanceof AnnonceRetiree ? "RETIREE" : "INCONNU" };
    }
  },
};
