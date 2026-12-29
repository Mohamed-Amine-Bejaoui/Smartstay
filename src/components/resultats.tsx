import Link from "next/link";
import type { CriteresRecherche } from "@/domain/types";
import { aDesCriteres, gouvernoratDe, lireTri, type ParamsRecherche } from "@/lib/criteres";
import { liensGardes } from "@/lib/favoris";
import { serviceOffres, serviceRechercheDirecte } from "@/services/container";
import { OffreCarte } from "./offre-carte";
import { PrixHabituelRecherche } from "./prix-habituel";
import { VoirPlus } from "./voir-plus";

const TRIS = { affaire: "Meilleures affaires", prix: "Moins chères", surface: "Plus grandes", recent: "Plus récentes" } as const;

export function Recherche({ texte }: { texte: string }) {
  return (
    <div className="recherche-en-cours" role="status">
      <span className="tourne" aria-hidden="true" />
      <p><strong>{texte}</strong><br />Quelques secondes : nous vérifions que chaque annonce est toujours en ligne.</p>
    </div>
  );
}

/** Looks for new ads on the source sites, then shows the offers that match, all confirmed online. */
export async function Resultats({ criteres, params }: { criteres: CriteresRecherche; params: ParamsRecherche }) {
  const tri = lireTri(params.tri);
  const direct = await serviceRechercheDirecte.actualiser(criteres, await serviceOffres.gouvernorats(criteres));
  const [{ offres, total, nonVerifiees }, prix, gardes] = await Promise.all([serviceOffres.meilleures(criteres, 5, tri), serviceOffres.prixHabituel(criteres), liensGardes()]);
  const lien = (t: string) => `/recherche?${new URLSearchParams({ ...params, tri: t } as Record<string, string>)}`;

  return (
    <>
    {prix && <PrixHabituelRecherche c={criteres} p={prix} />}
    <section className="deals-section" aria-labelledby="titre-top">
      <div className="deals-head">
        <h2 id="titre-top">{tri !== "affaire" ? "Offres trouvées" : aDesCriteres(criteres) ? "Top 5 pour votre recherche" : "Top 5 du moment"}</h2>
        {total > 0 && <p className="muted">{total} offre{total > 1 ? "s" : ""} correspondante{total > 1 ? "s" : ""}</p>}
      </div>
      {direct.muets.length < 2 && <p className="direct">
        <span aria-hidden="true">●</span> Recherche en direct sur Tayara et Mubawab (il y a moins de 10 minutes)
        {direct.nouvelles > 0 && <> : <strong>{direct.nouvelles} nouvelle{direct.nouvelles > 1 ? "s" : ""} annonce{direct.nouvelles > 1 ? "s" : ""}</strong> ajoutée{direct.nouvelles > 1 ? "s" : ""}</>}
        {offres.length > 0 && <>. Les offres affichées viennent d'être vérifiées.</>}
      </p>}
      {(direct.muets.length > 0 || nonVerifiees > 0) && (
        <p className="notice simple">
          {direct.muets.length > 0 ? `${direct.muets.join(" et ")} ne répond${direct.muets.length > 1 ? "ent" : ""} pas en ce moment.` : "Un des sites répond mal en ce moment."}
          {nonVerifiees > 0 && ` ${nonVerifiees} offre${nonVerifiees > 1 ? "s" : ""} que nous n'avons pas pu vérifier ${nonVerifiees > 1 ? "ne sont pas affichées" : "n'est pas affichée"}.`} Réessayez dans quelques minutes.
        </p>
      )}
      {total > 1 && (
        <nav className="tris" aria-label="Trier les offres">
          {Object.entries(TRIS).map(([t, nom]) => <a key={t} href={lien(t)} aria-current={t === tri ? "true" : undefined}>{nom}</a>)}
        </nav>
      )}

      {offres.length === 0 ? (
        <div className="empty">
          <h2>Aucune offre ne correspond</h2>
          <p>
            {criteres.quartier && criteres.gouvernorat
              ? `Aucune offre pour « ${criteres.quartier} » dans le ${gouvernoratDe(criteres.gouvernorat)} avec ces critères. Vérifiez que le quartier est bien dans ce gouvernorat, ou élargissez votre recherche.`
              : "Élargissez votre recherche (autre quartier, budget plus élevé) ou analysez directement une annonce."}
          </p>
          <Link href="/analyze" className="btn btn-ghost">Analyser une annonce</Link>
        </div>
      ) : (
        <>
          <div className="deals">
            {offres.map((o, i) => <OffreCarte key={o.id} offre={o} rang={tri === "affaire" ? i + 1 : undefined} garde={gardes.has(o.sourceUrl)} />)}
          </div>
          <VoirPlus params={params} montrees={offres.map((o) => o.id)} restantes={Math.max(0, total - offres.length)} />
        </>
      )}
    </section>
    </>
  );
}
