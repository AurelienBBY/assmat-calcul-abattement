import type { Centimes, DateIso, Id, Minutes } from "./types.ts";

/** Version du format de données. À augmenter à chaque changement, avec une conversion. */
export const VERSION_DONNEES = 2;

/** Date de modification et trace de suppression : prêts pour une éventuelle synchronisation. */
export interface Suivi { readonly modifieLe: string; readonly supprimeLe: string | null }

export interface Creneau { readonly arrivee: Minutes | null; readonly depart: Minutes | null }
/** Du lundi (0) au dimanche (6). Samedi et dimanche restent vides chez qui ne travaille pas le week-end. */
export type Semaine = readonly [Creneau | null, Creneau | null, Creneau | null, Creneau | null, Creneau | null, Creneau | null, Creneau | null];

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
  /** Ancien réglage des RTT : plus lu ni proposé, seulement conservé tel quel. */
  readonly rtt: { readonly actif: boolean; readonly jours: number | null; readonly du: DateIso; readonly au: DateIso } | null;
  /** Montants au moment de la déclaration : ils font foi, même si le barème ou les calculs changent plus tard. null si l'année n'est pas déclarée. */
  readonly montantsDeclares: { readonly recu: Centimes; readonly abattement: Centimes; readonly resteImposable: Centimes } | null;
  /** Employeur de cette année-là : noté à la déclaration, gardé si l'année est rouverte, ou noté quand l'employeur change ensuite. null : celui d'aujourd'hui. */
  readonly employeurDeclare: NonNullable<Employeur["type"]> | null;
  /** De même, la place sur la déclaration cette année-là. */
  readonly declarantDeclare: Reglages["declarant"] | null;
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
  /** « tableau » (toujours là) ou identifiant d'un module de saisie. Vue inconnue ou désactivée : le tableau. */
  readonly vueSaisie: string;
  /** Personne du foyer fiscal qui déclare : cases 1AJ, 1AA et 1GA, ou 1BJ, 1BA et 1HA. */
  readonly declarant: 1 | 2;
  /** Enfants accueillis en même temps selon l'agrément. null : pas d'alerte. */
  readonly enfantsMax: number | null;
  readonly chercherMisesAJour: boolean;
}
export const REGLAGES_DEPART: Reglages = { tailleTexte: "normale", animations: true, vueSaisie: "tableau", declarant: 1, enfantsMax: 4, chercherMisesAJour: true };
/** Seuls réglages gardés quand tout est effacé : ceux de l'affichage. */
export const reglagesAffichage = (r: Reglages): Reglages => ({ ...REGLAGES_DEPART, tailleTexte: r.tailleTexte, animations: r.animations });

/** Ce que l'employeur change dans la lecture de la fiche de paie et dans les cases à remplir. Jamais dans le calcul de l'abattement. */
export interface Employeur {
  /** Fiche de src/employeurs dont viennent ces réponses. null : réglé à la main. */
  readonly fiche: string | null;
  /** « parents » : un ou plusieurs particuliers. null : pas encore répondu, traité comme « collectivite ». */
  readonly type: "collectivite" | "parents" | null;
  /** « comprises » : les indemnités sont déjà dans le net imposable, le logiciel ne les demande plus. Un montant déjà saisi compte toujours. « inconnu » : traité comme « a-part », et affiché « à vérifier ». */
  readonly indemnites: "a-part" | "comprises" | "inconnu";
}
export const EMPLOYEUR_DEPART: Employeur = { fiche: null, type: null, indemnites: "a-part" };

/** Valeur gardée par un module : du JSON, rien d'autre. */
export type Json = null | boolean | number | string | JsonListe | JsonObjet;
export interface JsonListe extends ReadonlyArray<Json> {}
export interface JsonObjet { readonly [cle: string]: Json }
/** Module activé ou désactivé au moins une fois. Désactiver ne retire ni les réglages ni les données. Un identifiant inconnu est gardé tel quel. */
export interface ModuleRegle { readonly id: string; readonly actif: boolean; readonly reglages: Json }
export interface DonneeModule { readonly module: string; readonly cle: string; readonly valeur: Json; readonly modifieLe: string }

export interface Dossier {
  readonly version: number;
  readonly prenom: string;
  readonly nom: string;
  readonly employeur: string;
  readonly ficheEmployeur: Employeur;
  readonly enfants: readonly Enfant[];
  readonly absences: readonly AbsencePrevue[];
  /** Montants ajoutés ou corrigés à la main ; ils passent avant le barème fourni. */
  readonly smicAjoutes: readonly SmicAjoute[];
  readonly reglages: Reglages;
  readonly annees: readonly Annee[];
  readonly mois: readonly Mois[];
  readonly modules: readonly ModuleRegle[];
  readonly donneesModules: readonly DonneeModule[];
}

export const dossierVide = (): Dossier => ({ version: VERSION_DONNEES, prenom: "", nom: "", employeur: "", ficheEmployeur: EMPLOYEUR_DEPART, enfants: [], absences: [], smicAjoutes: [], reglages: REGLAGES_DEPART, annees: [], mois: [], modules: [], donneesModules: [] });
/** « 2026-12 » : clé d'un mois partout dans le logiciel. */
export const cleMois = (annee: number, mois: number): string => `${annee}-${String(mois).padStart(2, "0")}`;
