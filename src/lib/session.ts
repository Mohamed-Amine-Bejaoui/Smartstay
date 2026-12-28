import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const COOKIE = "session";
// Fail loudly instead of signing sessions with a missing or example secret.
function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum)");
  }
  if (process.env.NODE_ENV === "production" && secret.startsWith("change-me")) {
    throw new Error("AUTH_SECRET contient encore la valeur d'exemple");
  }
  return new TextEncoder().encode(secret);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d")
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    // COOKIE_IN_IFRAME=1 (Hugging Face Spaces): the site is shown inside a frame on huggingface.co
    sameSite: process.env.COOKIE_IN_IFRAME === "1" ? "none" : "lax",
    secure: process.env.NODE_ENV === "production" || process.env.COOKIE_IN_IFRAME === "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}
