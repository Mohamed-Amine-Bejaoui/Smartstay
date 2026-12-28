import Link from "next/link";

export default function PageIntrouvable() {
  return (
    <div className="empty">
      <h1>Page introuvable</h1>
      <p>Cette page n'existe pas ou n'existe plus.</p>
      <Link href="/recherche" className="btn">Voir les meilleures offres</Link>
    </div>
  );
}
