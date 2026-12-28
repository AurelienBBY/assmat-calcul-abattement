/** Endroits où un module peut ajouter un écran. Un endroit absent : rien n'y apparaît. */
import type { Component } from "svelte";
import type { DateIso } from "../core/types.ts";
import type { PointAffiche } from "../ui/accueil/lecture.ts";
import type { Etat } from "../ui/etat.svelte.ts";
import type { MoisOuvert } from "../ui/saisie/ouvert.svelte.ts";

type Du<P extends Record<string, unknown>> = Component<P>;
export interface EcransModule {
  /** Façon de saisir : remplace le tableau quand elle est choisie. */
  readonly vue?: { readonly texte: string; readonly Ecran: Du<{ ouvert: MoisOuvert }> };
  /** Boutons au-dessus des présences. */
  readonly outils?: Du<{ ouvert: MoisOuvert }>;
  /** Dans la fiche du jour, après les enfants. */
  readonly jour?: Du<{ ouvert: MoisOuvert; date: DateIso }>;
  /** Total sous les présences du mois. */
  readonly totaux?: Du<{ ouvert: MoisOuvert }>;
  /** Encart de l'étape Bilan, à part de l'abattement. */
  readonly bilan?: Du<{ ouvert: MoisOuvert }>;
  /** Page Années, sous les mois. */
  readonly annee?: Du<{ etat: Etat; annee: number }>;
  /** Page Années, partie Justificatifs. */
  readonly justificatifs?: Du<{ etat: Etat; annee: number }>;
  /** Réglages, sur la page du module et nulle part ailleurs. */
  readonly reglages?: Du<{ etat: Etat }>;
  /** Points de l'accueil, toujours facultatifs : un module ne bloque jamais une déclaration. */
  readonly points?: (etat: Etat) => readonly PointAffiche[];
}
