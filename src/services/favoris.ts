import type { DepotFavoris } from "@/repositories/interfaces";

export class ServiceFavoris {
  constructor(private depot: DepotFavoris) {}
  ajouterFavori(userId: string, sourceUrl: string) { return this.depot.sauvegarder(userId, sourceUrl); }
  listerFavoris(userId: string) { return this.depot.trouverParUtilisateur(userId); }
  supprimerFavori(userId: string, sourceUrl: string) { return this.depot.supprimer(userId, sourceUrl); }
}
