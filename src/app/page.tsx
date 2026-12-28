import Link from "next/link";
import { Suspense } from "react";
import { FormulaireRecherche } from "@/components/formulaire-recherche";
import { OffreCarte } from "@/components/offre-carte";
import { Recherche } from "@/components/resultats";
import { liensGardes } from "@/lib/favoris";
import { listerLieux } from "@/providers/estimation";
import { serviceOffres } from "@/services/container";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [lieux, total] = await Promise.all([listerLieux(), serviceOffres.compter()]);

  return (
    <>
      <section className="hero">
        <div>
          <h1>Trouvez la meilleure location au juste prix</h1>
          <p className="lead">
            Notre IA, entraînée sur des milliers d'annonces tunisiennes, estime le loyer de chaque offre et repère
            celles qui semblent en dessous du marché.
          </p>
          <FormulaireRecherche lieux={lieux} compact />
          <form action="/analyze" method="GET" className="row hero-form">
            <input name="url" type="url" placeholder="… ou collez le lien d'une annonce Tayara / Mubawab" aria-label="Lien de l'annonce" required />
            <button type="submit" className="btn btn-ghost">Évaluer ce lien</button>
          </form>
        </div>

        <aside className="verdict-card" aria-label="Ce que fait SmartStay">
          <span className="tag">Comment nous classons</span>
          <ol className="how">
            <li><b>Nous collectons</b> les annonces récentes de location longue durée.</li>
            <li><b>L'IA estime</b> le loyer juste de chacune (surface, pièces, quartier, équipements).</li>
            <li><b>Nous classons</b> les offres par écart avec le prix habituel estimé.</li>
          </ol>
          <dl className="facts">
            <div><dt>Offres suivies</dt><dd>{total.toLocaleString("fr-FR")}</dd></div>
            <div><dt>Annonces d'entraînement</dt><dd>4 769</dd></div>
          </dl>
        </aside>
      </section>

      <section className="deals-section" aria-labelledby="titre-top">
        <div className="deals-head">
          <h2 id="titre-top">Top 5 des affaires du moment</h2>
          <Link href="/recherche">Affiner ma recherche →</Link>
        </div>
        <Suspense fallback={<Recherche texte="Nous préparons les meilleures affaires…" />}>
          <Top5 />
        </Suspense>
      </section>
    </>
  );
}

async function Top5() {
  const [{ offres }, gardes] = await Promise.all([serviceOffres.meilleures({}, 5), liensGardes()]);
  return offres.length === 0 ? (
    <div className="empty">
      <h2>Aucune offre pour le moment</h2>
      <p>Faites une recherche : nous irons chercher les annonces du moment. Vous pouvez aussi évaluer une annonce à partir de son lien.</p>
    </div>
  ) : (
    <div className="deals">
      {offres.map((o, i) => <OffreCarte key={o.id} offre={o} rang={i + 1} garde={gardes.has(o.sourceUrl)} />)}
    </div>
  );
}
