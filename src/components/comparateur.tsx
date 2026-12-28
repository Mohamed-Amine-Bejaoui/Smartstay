"use client";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const MAX = 4;
const CLE = "smartstay-comparer";
const EVENEMENT = "smartstay-comparer";

interface Choix { id: string; titre: string }

const lireTexte = () => {
  try {
    return localStorage.getItem(CLE) ?? "[]";
  } catch {
    return "[]"; // storage blocked by the browser
  }
};
function lire(): Choix[] {
  try {
    const v = JSON.parse(lireTexte());
    return Array.isArray(v) ? v.filter((x) => typeof x?.id === "string" && typeof x?.titre === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function ecrire(choix: Choix[]) {
  try {
    localStorage.setItem(CLE, JSON.stringify(choix));
  } catch {
    /* storage blocked: the selection cannot be kept */
  }
  window.dispatchEvent(new Event(EVENEMENT));
}
function abonner(f: () => void) {
  window.addEventListener(EVENEMENT, f);
  window.addEventListener("storage", f); // another tab
  return () => {
    window.removeEventListener(EVENEMENT, f);
    window.removeEventListener("storage", f);
  };
}
function useChoix(): Choix[] {
  const texte = useSyncExternalStore(abonner, lireTexte, () => "[]");
  return texte === "[]" ? [] : lire();
}

/** Adds an offer to the comparison, or removes it. */
export function BoutonComparer({ id, titre }: Choix) {
  const choix = useChoix();
  const choisi = choix.some((c) => c.id === id);
  const plein = !choisi && choix.length >= MAX;
  return (
    <button type="button" className={`btn btn-ghost btn-sm btn-comparer${choisi ? " choisi" : ""}`} aria-pressed={choisi} disabled={plein}
            title={plein ? `Vous pouvez comparer ${MAX} logements au maximum` : undefined}
            onClick={() => ecrire(choisi ? lire().filter((c) => c.id !== id) : [...lire(), { id, titre }].slice(0, MAX))}>
      {choisi ? "✓ À comparer" : plein ? `Maximum ${MAX} choisis` : "⇄ Comparer"}
    </button>
  );
}

/** Bar at the bottom of the screen while offers are selected. */
export function BarreComparer() {
  const choix = useChoix();
  const page = usePathname();
  if (choix.length === 0 || page === "/comparer") return null;
  return (
    <div className="barre-comparer" role="region" aria-label="Logements à comparer">
      <div className="inner">
        <p aria-live="polite">
          <strong>{choix.length} logement{choix.length > 1 ? "s" : ""} choisi{choix.length > 1 ? "s" : ""}</strong>
          {choix.length === 1 && <span> · choisissez-en au moins un autre</span>}
        </p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => ecrire([])}>Vider</button>
        {choix.length > 1 && <a className="btn btn-sm" href={`/comparer?ids=${choix.map((c) => c.id).join(",")}`}>Comparer</a>}
      </div>
    </div>
  );
}

/** Removes one offer from the comparison page and from the selection. */
export function RetirerDuComparatif({ id, ids }: { id: string; ids: string[] }) {
  return (
    <button type="button" className="lien-retirer" onClick={() => {
      ecrire(lire().filter((c) => c.id !== id));
      window.location.assign(`/comparer?ids=${ids.filter((x) => x !== id).join(",")}`);
    }}>Retirer</button>
  );
}
