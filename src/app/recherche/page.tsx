import type { Metadata } from "next";
import { Suspense } from "react";
import { FormulaireRecherche } from "@/components/formulaire-recherche";
import { Recherche, Resultats } from "@/components/resultats";
import { VoletRecherche } from "@/components/volet-recherche";
import { aDesCriteres, lireCriteres, type ParamsRecherche } from "@/lib/criteres";
import { listerLieux } from "@/providers/estimation";

export const metadata: Metadata = { title: "Meilleures offres" };
export const dynamic = "force-dynamic";

export default async function PageRecherche({ searchParams }: { searchParams: Promise<ParamsRecherche> }) {
  const params = await searchParams;
  const criteres = lireCriteres(params);
  const formulaire = <FormulaireRecherche lieux={await listerLieux()} valeurs={params} />;

  return (
    <>
      <div className={`page-head${aDesCriteres(criteres) ? " apres-recherche" : ""}`}>
        <h1>Trouver les meilleures offres</h1>
        <p>
          Dites-nous ce que vous cherchez. Nous comparons chaque annonce récente au prix habituel d'un logement
          comparable et vous montrons les meilleures affaires, toutes vérifiées en direct.
        </p>
      </div>

      {aDesCriteres(criteres) ? <VoletRecherche key={JSON.stringify(params)}>{formulaire}</VoletRecherche> : formulaire}

      <Suspense fallback={<Recherche texte="Nous cherchons les dernières annonces sur Tayara et Mubawab…" />}>
        <Resultats criteres={criteres} params={params} />
      </Suspense>
      <p className="fine-print">
        Comment lire une offre : le « prix habituel pour ce logement » est ce que coûte en général un logement comparable (même quartier,
        surface, chambres, équipements), calculé par notre IA à partir de milliers d'annonces. C'est une estimation,
        pas une certitude : la fiabilité indique, sur 100 estimations du même type, combien tombent à moins de 30 % du
        vrai loyer (vert = environ 73, jaune = environ 67, rouge = environ 58). Une belle affaire peut donc aussi cacher un
        défaut que l'IA ne voit pas. Les annonces anciennes, en sous-sol ou dont le texte contredit la fiche sont classées plus bas. Ne sont pas affichées : les offres beaucoup trop bon marché pour être vraies
        (erreur ou arnaque possible) et les locations limitées à l'année scolaire. Vérifiez toujours
        l'annonce d'origine avant de payer quoi que ce soit.
      </p>
    </>
  );
}
