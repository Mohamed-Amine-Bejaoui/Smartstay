"use client";
import { useState, useTransition, type ReactNode } from "react";
import type { ParamsRecherche } from "@/lib/criteres";
import { voirPlusAction } from "@/app/recherche/actions";

/** "Voir plus" button: adds the next offers under the first ones. */
export function VoirPlus({ params, montrees, restantes }: { params: ParamsRecherche; montrees: string[]; restantes: number }) {
  const [ids, setIds] = useState(montrees);
  const [suites, setSuites] = useState<ReactNode[]>([]);
  const [reste, setReste] = useState(restantes);
  const [erreur, setErreur] = useState(false);
  const [enCours, demarrer] = useTransition();

  const charger = () => demarrer(async () => {
    setErreur(false);
    try {
      const r = await voirPlusAction(params, ids);
      setIds([...ids, ...r.ids]);
      setSuites([...suites, r.cartes]);
      setReste(r.ids.length ? r.restantes : 0);
    } catch {
      setErreur(true);
    }
  });

  return (
    <>
      {suites.length > 0 && <div className="deals suite" aria-live="polite">{suites.map((s, i) => <div key={i} className="deals-lot">{s}</div>)}</div>}
      {erreur && <p className="alert" role="alert">Impossible de charger la suite. Réessayez dans un instant.</p>}
      {reste > 0 ? (
        <div className="voir-plus">
          <button type="button" className="btn btn-ghost" onClick={charger} disabled={enCours}>
            {enCours ? "Vérification des annonces…" : "Voir plus d'offres"}
          </button>
          <span className="muted">encore environ {reste}</span>
        </div>
      ) : suites.length > 0 && <p className="muted voir-plus">Vous avez vu toutes les offres correspondantes.</p>}
    </>
  );
}
