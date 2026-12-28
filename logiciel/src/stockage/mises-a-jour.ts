/** Mises à jour du logiciel. La seule connexion réseau, faite par Rust ; aucune donnée saisie n'est envoyée. */
export interface MiseAJour { readonly version: string; /** AAAA-MM-JJ */ readonly publieeLe: string | null; readonly nouveautes: string }
export interface MisesAJour {
  /** Faux tant que le logiciel n'a pas de clé de vérification : les écrans n'en proposent alors aucune. */
  disponibles(): Promise<boolean>;
  /** null : le logiciel est à jour. Pas de connexion : `ErreurStockage` avec un message simple. */
  chercher(): Promise<MiseAJour | null>;
  /** Télécharge, vérifie la signature, installe, puis rouvre le logiciel. Une copie de l'état des données est gardée avant. `avancee` : de 0 à 1, null si la taille est inconnue. */
  installer(avancee: (part: number | null) => void): Promise<void>;
}
