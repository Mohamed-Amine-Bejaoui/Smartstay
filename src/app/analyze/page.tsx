import type { Metadata } from "next";
import type { AnnonceNormalisee, ResultatAnalyse } from "@/domain/types";
import { serviceAnalyseLien, serviceOffres } from "@/services/container";
import { Disponibilite } from "@/components/disponibilite";
import { BoutonComparer } from "@/components/comparateur";
import { BarrePrix, Fiabilite, Verdict } from "@/components/indicateurs";
import { AnnonceRetiree } from "@/providers/interfaces";
import { BoutonGarder } from "@/components/bouton-garder";
import { liensGardes } from "@/lib/favoris";

export const metadata: Metadata = { title: "Analyser une annonce" };

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

function caracteristiques(a: AnnonceNormalisee): string[] {
  const lieu = [a.delegation, a.gouvernorat].filter((x, i, all) => x && all.indexOf(x) === i).join(", ");
  return [
    lieu,
    a.typeBien !== "Autre" ? a.typeBien : "",
    a.surfaceM2 ? `${fmt(a.surfaceM2)} m²` : "",
    a.chambres != null ? `${a.chambres} chambre${a.chambres > 1 ? "s" : ""}` : "",
    a.sallesDeBain ? `${a.sallesDeBain} salle${a.sallesDeBain > 1 ? "s" : ""} de bain` : "",
    a.meuble === true ? "Meublé" : a.meuble === false ? "Vide" : "",
  ].filter(Boolean);
}

export default async function Analyze({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { url } = await searchParams;

  let resultat: ResultatAnalyse | null = null;
  let erreur: string | null = null;
  if (url) {
    try {
      resultat = await serviceAnalyseLien.analyser(url);
    } catch (e) {
      erreur = e instanceof AnnonceRetiree
        ? "Cette annonce n'est plus en ligne : le logement a sans doute été loué, ou l'annonce supprimée."
        : "Impossible de lire cette annonce. Vérifiez le lien ou essayez une annonce Tayara ou Mubawab.";
    }
  }
  const annonce = resultat?.annonce;
  const gardes = await liensGardes();
  const offre = resultat?.statut === "EVALUEE" ? await serviceOffres.parUrl(resultat.annonce.sourceUrl).catch(() => null) : null;

  return (
    <>
      <div className="page-head">
        <h1>Analyser une annonce</h1>
        <p>
          Collez le lien d'une annonce de <strong>location longue durée</strong> (Tayara, Mubawab…) : notre modèle
          compare le loyer demandé au prix habituel d'un logement comparable et vous dit si c'est une bonne affaire.
        </p>
      </div>

      <form method="GET" className="row">
        <input name="url" type="url" placeholder="https://… lien de l'annonce" aria-label="Lien de l'annonce" defaultValue={url} required />
        <button type="submit" className="btn">Analyser l'annonce</button>
      </form>

      {erreur && <p className="alert" role="alert" style={{ marginTop: "1.25rem" }}>{erreur}</p>}

      {resultat && annonce && (
        <article className="result">
          <div className="result-head">
            <div>
              <h2>{annonce.titre.normalize("NFKC") || "Annonce"}</h2>
              <ul className="chips">
                {caracteristiques(annonce).map((d) => <li key={d}>{d}</li>)}
              </ul>
            </div>
            {resultat.statut !== "REFUSEE" && annonce.prix != null && (
              <p className="price">{fmt(annonce.prix)} DT <small>par mois</small></p>
            )}
          </div>

          {resultat.statut === "REFUSEE" && (
            <div className="verdict">
              <span className="verdict-tag neutre">Annonce non évaluable</span>
              <p role="status">{resultat.message}</p>
            </div>
          )}

          {resultat.statut === "INDISPONIBLE" && (
            <p className="alert" role="alert" style={{ marginTop: "1.25rem" }}>{resultat.message}</p>
          )}

          {resultat.statut === "EVALUEE" && (
            <>
              <div className="verdict">
                <Verdict ecart={resultat.evaluation.ecart} position={resultat.evaluation.positionPrix}
                         suspecte={resultat.evaluation.suspecte} scolaire={resultat.evaluation.scolaire} />
                <p>{resultat.evaluation.explication}</p>
                <BarrePrix prix={annonce.prix!} estimation={resultat.evaluation.estimation.estimation}
                           bas={resultat.evaluation.estimation.bas} haut={resultat.evaluation.estimation.haut} />
              </div>

              <dl className="facts">
                <div><dt>Prix demandé</dt><dd>{fmt(annonce.prix!)} DT/mois</dd></div>
                <div><dt>Prix habituel estimé</dt><dd>{fmt(resultat.evaluation.estimation.estimation)} DT/mois</dd></div>
                <div><dt>8 logements comparables sur 10</dt><dd>{fmt(resultat.evaluation.estimation.bas)} – {fmt(resultat.evaluation.estimation.haut)} DT</dd></div>
              </dl>

              <Fiabilite note={resultat.evaluation.noteConfiance} raison={resultat.evaluation.raisonConfiance} />

              {resultat.evaluation.avertissements.length > 0 && (
                <ul className="notice">
                  {resultat.evaluation.avertissements.map((w) => <li key={w}>{w}</li>)}
                </ul>
              )}
              <Disponibilite publieLe={annonce.publieLe} />
            </>
          )}

          <div className="result-actions">
            {resultat.statut === "EVALUEE" && (
              <BoutonGarder sourceUrl={annonce.sourceUrl} garde={gardes.has(annonce.sourceUrl)} />
            )}
            {offre && <BoutonComparer id={offre.id} titre={offre.titre} />}
            {/^https?:\/\//.test(annonce.sourceUrl) && (
              <a href={annonce.sourceUrl} target="_blank" rel="noopener noreferrer">Voir l'annonce sur {annonce.sourceNom}</a>
            )}
          </div>
        </article>
      )}
    </>
  );
}
