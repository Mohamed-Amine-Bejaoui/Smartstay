import { z } from "zod";
import type { CriteresRecherche } from "@/domain/types";
import type { Tri } from "@/services/offres";
import { lieuDepuisArabe } from "./arabe";

export type ParamsRecherche = Partial<Record<"gouvernorat" | "quartier" | "type" | "budget" | "chambres" | "surface" | "meuble" | "tri", string>>;

const nombre = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().min(min).max(max).optional()).catch(undefined);
const texte = z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : undefined), z.string().max(80).optional()).catch(undefined);

const schema = z.object({
  gouvernorat: texte,
  quartier: texte,
  type: z.enum(["Appartement", "Villa"]).optional().catch(undefined),
  budget: nombre(100, 100_000),
  chambres: nombre(0, 12),
  surface: nombre(10, 2_000),
  meuble: z.enum(["oui", "non"]).optional().catch(undefined),
});

/** URL query (?gouvernorat=Tunis&budget=1500...) -> validated search criteria; invalid values are ignored. */
export function lireCriteres(p: ParamsRecherche): CriteresRecherche {
  const v = schema.parse(p);
  return {
    gouvernorat: v.gouvernorat,
    quartier: v.quartier && lieuDepuisArabe(v.quartier),
    typeBien: v.type,
    budgetMax: v.budget,
    chambresMin: v.chambres,
    surfaceMin: v.surface,
    meuble: v.meuble === undefined ? undefined : v.meuble === "oui",
  };
}

export const lireTri = (v: unknown): Tri => (v === "prix" || v === "surface" || v === "recent" ? v : "affaire");

export const aDesCriteres = (c: CriteresRecherche) => Object.values(c).some((v) => v !== undefined);

/** "gouvernorat de Tunis", "gouvernorat d'Ariana", "gouvernorat du Kef" */
export const gouvernoratDe = (g: string) =>
  /^le /i.test(g) ? `gouvernorat du ${g.slice(3)}` : /^[aeiouyàâéèêîôû]/i.test(g) ? `gouvernorat d'${g}` : `gouvernorat de ${g}`;

/** "la marsa" -> "La Marsa" */
export const enTitre = (s: string) => s.replace(/\b\p{L}/gu, (l) => l.toUpperCase());
