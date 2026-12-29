import type { CSSProperties } from "react";
import type { PositionPrix } from "@/domain/types";
import { niveauDepuisNote } from "@/services/confiance";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

/**
 * Plain-language verdict from the gap to the usual price (and the market range for the extremes).
 * "Prix normal" is +-15 %: the AI's typical error is ~16 %, so a smaller gap is not a real difference. Checked on 209
 * ads published after training against real comparable ads: "Bonne affaire" right 87 % (71 % with +-10 %).
 */
export function appreciation(ecart: number, position: PositionPrix): { texte: string; ton: string } {
  if (position === "EN_DESSOUS_MARCHE") return { texte: "Excellente affaire", ton: "excellent" };
  if (ecart <= -0.15) return { texte: "Bonne affaire", ton: "bon" };
  if (ecart < 0.15) return { texte: "Prix normal", ton: "normal" };
  if (position === "AU_DESSUS_MARCHE") return { texte: "Trop cher", ton: "trop-cher" };
  return { texte: "Un peu cher", ton: "cher" };
}

export function Verdict({ ecart, position, suspecte = false, scolaire = false }: {
  ecart: number; position: PositionPrix; suspecte?: boolean; scolaire?: boolean;
}) {
  const a = suspecte ? { texte: "Prix suspect", ton: "suspect" }
    : scolaire && ecart < 0 ? { texte: "Année scolaire seulement", ton: "cher" }
    : appreciation(ecart, position);
  return <span className={`verdict-tag ${a.ton}`}>{a.texte}</span>;
}

const NIVEAUX = {
  ELEVE: { cls: "haute", mot: "élevée" },
  MOYEN: { cls: "moyenne", mot: "moyenne" },
  FAIBLE: { cls: "faible", mot: "faible" },
} as const;

/** Reliability out of 100: green >= 70, yellow 60-69, red < 60, with the reason in one sentence. */
export function Fiabilite({ note, raison, compact = false }: { note: number; raison: string; compact?: boolean }) {
  const n = NIVEAUX[niveauDepuisNote(note)];
  return (
    <div className={`fiabilite ${n.cls}`} title={raison}>
      <div className="fiabilite-head">
        <span className="fiabilite-label">Fiabilité de l'estimation</span>
        <strong>{note}<small>/100</small></strong>
      </div>
      <div className="fiabilite-bar" role="img" aria-label={`Fiabilité ${note} sur 100, ${n.mot}`}>
        <i style={{ width: `${note}%` }} />
      </div>
      {!compact && <p className="fiabilite-raison">{raison}</p>}
    </div>
  );
}

/** Where this price sits compared with what similar homes usually cost. */
export function BarrePrix({ prix, estimation, bas, haut }: { prix: number; estimation: number; bas: number; haut: number }) {
  const pct = (v: number, min: number, max: number) => `${Math.min(max, Math.max(min, ((v - bas) / (haut - bas)) * 100)).toFixed(1)}%`;
  // marks may sit at the very ends; their text labels stay inside the card
  const pos = (v: number) => ({ "--pos": pct(v, 3, 97) }) as CSSProperties;
  const posTexte = (v: number) => ({ "--pos": pct(v, 16, 84) }) as CSSProperties;
  return (
    <div className="barre-prix" role="img"
         aria-label={`Ce prix : ${fmt(prix)} DT. Prix habituel : ${fmt(estimation)} DT. La plupart des logements comparables : ${fmt(bas)} à ${fmt(haut)} DT.`}>
      <div className="barre-haut" aria-hidden="true">
        <span style={posTexte(estimation)}>prix habituel {fmt(estimation)} DT</span>
      </div>
      <div className="barre-track" aria-hidden="true">
        <i className="barre-habituel" style={pos(estimation)} />
        <i className="barre-marqueur" style={pos(prix)} />
      </div>
      <div className="barre-bas" aria-hidden="true">
        <span style={posTexte(prix)}>ce prix {fmt(prix)} DT</span>
      </div>
      <div className="barre-legende" aria-hidden="true"><span>← moins cher</span><span>plus cher →</span></div>
    </div>
  );
}
