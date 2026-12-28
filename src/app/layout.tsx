import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { getUserId } from "@/lib/session";
import { BarreComparer } from "@/components/comparateur";
import { logoutAction } from "./actions";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Figtree({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "SmartStay Tunis", template: "%s | SmartStay Tunis" },
  description: "Découvrez si le loyer d'une location longue durée en Tunisie est en dessous, dans ou au-dessus du marché.",
};

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M4 26V13a10 10 0 0 1 20 0v13z" fill="#1b5ca8" />
      <path d="M9 26V14a5 5 0 0 1 10 0v12z" fill="#fff" />
      <circle cx="14" cy="14" r="1.8" fill="#e3a02d" />
    </svg>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const userId = await getUserId();
  return (
    <html lang="fr" className={`${display.variable} ${body.variable}`}>
      <body>
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <header className="site-header">
          <div className="inner">
            <Link href="/" className="brand"><Logo />SmartStay Tunis</Link>
            <nav className="nav" aria-label="Navigation principale">
              <Link href="/recherche">Meilleures offres</Link>
              <Link href="/analyze">Évaluer un lien</Link>
              {userId ? (
                <>
                  <Link href="/favorites">Favoris</Link>
                  <form action={logoutAction} className="inline-form">
                    <button type="submit" className="btn btn-ghost btn-sm">Se déconnecter</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login">Se connecter</Link>
                  <Link href="/register" className="btn btn-sm">Créer un compte</Link>
                </>
              )}
            </nav>
          </div>
        </header>
        <main id="contenu">{children}</main>
        <BarreComparer />
        <footer className="site-footer">
          <div className="inner">
            <p>SmartStay Tunis estime les loyers mensuels des locations longue durée grâce à un modèle entraîné sur des milliers d'annonces.</p>
            <p>Estimation indicative : vérifiez toujours l'annonce d'origine avant de vous engager.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
