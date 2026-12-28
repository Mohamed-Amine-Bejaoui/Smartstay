import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CriteresRecherche } from "@/domain/types";
import type { Lieu } from "@/lib/lieux";
import type { DepotFavoris, DepotOffres, DepotUtilisateurs } from "./interfaces";

export const depotUtilisateurs: DepotUtilisateurs = {
  trouverParEmail: (email) => prisma.utilisateur.findUnique({ where: { email } }),
  sauvegarder: (data) => prisma.utilisateur.create({ data }),
};

export const depotFavoris: DepotFavoris = {
  trouverParUtilisateur: (userId) =>
    prisma.favori.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
  async sauvegarder(userId, sourceUrl) {
    await prisma.favori.upsert({
      where: { userId_sourceUrl: { userId, sourceUrl } },
      create: { userId, sourceUrl },
      update: {},
    });
  },
  async supprimer(userId, sourceUrl) {
    await prisma.favori.deleteMany({ where: { userId, sourceUrl } });
  },
};

// SQLite accepts one write at a time: ours wait in line instead of competing (and timing out) when many visitors search.
// WAL lets the pages be read while the collector writes.
let file: Promise<unknown> = prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL").catch(() => {});
function ecrire<T>(f: () => Promise<T>): Promise<T> {
  const r = file.then(f);
  file = r.catch(() => {});
  return r;
}

/** Suspicious, school-year-only and withdrawn offers are never ranked. */
function filtre(c: CriteresRecherche, vuesDepuis: Date, lieux?: Lieu[]): Prisma.OffreWhereInput {
  return {
    vuLe: { gte: vuesDepuis },
    suspecte: false,
    scolaire: false,
    retiree: false,
    ...(c.gouvernorat && { gouvernorat: c.gouvernorat }),
    ...(lieux && { OR: lieux }),
    ...(c.typeBien && { typeBien: c.typeBien }),
    ...(c.budgetMax && { prix: { lte: c.budgetMax } }),
    ...(c.chambresMin && { chambres: { gte: c.chambresMin } }),
    ...(c.surfaceMin && { surfaceM2: { gte: c.surfaceMin } }),
    ...(c.meuble !== undefined && { meuble: c.meuble }),
  };
}

export const depotOffres: DepotOffres = {
  async enregistrer(o) {
    await ecrire(() => prisma.offre.upsert({
      where: { sourceUrl: o.sourceUrl },
      create: o,
      update: { ...o, vuLe: new Date() },
    }));
  },
  async marquerVues(sourceUrls) {
    if (sourceUrls.length === 0) return 0;
    const r = await prisma.offre.updateMany({ where: { sourceUrl: { in: sourceUrls } }, data: { vuLe: new Date(), retiree: false } });
    return r.count;
  },
  async urlsConnues(depuis) {
    const rows = await prisma.offre.findMany({ where: { vuLe: { gte: depuis } }, select: { sourceUrl: true } });
    return new Set(rows.map((r) => r.sourceUrl));
  },
  async candidates(c, vuesDepuis, lieux) {
    const rows = await prisma.offre.findMany({ where: filtre(c, vuesDepuis, lieux), omit: { description: true } });
    return rows.map((o) => ({ ...o, description: "" }));
  },
  anciennes: (avant, n) =>
    prisma.offre.findMany({ where: { retiree: false, vuLe: { lt: avant } }, orderBy: { vuLe: "asc" }, take: n }),
  parIds: (ids) => prisma.offre.findMany({ where: { id: { in: ids } } }),
  parUrl: (sourceUrl) => prisma.offre.findUnique({ where: { sourceUrl } }),
  async lieux() {
    const groupes = await prisma.offre.groupBy({
      by: ["gouvernorat", "quartier", "lieuAffiche"],
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });
    return groupes.map(({ gouvernorat, quartier, lieuAffiche }) => ({ gouvernorat, quartier, lieuAffiche }));
  },
  async modifier(id, champs) {
    await ecrire(() => prisma.offre.update({ where: { id }, data: champs }));
  },
  async confirmer(ids) {
    await ecrire(() => prisma.offre.updateMany({ where: { id: { in: ids } }, data: { vuLe: new Date() } }));
  },
  async supprimerAnciennes(avant) {
    return (await prisma.offre.deleteMany({ where: { vuLe: { lt: avant } } })).count;
  },
  compter: () => prisma.offre.count({ where: filtre({}, new Date(Date.now() - 14 * 86_400_000)) }),
};
