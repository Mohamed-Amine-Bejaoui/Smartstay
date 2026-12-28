"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { lireSuite } from "@/lib/suite";
import { createSession, destroySession, getUserId } from "@/lib/session";
import { serviceAuth, serviceFavoris } from "@/services/container";


const creds = z.object({
  email: z.string().trim().toLowerCase().email(),
  mdp: z.string().min(8).max(200), // bcrypt only uses the first 72 bytes; cap to avoid huge payloads
});

// Favourites must be real web links (they are later used as hrefs and fetched by /analyze)
const lienAnnonce = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((u) => /^https?:\/\//i.test(u));

const erreur = (path: string, message: string, suite: string | null) =>
  `${path}?error=${encodeURIComponent(message)}${suite ? `&suite=${encodeURIComponent(suite)}` : ""}`;

export async function registerAction(formData: FormData) {
  const suite = lireSuite(formData.get("suite"));
  const parsed = creds.safeParse({ email: formData.get("email"), mdp: formData.get("mdp") });
  if (!parsed.success) redirect(erreur("/register", "Email ou mot de passe invalide (8 caractères min.)", suite));
  try {
    const user = await serviceAuth.register(parsed.data.email, parsed.data.mdp);
    await createSession(user.id);
  } catch (e) {
    redirect(erreur("/register", (e as Error).message, suite));
  }
  redirect(suite ?? "/analyze");
}

export async function loginAction(formData: FormData) {
  const suite = lireSuite(formData.get("suite"));
  const parsed = creds.safeParse({ email: formData.get("email"), mdp: formData.get("mdp") });
  if (!parsed.success) redirect(erreur("/login", "Identifiants invalides", suite));
  try {
    const user = await serviceAuth.login(parsed.data.email, parsed.data.mdp);
    await createSession(user.id);
  } catch (e) {
    redirect(erreur("/login", (e as Error).message, suite));
  }
  redirect(suite ?? "/analyze");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

/** Keeps or removes an offer; returns whether it is now kept. */
export async function basculerFavoriAction(garde: boolean, formData: FormData): Promise<boolean> {
  const lien = lienAnnonce.safeParse(formData.get("sourceUrl"));
  if (!lien.success) return garde;
  const userId = await getUserId();
  // come back to the same ad after logging in
  if (!userId) redirect(`/login?suite=${encodeURIComponent(`/analyze?url=${encodeURIComponent(lien.data)}`)}`);
  if (garde) await serviceFavoris.supprimerFavori(userId, lien.data);
  else await serviceFavoris.ajouterFavori(userId, lien.data);
  return !garde;
}

export async function removeFavoriteAction(formData: FormData) {
  const userId = await getUserId();
  if (!userId) redirect("/login");
  await serviceFavoris.supprimerFavori(userId, String(formData.get("sourceUrl")));
  revalidatePath("/favorites");
}
