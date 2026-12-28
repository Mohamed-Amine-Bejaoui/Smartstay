"use client";
import { useActionState } from "react";
import { basculerFavoriAction } from "@/app/actions";

/** Keeps an offer in the favourites, or removes it, and shows which of the two is the case. */
export function BoutonGarder({ sourceUrl, garde, petit = false }: { sourceUrl: string; garde: boolean; petit?: boolean }) {
  const [estGarde, action, enCours] = useActionState(basculerFavoriAction, garde);
  return (
    <form action={action}>
      <input type="hidden" name="sourceUrl" value={sourceUrl} />
      <button type="submit" className={`btn btn-ghost btn-garder${petit ? " btn-sm" : ""}${estGarde ? " choisi" : ""}`} aria-pressed={estGarde} disabled={enCours}
              title={estGarde ? "Retirer de mes favoris" : "Garder cette offre dans mes favoris"}>
        {enCours ? "Un instant…" : estGarde ? "♥ Gardé" : "♡ Garder"}
      </button>
    </form>
  );
}
