import bcrypt from "bcryptjs";
import type { DepotUtilisateurs } from "@/repositories/interfaces";

export class ServiceAuthentification {
  constructor(private depot: DepotUtilisateurs) {}

  async register(email: string, mdp: string) {
    if (await this.depot.trouverParEmail(email)) throw new Error("Email déjà utilisé");
    return this.depot.sauvegarder({ email, passwordHash: await bcrypt.hash(mdp, 12) });
  }

  async login(email: string, mdp: string) {
    const user = await this.depot.trouverParEmail(email);
    if (!user || !(await bcrypt.compare(mdp, user.passwordHash))) throw new Error("Identifiants invalides");
    return user;
  }
}
