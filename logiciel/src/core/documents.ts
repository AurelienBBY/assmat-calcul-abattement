/**
 * Contenu d'un document : des données, jamais du dessin. Le PDF et le tableur présentent chacun les mêmes blocs à leur façon.
 * Un module actif ajoute les siens par `documents` dans son `ecrans.ts`.
 */
import type { Centimes, DateIso, Minutes } from "./types.ts";

export type Cellule =
  | { readonly type: "texte"; readonly texte: string }
  | { readonly type: "nombre"; readonly valeur: number }
  | { readonly type: "montant"; readonly valeur: Centimes }
  | { readonly type: "duree"; readonly valeur: Minutes }
  | { readonly type: "heure"; readonly valeur: Minutes }
  | { readonly type: "date"; readonly valeur: DateIso }
  /** Pas connu ou sans objet : case vide, jamais 0. */
  | null;

export interface Tableau {
  readonly colonnes: readonly string[];
  /** Autant de cellules que de colonnes. */
  readonly lignes: readonly (readonly Cellule[])[];
  readonly total?: readonly Cellule[];
}
export interface Bloc {
  readonly titre: string;
  /** Phrases courtes : règle appliquée, ce qui est incomplet ou à vérifier. */
  readonly phrases?: readonly string[];
  readonly tableau?: Tableau;
}
