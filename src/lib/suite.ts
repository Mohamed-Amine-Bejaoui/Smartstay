/** Page to open after login. Only our own pages are accepted (never an outside address). */
export function lireSuite(v: unknown): string | null {
  return typeof v === "string" && v.length < 3000 && /^\/(analyze|recherche|favorites)(\?[^\\]*)?$/.test(v) ? v : null;
}
