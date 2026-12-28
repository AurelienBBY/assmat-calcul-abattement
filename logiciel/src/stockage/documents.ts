/** Documents fabriqués par le logiciel. Les écrans ne voient jamais un chemin. Toute erreur est une `ErreurStockage`, avec un message affichable tel quel. */
export interface Documents {
  /** Demande où l'enregistrer, puis écrit le fichier en entier ou pas du tout. Rend son nom ; null : choix annulé. */
  enregistrer(nomPropose: string, octets: Uint8Array): Promise<string | null>;
  /** Ouvre la fenêtre d'impression du système, d'où l'on peut aussi enregistrer en PDF. */
  imprimer(): Promise<void>;
}
