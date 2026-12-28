import type { CriteresRecherche, OffreNotee } from "@/domain/types";
import type { Lieu } from "@/lib/lieux";

export interface Utilisateur {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}
export interface Favori {
  id: string;
  userId: string;
  sourceUrl: string;
  createdAt: Date;
}

export interface DepotUtilisateurs {
  trouverParEmail(email: string): Promise<Utilisateur | null>;
  sauvegarder(data: { email: string; passwordHash: string }): Promise<Utilisateur>;
}

export interface DepotFavoris {
  trouverParUtilisateur(userId: string): Promise<Favori[]>;
  sauvegarder(userId: string, sourceUrl: string): Promise<void>;
  supprimer(userId: string, sourceUrl: string): Promise<void>;
}

export interface DepotOffres {
  /** Creates or refreshes an offer (keyed by its URL). */
  enregistrer(offre: Omit<OffreNotee, "id" | "vuLe">): Promise<void>;
  /** Marks offers as still online (seen in a listing page). */
  marquerVues(sourceUrls: string[]): Promise<number>;
  /** URLs already stored and seen recently (no need to re-read them). */
  urlsConnues(depuis: Date): Promise<Set<string>>;
  /** Rankable offers matching the criteria (description left empty). `lieux` replaces the neighbourhood typed by the user. */
  candidates(c: CriteresRecherche, vuesDepuis: Date, lieux?: Lieu[]): Promise<OffreNotee[]>;
  /** Offers not seen online since `avant`, oldest first. */
  anciennes(avant: Date, n: number): Promise<OffreNotee[]>;
  parIds(ids: string[]): Promise<OffreNotee[]>;
  parUrl(url: string): Promise<OffreNotee | null>;
  /** Places present among the stored offers, most frequent first. */
  lieux(): Promise<Lieu[]>;
  modifier(id: string, champs: Partial<Omit<OffreNotee, "id">>): Promise<void>;
  /** Records that these offers were just seen online. */
  confirmer(ids: string[]): Promise<void>;
  supprimerAnciennes(avant: Date): Promise<number>;
  compter(): Promise<number>;
}
