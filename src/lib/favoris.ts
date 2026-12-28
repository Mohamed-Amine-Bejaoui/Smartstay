import { getUserId } from "@/lib/session";
import { serviceFavoris } from "@/services/container";

/** Links kept by the connected visitor (empty when not connected). */
export async function liensGardes(): Promise<Set<string>> {
  const userId = await getUserId();
  return new Set(userId ? (await serviceFavoris.listerFavoris(userId)).map((f) => f.sourceUrl) : []);
}
