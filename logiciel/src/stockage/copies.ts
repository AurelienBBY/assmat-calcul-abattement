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
}
