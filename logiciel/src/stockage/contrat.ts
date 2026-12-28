/**
 * Contrat entre les écrans et l'ordinateur. Les écrans ne connaissent que cette interface.
 * Deux réalisations, soumises aux mêmes tests : `memoire.ts` (construction des écrans, tests) et
 * `tauri.ts` (SQLite, par les commandes Rust).
 *
 * Règles communes
 * - Chaque écriture est complète ou n'a pas lieu. La promesse se termine quand c'est sur le disque.
 * - Rien n'est arrondi, complété ni corrigé : ce qui est lu est identique à ce qui a été écrit.
 * - Les écritures s'appliquent dans l'ordre des demandes : la dernière demandée gagne, même sans attendre la réponse des précédentes.
 * - Données refusées en bloc (code « autre ») : enfant inconnu, jour hors de son mois ou en double, valeurs hors `BORNES`.
 * - `modifieLe` est fixé par l'appelant. Supprimer = écrire avec `supprimeLe` non nul ; les éléments supprimés sont rendus par `lireDossier`.
 * - Une erreur est toujours une `ErreurStockage`, avec un message affichable tel quel.
 */
import type { AbsencePrevue, Annee, Dossier, DonneeModule, Employeur, Enfant, ModuleRegle, Mois, Reglages, SmicAjoute } from "../core/modele.ts";

export type CodeErreur =
  | "fichier-abime"      // la base est illisible : ne jamais l'écraser
  | "version-recente"    // données écrites par une version plus récente du logiciel
  | "deja-ouvert"        // une autre fenêtre du logiciel tient la base
  | "donnees-disparues"  // la base existait et n'est plus là : ne jamais repartir de zéro sans demander
  | "lecture-seule"
  | "disque-plein"
  | "photo-refusee"      // ni JPEG ni PNG, ou trop lourde
  | "introuvable"
  | "autre";

export class ErreurStockage extends Error {
  readonly code: CodeErreur;
  constructor(code: CodeErreur, message: string) { super(message); this.name = "ErreurStockage"; this.code = code; }
}

export interface Identite { readonly prenom: string; readonly nom: string; readonly employeur: string }
export type Face = "recto" | "verso";
export interface InfoPhoto { readonly annee: number; readonly mois: number; readonly face: Face; readonly type: "image/jpeg" | "image/png"; readonly octets: number; readonly modifieLe: string }
/**
 * Photo vue par la dernière reprise. « attendue » : annoncée, pas encore enregistrée (reprise interrompue) ; « reprise » : enregistrée ;
 * « ecartee » : ce qui est ici a été préféré. `modifieLe` : sa date dans l'ancien outil.
 */
export interface PhotoReprise { readonly annee: number; readonly mois: number; readonly face: Face; readonly modifieLe: string; readonly etat: "attendue" | "reprise" | "ecartee" }
/** Au-delà, la photo est refusée (l'écran la réduit avant l'envoi). */
export const PHOTO_MAX = 12 * 1024 * 1024;

/** Valeurs acceptées. La reprise d'anciennes copies les contrôle elle-même, pour dire où est le problème. */
export const BORNES = { annee: [2000, 2100], montant: [0, 100_000_000], texte: 1000, identifiant: 100, rttJours: [0, 366], enfantsMax: [1, 12], json: 100_000, jsonNiveaux: 50 } as const;

export interface Stockage {
  lireDossier(): Promise<Dossier>;
  /** Après « donnees-disparues » seulement, et sur demande explicite : repart d'un dossier vide. */
  repartirDeZero(): Promise<void>;
  ecrireIdentite(i: Identite): Promise<void>;
  ecrireReglages(r: Reglages): Promise<void>;
  ecrireEmployeur(e: Employeur): Promise<void>;
  /** Remplace toute la liste. Identifiants uniques. `reglages` : au plus `BORNES.json` caractères une fois écrit, et `BORNES.jsonNiveaux` niveaux. */
  ecrireModules(l: readonly ModuleRegle[]): Promise<void>;
  /** Ajoute la donnée ou remplace celle du même module et de la même clé. `valeur` null : la retire. Le module n'a pas besoin d'être activé. */
  ecrireDonneeModule(d: DonneeModule): Promise<void>;
  /** Remplace toute la liste. */
  ecrireSmicAjoutes(l: readonly SmicAjoute[]): Promise<void>;
  /** Ajoute l'enfant, ou remplace celui qui a le même identifiant. */
  ecrireEnfant(e: Enfant): Promise<void>;
  ecrireAbsence(a: AbsencePrevue): Promise<void>;
  ecrireAnnee(a: Annee): Promise<void>;
  /** Remplace le mois entier, jours compris. */
  ecrireMois(m: Mois): Promise<void>;
  /** Plusieurs écritures en une seule fois : tout ou rien (exemple : une absence et les mois qu'elle change). */
  ecrireEnsemble(l: { readonly enfants?: readonly Enfant[]; readonly absences?: readonly AbsencePrevue[]; readonly annees?: readonly Annee[]; readonly mois?: readonly Mois[]; readonly employeur?: Employeur; /** Remplace toute la liste. */ readonly modules?: readonly ModuleRegle[] }): Promise<void>;
  /** Remplace toutes les données. Les photos ne changent pas ; la base de la dernière reprise est oubliée. */
  remplacerDossier(d: Dossier): Promise<void>;

  /**
   * Efface vraiment tout, en une seule fois : données, photos, base de reprise, états d'avant restauration, fichiers mis de côté.
   * Rien ne doit rester lisible dans les fichiers du logiciel. Seuls la taille du texte et les animations sont gardées (`reglagesAffichage`). Les copies faites ailleurs ne sont pas touchées.
   */
  toutEffacer(): Promise<void>;

  /** Dernière reprise de l'ancien outil, telle qu'elle a été lue (`base` de `fusionner`), au format d'aujourd'hui. null s'il n'y en a pas eu. */
  lireBaseReprise(): Promise<Dossier | null>;
  /** Photos vues par la dernière reprise ; vide après `remplacerDossier`. */
  lirePhotosReprises(): Promise<readonly PhotoReprise[]>;
  /**
   * Reprise : les données, la nouvelle base (null : celle d'avant reste) et la liste des photos vues, en une seule fois.
   * `ecrirePhoto` avec la même date fait passer une photo « attendue » à « reprise ».
   */
  enregistrerReprise(dossier: Dossier, base: Dossier | null, photos: readonly PhotoReprise[]): Promise<void>;

  /** Remplace la photo de cette face, s'il y en a une. Le contenu est vérifié, pas seulement son nom. */
  ecrirePhoto(annee: number, mois: number, face: Face, contenu: Uint8Array, modifieLe: string): Promise<InfoPhoto>;
  /** Erreur « introuvable » si elle n'existe pas. */
  lirePhoto(annee: number, mois: number, face: Face): Promise<Uint8Array>;
  supprimerPhoto(annee: number, mois: number, face: Face): Promise<void>;
  listerPhotos(): Promise<readonly InfoPhoto[]>;
}
