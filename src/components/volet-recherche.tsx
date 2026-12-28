"use client";
import { useState, type ReactNode } from "react";

/** On a phone the form is folded once a search is made, so the offers come first. Always open on larger screens (see .volet). */
export function VoletRecherche({ children }: { children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className={`volet${ouvert ? " ouvert" : ""}`}>
      <button type="button" className="btn btn-ghost volet-bouton" aria-expanded={ouvert} aria-controls="volet-formulaire" onClick={() => setOuvert(!ouvert)}>
        {ouvert ? "Fermer" : "Modifier ma recherche"}
      </button>
      <noscript><style>{".volet .volet-contenu{display:block!important}.volet-bouton{display:none!important}"}</style></noscript>
      <div id="volet-formulaire" className="volet-contenu">{children}</div>
    </div>
  );
}
