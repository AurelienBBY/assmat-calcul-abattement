import type { Centimes, DateIso, Id, Minutes } from "./types.ts";

/** Version du format de données. À augmenter à chaque changement, avec une conversion. */
export const VERSION_DONNEES = 1;

/** Date de modification et trace de suppression : prêts pour une éventuelle synchronisation. */
export interface Suivi { readonly modifieLe: string; readonly supprimeLe: string | null }

export interface Creneau { readonly arrivee: Minutes | null; readonly depart: Minutes | null }
/** Du lundi (0) au vendredi (4). */
export type Semaine = readonly [Creneau | null, Creneau | null, Creneau | null, Creneau | null, Creneau | null];

export interface Periode { readonly du: DateIso; readonly au: DateIso | null }

export interface Enfant extends Suivi {
  readonly id: Id;
  readonly prenom: string;
  readonly premierJour: DateIso | null;
  readonly dernierJour: DateIso | null;
  readonly horaires: readonly { readonly du: DateIso | null; readonly semaine: Semaine }[];
  readonly salaireMajore: readonly Periode[];
  readonly repasFournis: readonly Periode[];
  /** Numéro dans l'ancien outil (c1, c2…), pour retrouver l'enfant à une nouvelle reprise. */
  readonly ancienId: string | null;
}

export type QuiEstLa = { readonly type: "enfant"; readonly enfant: Id } | { readonly type: "relais"; readonly prenom: string; readonly ancienId: string | null };
export type Presence = { readonly qui: QuiEstLa } & (
  | { readonly absent: true; readonly motif: string }
  | { readonly absent: false; readonly creneaux: readonly Creneau[] }
);

export type MotifSansAccueil = "conges" | "arret" | "rtt" | "autre" | "inconnu";
export interface Jour {
  readonly date: DateIso;
  /** Non nul : aucun accueil ce jour-là. */
  readonly sansAccueil: MotifSansAccueil | null;
  readonly presences: readonly Presence[];
  readonly reunions: readonly Creneau[];
}

export interface Mois extends Suivi {
  readonly annee: number;
  /** De 1 à 12. */
  readonly mois: number;
  /** null = pas encore saisi, différent de 0. */
  readonly netImposable: Centimes | null;
  readonly indemnites: Centimes | null;
  readonly presencesValidees: boolean;
  readonly cloture: boolean;
  readonly jours: readonly Jour[];
}

/** « janvier » : un seul SMIC pour l'année (ancien outil). « jour » : SMIC en vigueur le jour de l'accueil. */
export type RegleSmic = "janvier" | "jour";
export interface Annee extends Suivi {
  readonly annee: number;
  readonly declaree: boolean;
  readonly regleSmic: RegleSmic;
  /** SMIC saisi à la main dans l'ancien outil, s'il y en avait un. */
  readonly smicImpose: Centimes | null;
}

export interface Dossier {
  readonly version: number;
  readonly prenom: string;
  readonly nom: string;
  readonly employeur: string;
  readonly enfants: readonly Enfant[];
  readonly annees: readonly Annee[];
  readonly mois: readonly Mois[];
}
