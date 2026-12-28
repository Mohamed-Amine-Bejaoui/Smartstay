import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { RetirerDuComparatif } from "@/components/comparateur";
import { Verdict } from "@/components/indicateurs";
import type { OffreNotee, PositionPrix } from "@/domain/types";
import { equipements, lireIds, meilleureValeur, plusAvantageuse, prixAuM2 } from "@/lib/comparaison";
import { phrasesAlertes } from "@/services/alertes";
import { niveauDepuisNote, noteConfiance, SITES_CONNUS } from "@/services/confiance";
import { serviceOffres } from "@/services/container";

export const metadata: Metadata = { title: "Comparer des logements" };
export const dynamic = "force-dynamic";

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
const NON_PRECISE = <span className="muted">Non précisé</span>;
const NIVEAU = { ELEVE: "haute", MOYEN: "moyenne", FAIBLE: "faible" } as const;

const note = (o: OffreNotee) => noteConfiance({ ...o, siteConnu: SITES_CONNUS.has(o.sourceNom) });
function ecart(o: OffreNotee): string {
  const pct = Math.round(Math.abs(o.ecart) * 100);
  return pct < 3 ? "au même niveau" : `${pct} % ${o.ecart < 0 ? "moins cher" : "plus cher"}`;
}

function Ligne({ nom, offres, children, meilleure, mention }: {
  nom: string; offres: OffreNotee[]; children: (o: OffreNotee) => ReactNode; meilleure?: string | null; mention?: string;
}) {
  return (
    <tr>
      <th scope="row">{nom}</th>
      {offres.map((o) => (
        <td key={o.id} className={meilleure === o.id ? "meilleur" : undefined}>
          {children(o)}
          {meilleure === o.id && <small className="mention">{mention}</small>}
        </td>
      ))}
    </tr>
  );
}

export default async function Comparer({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = lireIds((await searchParams).ids);
  const offres = ids.length ? await serviceOffres.parIds(ids) : [];
  const gagnante = plusAvantageuse(offres);
  const noms = [...new Set(offres.flatMap((o) => equipements(o).filter((e) => e.present !== null).map((e) => e.nom)))];

  return (
    <>
      <div className="page-head">
        <h1>Comparer des logements</h1>
        <p>Les prix et les caractéristiques côte à côte, pour choisir plus facilement.</p>
      </div>

      {offres.length < 2 ? (
        <div className="empty">
          <h2>{offres.length === 1 ? "Il faut au moins deux logements" : "Aucun logement à comparer"}</h2>
          <p>Sur les offres qui vous plaisent, appuyez sur « ⇄ Comparer », puis sur « Comparer » en bas de l'écran.</p>
          <Link href="/recherche" className="btn">Voir les meilleures offres</Link>
        </div>
      ) : (
        <>
          <p className="bilan" role="status">
            {gagnante ? (
              <><strong>Le prix le plus avantageux : {gagnante.titre.normalize("NFKC")}</strong> à {fmt(gagnante.prix)} DT,{" "}
                {ecart(gagnante)} que le prix habituel estimé pour ce type de logement. Nous tenons compte de
                l'écart de prix et de la fiabilité de l'estimation. Cela ne tient pas compte de vos goûts
                ni de l'état réel du logement : visitez avant de décider.</>
            ) : (
              <>Aucun de ces logements ne se détache par son prix. Comparez plutôt la surface, le quartier et les équipements.</>
            )}
          </p>

          <div className="comparatif-cadre" tabIndex={0} role="region" aria-label="Tableau de comparaison">
            <table className="comparatif" style={{ "--n": offres.length } as CSSProperties}>
              <thead>
                <tr>
                  <td />
                  {offres.map((o) => (
                    <th scope="col" key={o.id}>
                      {o.imageUrl && <img src={o.imageUrl} alt="" referrerPolicy="no-referrer" />}
                      <span className="comparatif-titre">{o.titre.normalize("NFKC")}</span>
                      <RetirerDuComparatif id={o.id} ids={offres.map((x) => x.id)} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <Ligne nom="Loyer par mois" offres={offres} meilleure={meilleureValeur(offres, (o) => o.prix, "min")} mention="le moins cher">
                  {(o) => <strong className="comparatif-prix">{fmt(o.prix)} DT</strong>}
                </Ligne>
                <Ligne nom="Avis sur le prix" offres={offres}>
                  {(o) => o.retiree ? <span className="verdict-tag neutre">Plus en ligne</span>
                    : <Verdict ecart={o.ecart} position={o.positionPrix as PositionPrix} suspecte={o.suspecte} scolaire={o.scolaire} />}
                </Ligne>
                {offres.some((o) => phrasesAlertes(o).length > 0) && (
                  <Ligne nom="À vérifier" offres={offres}>{(o) => phrasesAlertes(o).join(" ") || "—"}</Ligne>
                )}
                <Ligne nom="Prix habituel estimé" offres={offres}>{(o) => <>{fmt(o.estimation)} DT <small className="muted">({ecart(o)})</small></>}</Ligne>
                <Ligne nom="Fiabilité de l'estimation" offres={offres}>
                  {(o) => <span className={`pastille ${NIVEAU[niveauDepuisNote(note(o))]}`}>{note(o)}/100</span>}
                </Ligne>
                <Ligne nom="Lieu" offres={offres}>{(o) => o.lieuAffiche || NON_PRECISE}</Ligne>
                <Ligne nom="Type" offres={offres}>{(o) => (o.typeBien === "Villa" ? "Maison / villa" : "Appartement")}</Ligne>
                <Ligne nom="Surface" offres={offres} meilleure={meilleureValeur(offres, (o) => o.surfaceM2, "max")} mention="le plus grand">
                  {(o) => (o.surfaceM2 ? `${fmt(o.surfaceM2)} m²` : NON_PRECISE)}
                </Ligne>
                <Ligne nom="Prix au m²" offres={offres} meilleure={meilleureValeur(offres, prixAuM2, "min")} mention="le plus bas">
                  {(o) => (prixAuM2(o) != null ? `${prixAuM2(o)!.toLocaleString("fr-FR")} DT` : NON_PRECISE)}
                </Ligne>
                <Ligne nom="Chambres" offres={offres}>{(o) => o.chambres ?? NON_PRECISE}</Ligne>
                <Ligne nom="Salles de bain" offres={offres}>{(o) => o.sallesDeBain ?? NON_PRECISE}</Ligne>
                <Ligne nom="Meublé" offres={offres}>{(o) => (o.meuble === true ? "Oui" : o.meuble === false ? "Non" : NON_PRECISE)}</Ligne>
                {noms.map((nom) => (
                  <Ligne key={nom} nom={nom} offres={offres}>
                    {(o) => {
                      const p = equipements(o).find((e) => e.nom === nom)!.present;
                      return p === true ? "✓ Oui" : p === false ? "Non" : NON_PRECISE;
                    }}
                  </Ligne>
                ))}
                <Ligne nom="Annonce" offres={offres}>
                  {(o) => o.retiree ? <span className="muted">Supprimée</span>
                    : <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer">Voir sur {o.sourceNom} ↗</a>}
                </Ligne>
              </tbody>
            </table>
          </div>
          <p className="fine-print">
            Les équipements sont lus dans le texte des annonces : « Non précisé » veut dire que l'annonce n'en parle pas,
            pas que l'équipement est absent. Demandez-le au propriétaire, et appelez-le pour confirmer la disponibilité. Pour partager cette comparaison, copiez l'adresse de la page.
          </p>
        </>
      )}
    </>
  );
}
