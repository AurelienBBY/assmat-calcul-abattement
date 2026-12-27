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
/** « inconnu » : absence notée sans motif. Le motif n'a aucun effet sur l'abattement. */
export type MotifEnfant = "malade" | "conges" | "autre" | "inconnu";
export type Presence = { readonly qui: QuiEstLa } & (
  | { readonly absent: true; readonly motif: MotifEnfant }
  | { readonly absent: false; readonly creneaux: readonly Creneau[] }
);

export type MotifSansAccueil = "conges" | "arret" | "formation" | "rtt" | "autre" | "inconnu";
export interface Jour {
  readonly date: DateIso;
  /** Non nul : aucun accueil ce jour-là. */
  readonly sansAccueil: MotifSansAccueil | null;
  /** Heures notées sur le moment dans l'ancien outil : un changement d'horaires habituels n'y touche jamais. */
  readonly confirme: boolean;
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
  /** Lundis des semaines déjà relues. */
  readonly semainesRelues: readonly DateIso[];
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
  /** Forfait d'un repas fourni par les parents, saisi à la main pour cette année. null : celui du logiciel. */
  readonly forfaitRepas: Centimes | null;
  /** null = jamais réglé (l'année précédente sert de modèle) ; `actif: false` = pas de RTT cette année-là. */
  readonly rtt: { readonly actif: boolean; readonly jours: number | null; readonly du: DateIso; readonly au: DateIso } | null;
  /** Montants au moment de la déclaration : ils font foi, même si le barème ou les calculs changent plus tard. null si l'année n'est pas déclarée. */
  readonly montantsDeclares: { readonly recu: Centimes; readonly abattement: Centimes; readonly resteImposable: Centimes } | null;
}

/** Absence de l'assistante maternelle sur plusieurs jours (la crèche fermée = congés). */
export interface AbsencePrevue extends Suivi {
  readonly id: Id;
  readonly du: DateIso;
  readonly au: DateIso;
  readonly motif: Exclude<MotifSansAccueil, "inconnu">;
}

export interface SmicAjoute { readonly du: DateIso; readonly montant: Centimes }

export interface Reglages {
  readonly tailleTexte: "normale" | "grande" | "tres-grande";
  readonly animations: boolean;
  readonly vueSaisie: "semaine" | "tableau" | "jour";
  readonly chercherMisesAJour: boolean;
}
export const REGLAGES_DEPART: Reglages = { tailleTexte: "normale", animations: true, vueSaisie: "semaine", chercherMisesAJour: true };

export interface Dossier {
  readonly version: number;
  readonly prenom: string;
  readonly nom: string;
  readonly employeur: string;
  readonly enfants: readonly Enfant[];
  readonly absences: readonly AbsencePrevue[];
  /** Montants ajoutés ou corrigés à la main ; ils passent avant le barème fourni. */
  readonly smicAjoutes: readonly SmicAjoute[];
  readonly reglages: Reglages;
  readonly annees: readonly Annee[];
  readonly mois: readonly Mois[];
}

export const dossierVide = (): Dossier => ({ version: VERSION_DONNEES, prenom: "", nom: "", employeur: "", enfants: [], absences: [], smicAjoutes: [], reglages: REGLAGES_DEPART, annees: [], mois: [] });
/** « 2026-12 » : clé d'un mois partout dans le logiciel. */
export const cleMois = (annee: number, mois: number): string => `${annee}-${String(mois).padStart(2, "0")}`;
