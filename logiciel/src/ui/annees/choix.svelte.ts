/** Choix faits pour lire la déclaration, gardés pendant la séance. Le modèle de données n'a pas de place pour eux. */
import type { Declarant } from "../../core/bilan.ts";
export const choix = $state<{ declarant: Declarant; support: "ligne" | "papier" }>({ declarant: 1, support: "ligne" });
