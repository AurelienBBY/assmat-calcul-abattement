/** Texte en cours de frappe d'un champ qui rend une valeur (montant, heure). */
import type { Lecture } from "../formats.ts";

interface Liens<T> {
  valeur: () => T | null;
  lire: (texte: string) => Lecture<T>;
  ecrire: (valeur: T) => string;
  onchange: (valeur: T | null) => void;
  onincompris: ((texte: string) => void) | undefined;
}

/**
 * Règle : un texte incompris reste affiché avec son erreur et la valeur enregistrée ne change pas.
 * Il ne disparaît que si on le corrige, si on appuie sur Échap ou si la valeur change ailleurs.
 */
export function creerSaisie<T>(liens: () => Liens<T>) {
  let brouillon = $state<string | null>(null), incompris = $state(false);
  let connue = liens().valeur();
  const officiel = (): string => { const { valeur, ecrire } = liens(), v = valeur(); return v === null ? "" : ecrire(v); };
  const oublier = (): void => { brouillon = null; incompris = false; };

  return {
    get texte(): string { return brouillon ?? officiel(); },
    get incompris(): boolean { return incompris; },
    get enCours(): boolean { return brouillon !== null; },
    /** À chaque touche. L'erreur s'efface dès que le texte redevient lisible. */
    frapper(texte: string): void {
      brouillon = texte;
      if (incompris && liens().lire(texte).etat !== "incompris") incompris = false;
    },
    /** En quittant le champ ou avec Entrée. Rend faux si le texte n'est pas compris. */
    valider(): boolean {
      if (brouillon === null) return true;
      const { lire, valeur, onchange, onincompris } = liens(), texte = brouillon, lu = lire(texte);
      if (lu.etat === "incompris") { if (!incompris) onincompris?.(texte); incompris = true; return false; }
      const v = lu.etat === "vide" ? null : lu.valeur;
      oublier();
      if (v !== valeur()) { connue = v; onchange(v); }
      return true;
    },
    /** Échap : revient à la valeur enregistrée. Rend faux s'il n'y avait rien à annuler. */
    annuler(): boolean { const oui = brouillon !== null; oublier(); return oui; },
    /** À appeler quand la valeur change de l'extérieur ; `frappe` : le champ est en train d'être rempli. */
    suivre(frappe: boolean): void {
      const v = liens().valeur();
      if (v === connue) return;
      connue = v;
      if (!frappe) oublier();
    },
  };
}
