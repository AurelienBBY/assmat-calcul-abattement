/**
 * Copies de sauvegarde : un seul fichier `.abbmat` par personne, toutes les années et les photos dedans.
 * Les écrans ne voient jamais un chemin : seulement un nom de fichier et une référence, valable jusqu'à la fermeture du logiciel.
 * Toute erreur est une `ErreurStockage`, avec un message affichable tel quel.
 */
export interface ResumeCopie {
  readonly faiteLe: string;
  readonly prenom: string;
  readonly nom: string;
  readonly annees: readonly number[];
  readonly moisClotures: number;
  readonly enfants: number;
  readonly photos: number;
}
export interface CopieOuverte { readonly ref: string; readonly nomFichier: string; readonly resume: ResumeCopie }
export interface CopieFaite { readonly nomFichier: string; readonly octets: number; readonly le: string }

/** Données d'avant une restauration, gardées sur l'ordinateur. */
export interface EtatGarde {
  readonly ref: string;
  /** Quand elles ont été mises de côté. */
  readonly gardeLe: string;
  readonly octets: number;
  /** Celles d'avant la toute dernière restauration. */
  readonly dernier: boolean;
  /** null : ce fichier ne se lit plus. */
  readonly resume: ResumeCopie | null;
}

export interface DossierAncien {
  readonly nom: string;
  readonly crees: number;
  /** Années dont l'ancien outil a déjà écrit les présences dans ce dossier. */
  readonly dejaLa: readonly number[];
  /** Fichiers à retirer d'abord : ils gêneraient l'ancien outil. S'il y en a, rien n'a été posé. */
  readonly aRetirer: readonly string[];
  /** Fichiers restés en ligne (iCloud, OneDrive), à télécharger d'abord. S'il y en a, rien n'a été posé. */
  readonly aTelecharger: readonly string[];
}

export interface Copies {
  /** Demande où l'enregistrer, écrit, puis relit le fichier pour le vérifier. null : choix annulé. */
  faire(): Promise<CopieFaite | null>;
  /** La dernière copie réussie faite sur cet ordinateur. */
  derniere(): Promise<CopieFaite | null>;
  /** Demande un fichier et le contrôle en entier, sans rien changer aux données. null : choix annulé. */
  choisir(): Promise<CopieOuverte | null>;
  /** Fichier ouvert par double-clic, au démarrage ou pendant que le logiciel est ouvert. Rendu une seule fois. */
  demandee(): Promise<CopieOuverte | null>;
  /** `f` est appelée quand un fichier est double-cliqué pendant que le logiciel est ouvert. Rend de quoi arrêter. */
  surDemande(f: () => void): () => void;
  /** Remplace toutes les données et les photos, en une seule fois. L'état d'avant est gardé de côté. Possible aussi quand la base est abîmée ou a disparu. */
  restaurer(ref: string): Promise<void>;
  /** Remet les données d'avant la dernière restauration. Faux s'il n'y en a pas. */
  annulerRestauration(): Promise<boolean>;
  /** Données gardées d'avant chaque restauration, de la plus récente à la plus ancienne. Chaque contenu une fois ; aucune n'est effacée d'office. */
  etats(): Promise<readonly EtatGarde[]>;
  /** Remet des données gardées. Celles d'ici sont gardées à leur tour. */
  remettreEtat(ref: string): Promise<void>;
  /** Efface des données gardées, sur demande explicite seulement. */
  oublierEtat(ref: string): Promise<void>;
  /**
   * Demande le dossier de copie de l'ancien outil et y pose, pour ces années, les fichiers qui manquent : vides, ils demandent à l'ancien
   * outil d'y écrire les années et les photos (voir `src/bascule/fichiers.ts`). Un fichier déjà là n'est jamais touché. null : choix annulé.
   */
  preparerDossierAncien(annees: readonly number[]): Promise<DossierAncien | null>;
}
