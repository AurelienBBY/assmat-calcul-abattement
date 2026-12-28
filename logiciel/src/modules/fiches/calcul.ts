/** Quelles photos manquent, et ce que l'accueil en dit. Rien ici ne bloque une clôture ni une déclaration. */
import { estDeclaree, vivants } from "../../core/contexte.ts";
import type { Annee, Mois } from "../../core/modele.ts";

export type Face = "recto" | "verso";
export const FACES: readonly Face[] = ["recto", "verso"];
/** `InfoPhoto` du stockage convient. */
export interface PhotoPresente { readonly annee: number; readonly mois: number; readonly face: Face }
export const facesManquantes = (photos: readonly PhotoPresente[], annee: number, mois: number): Face[] => FACES.filter((f) => !photos.some((p) => p.annee === annee && p.mois === mois && p.face === f));

export interface FicheManquante { readonly annee: number; readonly mois: number; readonly faces: readonly Face[] }
/** Mois clôturés d'années pas encore déclarées, du plus récent au plus ancien : les plus récents sont les plus faciles à retrouver. */
export const fichesManquantes = (mois: readonly Mois[], annees: readonly Annee[], photos: readonly PhotoPresente[]): FicheManquante[] =>
  vivants(mois).filter((m) => m.cloture && !estDeclaree(annees, m.annee)).sort((a, b) => b.annee - a.annee || b.mois - a.mois)
    .map((m) => ({ annee: m.annee, mois: m.mois, faces: facesManquantes(photos, m.annee, m.mois) })).filter((x) => x.faces.length > 0);
