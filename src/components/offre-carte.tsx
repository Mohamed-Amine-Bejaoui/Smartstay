import Link from "next/link";
import type { OffreNotee, PositionPrix } from "@/domain/types";
import { joursDepuis } from "@/lib/anciennete";
import { phrasesAlertes } from "@/services/alertes";
import { noteConfiance, raisonConfiance, SITES_CONNUS } from "@/services/confiance";
import { BoutonGarder } from "./bouton-garder";
import { BoutonComparer } from "./comparateur";
import { Disponibilite } from "./disponibilite";
import { BarrePrix, Fiabilite, Verdict } from "./indicateurs";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
const MEDAILLES = ["or", "argent", "bronze"];

function publieIlYA(d: Date | null): string | null {
  const jours = joursDepuis(d);
  if (jours == null) return null;
  return jours <= 0 ? "Publiée aujourd'hui" : jours === 1 ? "Publiée hier" : `Publiée il y a ${jours} jours`;
}

export function OffreCarte({ offre: o, rang, garde }: { offre: OffreNotee; rang?: number; garde: boolean }) {
  const ecartPct = Math.round(o.ecart * 100);
  const economie = Math.round(o.estimation - o.prix);
  const entree = {
    annoncesQuartier: o.annoncesQuartier, surfaceM2: o.surfaceM2, chambres: o.chambres,
    sallesDeBain: o.sallesDeBain, siteConnu: SITES_CONNUS.has(o.sourceNom),
  };
  const details = [
    o.typeBien === "Villa" ? "Maison / villa" : "Appartement",
    o.surfaceM2 ? `${fmt(o.surfaceM2)} m²` : null,
    o.chambres != null ? `${o.chambres} chambre${o.chambres > 1 ? "s" : ""}` : null,
    o.meuble === true ? "Meublé" : o.meuble === false ? "Vide" : null,
  ].filter(Boolean) as string[];

  return (
    <article className="deal">
      <div className="deal-media">
        {o.imageUrl ? (
          // photos stay on the source site; no referrer is sent to it
          <img src={o.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <div className="deal-placeholder" aria-hidden="true">{o.typeBien === "Villa" ? "🏡" : "🏢"}</div>
        )}
        {rang && <span className={`deal-rank ${MEDAILLES[rang - 1] ?? ""}`}>N° {rang}</span>}
        {ecartPct <= -3 && <span className="deal-badge">{Math.abs(ecartPct)} % moins cher</span>}
      </div>

      <div className="deal-body">
        <p className="deal-place">📍 {o.lieuAffiche || o.quartier}</p>
        <h3>{o.titre.normalize("NFKC")}</h3>
        <ul className="chips">
          {details.map((d) => <li key={d}>{d}</li>)}
        </ul>

        <div className="deal-verdict">
          <Verdict ecart={o.ecart} position={o.positionPrix as PositionPrix} />
        </div>

        <div className="deal-prices">
          <p className="deal-price"><strong>{fmt(o.prix)} DT</strong> <small>par mois</small></p>
          <p className="deal-estimate">Prix habituel pour ce logement : <b>{fmt(o.estimation)} DT</b></p>
          {economie > 0 && <p className="deal-saving">Environ {fmt(economie)} DT de moins que le prix habituel estimé</p>}
        </div>

        {phrasesAlertes(o).map((a) => <p key={a} className="dispo ancienne"><strong>Attention</strong> : {a}</p>)}

        <BarrePrix prix={o.prix} estimation={o.estimation} bas={o.estimationBas} haut={o.estimationHaut} />

        <Fiabilite note={noteConfiance(entree)} raison={raisonConfiance(entree)} />

        <p className="deal-meta">{[publieIlYA(o.publieLe), `sur ${o.sourceNom}`].filter(Boolean).join(" · ")}</p>
        <Disponibilite publieLe={o.publieLe} />

        <div className="deal-actions">
          <a className="btn btn-sm" href={o.sourceUrl} target="_blank" rel="noopener noreferrer">Voir l'annonce ↗</a>
          <Link className="btn btn-ghost btn-sm" href={`/analyze?url=${encodeURIComponent(o.sourceUrl)}`}>Détails du prix</Link>
          <BoutonGarder sourceUrl={o.sourceUrl} garde={garde} petit />
          <BoutonComparer id={o.id} titre={o.titre} />
        </div>
      </div>
    </article>
  );
}
