/** Texte en cours de frappe d'un champ (texte, montant, heure). */
import { tick } from "svelte";
import type { Lecture } from "../formats.ts";

/** L'erreur agrandit la page. Affichée entre l'appui et le relâcher, elle déplacerait le bouton visé et le clic serait perdu. */
let appui = false;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", () => { appui = true; }, true);
  for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, () => { appui = false; }, true);
}
function apresClic(faire: () => void): void {
  if (!appui) { faire(); return; }
  const fin = (): void => {
    for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, fin);
    setTimeout(faire, 0);
  };
  for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, fin);
}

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
  let brouillon = $state<string | null>(null), incompris = $state(false), signale = $state(false);
  let connue = liens().valeur();
  const officiel = (): string => { const { valeur, ecrire } = liens(), v = valeur(); return v === null ? "" : ecrire(v); };
  const oublier = (): void => { brouillon = null; incompris = signale = false; };

  return {
    get texte(): string { return brouillon ?? officiel(); },
    get incompris(): boolean { return incompris; },
    /** Vrai quand l'erreur doit être affichée : tout de suite, ou juste après le clic en cours. */
    get signale(): boolean { return signale; },
    get enCours(): boolean { return brouillon !== null; },
    /** À chaque touche. L'erreur s'efface dès que le texte redevient lisible. */
    frapper(texte: string): void {
      brouillon = texte;
      if (incompris && liens().lire(texte).etat !== "incompris") incompris = signale = false;
    },
    /** En quittant le champ ou avec Entrée. Rend faux si le texte n'est pas compris. */
    valider(): boolean {
      if (brouillon === null) return true;
      const { lire, valeur, onchange, onincompris } = liens(), texte = brouillon, lu = lire(texte);
      if (lu.etat === "incompris") { if (!incompris) onincompris?.(texte); incompris = true; apresClic(() => { signale = incompris; }); return false; }
      const v = lu.etat === "vide" ? null : lu.valeur;
      oublier();
      if (v !== valeur()) { connue = v; onchange(v); }
      return true;
    },
    /** Échap : revient à la valeur enregistrée. Rend faux s'il n'y avait rien à annuler. */
    annuler(): boolean { const oui = brouillon !== null && brouillon !== officiel(); oublier(); return oui; },
    /** Touches communes aux trois champs. */
    clavier(e: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
      const el = e.currentTarget;
      if (e.key === "Escape" && this.annuler()) e.preventDefault();
      if (e.key !== "Enter") return;
      if (!this.valider()) { e.preventDefault(); return; }
      // Comme à l'arrivée dans le champ : la frappe suivante remplace la valeur.
      void tick().then(() => { if (document.activeElement === el) el.select(); });
    },
    /** À appeler quand la valeur change de l'extérieur ; `frappe` : le champ est en train d'être rempli. */
    suivre(frappe: boolean): void {
      const v = liens().valeur();
      if (v === connue) return;
      connue = v;
      if (!frappe) oublier();
    },
  };
}
