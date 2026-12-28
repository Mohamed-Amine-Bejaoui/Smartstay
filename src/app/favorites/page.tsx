import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Disponibilite } from "@/components/disponibilite";
import { Recherche } from "@/components/resultats";
import { getUserId } from "@/lib/session";
import { serviceFavoris, serviceOffres } from "@/services/container";
import { removeFavoriteAction } from "../actions";

export const metadata: Metadata = { title: "Mes favoris" };

function siteName(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Annonce";
  }
}

const ETATS = {
  EN_LIGNE: { texte: "Toujours en ligne", classe: "bon" },
  RETIREE: { texte: "Retirée : sans doute louée", classe: "trop-cher" },
  INCONNU: { texte: "Non vérifiée : ouvrez l'annonce pour voir", classe: "neutre" },
} as const;

async function Liste({ liens }: { liens: string[] }) {
  return (
    <div className="list">
      {(await serviceOffres.etatsLiens(liens)).map(({ sourceUrl, etat, offre }) => {
        const nom = offre ? offre.titre.normalize("NFKC") : siteName(sourceUrl);
        return (
          <div className={`fav ${etat === "RETIREE" ? "retiree" : ""}`} key={sourceUrl}>
            <div className="fav-main">
              <span className={`verdict-tag ${ETATS[etat].classe}`}>{ETATS[etat].texte}</span>
              <div>
                {etat === "RETIREE" ? <strong>{nom}</strong> : <Link href={`/analyze?url=${encodeURIComponent(sourceUrl)}`}>{nom}</Link>}
              </div>
              <p>{offre ? `${offre.prix.toLocaleString("fr-FR")} DT par mois · ${offre.lieuAffiche || offre.quartier} · ${offre.sourceNom}` : sourceUrl}</p>
              {etat === "EN_LIGNE" && <Disponibilite publieLe={offre?.publieLe ?? null} />}
            </div>
            <form action={removeFavoriteAction}>
              <input type="hidden" name="sourceUrl" value={sourceUrl} />
              <button type="submit" className="btn btn-danger btn-sm">Retirer</button>
            </form>
          </div>
        );
      })}
    </div>
  );
}

export default async function Favorites() {
  const userId = (await getUserId())!; // middleware guarantees a session
  const favoris = await serviceFavoris.listerFavoris(userId);

  return (
    <>
      <div className="page-head">
        <h1>Mes favoris</h1>
        <p>Les annonces que vous avez enregistrées. Nous vérifions ici si elles sont toujours en ligne. Ouvrez-en une pour revoir son analyse.</p>
      </div>

      {favoris.length === 0 ? (
        <div className="empty">
          <h2>Aucun favori pour le moment</h2>
          <p>Analysez une annonce, puis ajoutez-la à vos favoris pour la retrouver ici.</p>
          <Link href="/analyze" className="btn">Analyser une annonce</Link>
        </div>
      ) : (
        <Suspense fallback={<Recherche texte="Vérification de vos favoris…" />}>
          <Liste liens={favoris.map((f) => f.sourceUrl)} />
        </Suspense>
      )}
    </>
  );
}
