import type { Metadata } from "next";
import Link from "next/link";
import { lireSuite } from "@/lib/suite";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Se connecter" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; suite?: string }> }) {
  const { error, suite: demande } = await searchParams;
  const suite = lireSuite(demande);
  return (
    <div className="auth">
      <div className="auth-card">
        <h1>Se connecter</h1>
        <p className="muted">Retrouvez vos analyses et vos favoris.</p>
        {error && <p className="alert" role="alert">{error}</p>}
        <form action={loginAction} className="stack">
          {suite && <input type="hidden" name="suite" value={suite} />}
          <div>
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div>
            <label htmlFor="mdp">Mot de passe</label>
            <input id="mdp" name="mdp" type="password" autoComplete="current-password" required />
          </div>
          <button type="submit" className="btn">Se connecter</button>
        </form>
      </div>
      <p className="auth-alt">Pas encore de compte ? <Link href={suite ? `/register?suite=${encodeURIComponent(suite)}` : "/register"}>Créer un compte</Link></p>
    </div>
  );
}
