import type * as cheerio from "cheerio";
import type { TypeBien } from "@/domain/types";

/** "1 500 DT" -> 1500, "120,5" -> 120.5, anything else -> null. */
export function nombre(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const m = String(v ?? "")
    .replace(/[\s  ]/g, "")
    .match(/\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Lower-case text without accents, for keyword checks. */
export function sansAccents(s: string): string {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Furnished status from the ad text: true / false / null (not stated). */
export function meubleDepuisTexte(texte: string): boolean | null {
  const t = sansAccents(texte);
  if (/non[\s-]*meubl|(sans|pas)\s+(de\s+)?meubl|\bvide\b|unfurnished|غير مفروش/.test(t)) return false;
  if (/\bmeubl|furnished|مفروش/.test(t)) return true;
  return null;
}

/**
 * Sites and sellers often file a flat under "villas et maisons". The title wins when it is clear
 * ("S+2", "Rez-de-chaussée s2", "penthouse"; S+4 and more is usually a house), unless it also says villa or house ("étage de villa" stays a house).
 */
export function typeDepuisTitre(type: TypeBien, titre: string): TypeBien {
  const t = sansAccents(titre);
  const maison = /\bvillas?\b|\bmaisons?\b|\bdar\b|فيلا|منزل|دار/.test(t);
  const appartement = /\bappart|\bstudios?\b|\bpenthouse\b|\bs ?(\+|plus)? ?[0-3]\b|\brez[ -]de[ -]chaussee\b|شقة|استديو|ستوديو/.test(t);
  return type === "Villa" && appartement && !maison ? "Appartement" : type;
}

/** True when the title announces a studio (one room). The AI prices studios apart from other apartments. */
export function estStudio(a: { titre: string; typeBien: string; chambres: number | null }): boolean {
  return a.typeBien === "Appartement" && (a.chambres ?? 0) < 3 && /\bstudios?\b|\bs ?(\+|plus) ?0\b|استديو|ستوديو/.test(sansAccents(a.titre));
}

/** All JSON-LD objects of the page (handles arrays and @graph). */
export function jsonLd($: cheerio.CheerioAPI): any[] {
  const items: any[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).text());
      const list = Array.isArray(data) ? data : data?.["@graph"] ?? [data];
      items.push(...list);
    } catch {
      /* malformed block: ignore */
    }
  });
  return items;
}

/** Next.js page data (`__NEXT_DATA__`), or null. */
export function nextData(html: string): any | null {
  try {
    // cut out of the page directly: building the whole page tree is many times slower
    const balise = html.indexOf('id="__NEXT_DATA__"');
    const debut = html.indexOf(">", balise) + 1;
    return balise < 0 ? null : JSON.parse(html.slice(debut, html.indexOf("</script>", debut)));
  } catch {
    return null;
  }
}

export const nomSite = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/**
 * "S+2" in the title = 2 bedrooms. The rooms field often counts the living room as well, so the title wins.
 * Left alone: studios (S+0) and titles that name several homes.
 */
export function chambresDepuisTitre(titre: string, chambres: number | null): number | null {
  const n = new Set([...sansAccents(titre).matchAll(/\bs ?(?:\+|plus)? ?([0-6])\b(?! ?(?:\+|m2|m²|dt))/g)].map((m) => Number(m[1])));
  const [seul] = n;
  return n.size === 1 && seul! > 0 ? seul! : chambres;
}

/** Drops values no real home has (e.g. "1 m²", "40 chambres"): they are typos and would mislead the model and the display. */
export function nettoyerAnnonce<T extends { titre: string; surfaceM2: number | null; chambres: number | null; sallesDeBain: number | null }>(a: T): T {
  const ok = (v: number | null, min: number, max: number) => (v != null && v >= min && v <= max ? v : null);
  return { ...a, surfaceM2: ok(a.surfaceM2, 15, 2000), chambres: ok(chambresDepuisTitre(a.titre, a.chambres), 0, 12), sallesDeBain: ok(a.sallesDeBain, 1, 10) };
}
