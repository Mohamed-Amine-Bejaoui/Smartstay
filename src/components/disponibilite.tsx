import { estAncienne } from "@/lib/anciennete";

/** Online does not always mean free: only the owner knows. */
export function Disponibilite({ publieLe }: { publieLe: Date | string | null }) {
  return estAncienne(publieLe)
    ? <p className="dispo ancienne"><strong>Annonce ancienne</strong> : appelez pour confirmer que le logement est encore libre.</p>
    : <p className="dispo">Appelez le propriétaire pour confirmer la disponibilité.</p>;
}
