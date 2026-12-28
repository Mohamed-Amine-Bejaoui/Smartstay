import type { Gouvernorat } from "@/providers/estimation";
import { enTitre, type ParamsRecherche } from "@/lib/criteres";

/** Search form (plain GET form: works without JavaScript, results are shareable links). */
export function FormulaireRecherche({ lieux, valeurs = {}, compact = false }: {
  lieux: Gouvernorat[];
  valeurs?: ParamsRecherche;
  compact?: boolean;
}) {
  const gouv = lieux.find((g) => g.nom === valeurs.gouvernorat);
  const quartiers = (gouv ? [gouv] : lieux).flatMap((g) => g.quartiers.map((q) => q.nom));

  return (
    <form action="/recherche" method="GET" className={`search-form${compact ? " compact" : ""}`}>
      <label>
        <span>Gouvernorat</span>
        <select name="gouvernorat" defaultValue={valeurs.gouvernorat ?? ""}>
          <option value="">Tous</option>
          {lieux.map((g) => <option key={g.nom} value={g.nom}>{g.nom}</option>)}
        </select>
      </label>
      <label>
        <span>Quartier</span>
        <input name="quartier" list="quartiers" placeholder="ex. La Marsa, Ennasr" defaultValue={valeurs.quartier ?? ""} maxLength={80} />
        <datalist id="quartiers">
          {[...new Set(quartiers)].map((q) => <option key={q} value={enTitre(q)} />)}
        </datalist>
      </label>
      <label>
        <span>Type</span>
        <select name="type" defaultValue={valeurs.type ?? ""}>
          <option value="">Indifférent</option>
          <option value="Appartement">Appartement</option>
          <option value="Villa">Maison / villa</option>
        </select>
      </label>
      <label>
        <span>Budget max (DT/mois)</span>
        <input name="budget" type="number" min={100} max={100000} step={50} placeholder="ex. 1500" defaultValue={valeurs.budget ?? ""} />
      </label>
      {!compact && (
        <>
          <label>
            <span>Chambres min.</span>
            <select name="chambres" defaultValue={valeurs.chambres ?? ""}>
              <option value="">Indifférent</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}{n === 5 ? "+" : ""}</option>)}
            </select>
          </label>
          <label>
            <span>Surface min. (m²)</span>
            <input name="surface" type="number" min={10} max={2000} step={5} placeholder="ex. 90" defaultValue={valeurs.surface ?? ""} />
          </label>
          <label>
            <span>Meublé</span>
            <select name="meuble" defaultValue={valeurs.meuble ?? ""}>
              <option value="">Indifférent</option>
              <option value="oui">Meublé</option>
              <option value="non">Vide</option>
            </select>
          </label>
        </>
      )}
      <button type="submit" className="btn">Trouver les meilleures offres</button>
    </form>
  );
}
