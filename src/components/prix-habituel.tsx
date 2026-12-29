import type { CriteresRecherche, PrixHabituel } from "@/domain/types";
import { enTitre, gouvernoratDe } from "@/lib/criteres";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

function resume(c: CriteresRecherche): string {
  const bien = c.typeBien === "Villa" ? "une maison / villa" : c.typeBien === "Appartement" ? "un appartement" : "un logement";
  const details = [
    c.surfaceMin ? `d'au moins ${c.surfaceMin} m²` : "",
    c.chambresMin ? `avec au moins ${c.chambresMin} chambre${c.chambresMin > 1 ? "s" : ""}` : "",
    c.meuble === undefined ? "" : c.meuble ? "(meublé)" : "(vide)",
    c.quartier ? `à ${enTitre(c.quartier)}` : `dans le ${gouvernoratDe(c.gouvernorat!)}`,
  ];
  return [bien, ...details].filter(Boolean).join(" ");
}

/** Usual rent for the search, above the offers. */
export function PrixHabituelRecherche({ c, p }: { c: CriteresRecherche; p: PrixHabituel }) {
  if (p.source === "LIEU_INCONNU") {
    return <p className="notice simple lieu-inconnu">Nous ne connaissons pas « {c.quartier} ». Vérifiez l'orthographe, ou choisissez un nom dans la liste des quartiers.</p>;
  }
  return (
    <aside className="market">
      <span className="tag">Prix habituel pour votre recherche</span>
      <p className="price">{fmt(p.prix)} DT <small>par mois</small></p>
      <p className="muted">
        {p.source === "ANNONCES" ? (
          <>Pour {resume(c)}, la moitié des {p.annonces} annonces demande moins que ce prix, l'autre moitié demande plus.{" "}
            {p.annonces >= 10 ? "La plupart des loyers vont" : "Les loyers vont"} de {fmt(p.bas)} à {fmt(p.haut)} DT.</>
        ) : (
          <>Estimation de notre IA pour {resume(c)} : nous avons trop peu d'annonces en ligne pour comparer. Le loyer est
            généralement entre {fmt(p.bas)} et {fmt(p.haut)} DT.</>
        )}
        {p.haut > 3 * p.bas && !(c.typeBien && c.chambresMin) ? ` Choisissez ${!c.typeBien && !c.chambresMin ? "un type et un nombre de chambres" : !c.typeBien ? "un type de logement" : "un nombre de chambres"} pour un prix plus précis.` : ""}
        {c.budgetMax && c.budgetMax < p.bas ? " Votre budget est en dessous de ces prix : vous trouverez peu d'offres." : ""}
      </p>
    </aside>
  );
}
