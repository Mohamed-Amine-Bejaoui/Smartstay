import type { Metadata } from "next";
import Link from "next/link";
import { lireSuite } from "@/lib/suite";
import { registerAction } from "../actions";

export const metadata: Metadata = { title: "Créer un compte" };

export default async function Register({ searchParams }: { searchParams: Promise<{ error?: string; suite?: string }> }) {
  const { error, suite: demande } = await searchParams;
  const suite = lireSuite(demande);
  return (
    <div className="auth">
      <div className="auth-card">
        <h1>Créer un compte</h1>
        <p className="muted">Analysez des annonces et gardez vos favoris au même endroit.</p>
        {error && <p className="alert" role="alert">{error}</p>}
        <form action={registerAction} className="stack">
          {suite && <input type="hidden" name="suite" value={suite} />}
          <div>
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div>
            <label htmlFor="mdp">Mot de passe</label>
            <input id="mdp" name="mdp" type="password" autoComplete="new-password" minLength={8} required />
            <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.85rem" }}>8 caractères minimum.</p>
          </div>
          <button type="submit" className="btn">Créer mon compte</button>
        </form>
      </div>
      <p className="auth-alt">Déjà inscrit ? <Link href={suite ? `/login?suite=${encodeURIComponent(suite)}` : "/login"}>Se connecter</Link></p>
    </div>
  );
}
