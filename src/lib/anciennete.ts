/** Older ads are often homes already rented whose owner forgot to delete the ad. */
export const ANCIENNE_JOURS = 60;

export function joursDepuis(d: Date | string | null): number | null {
  return d ? Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000) : null;
}

/** An ad without a date is not called old: we do not know. */
export const estAncienne = (publieLe: Date | string | null) => (joursDepuis(publieLe) ?? 0) > ANCIENNE_JOURS;
