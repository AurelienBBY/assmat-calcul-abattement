/** Choix faits pour lire la déclaration, gardés pendant la séance. `precisees` : années dont l'employeur vient d'être indiqué ; `redemander` : celle dont la réponse est à changer. */
export const choix = $state<{ support: "ligne" | "papier"; precisees: readonly string[]; redemander: number | null }>({ support: "ligne", precisees: [], redemander: null });
