/** Passage obligé de tout réglage qui touche les montants : SMIC, règle, salaire majoré, repas. */
import { effetReglage, type EffetReglage } from "../../core/annee.ts";
import type { Dossier } from "../../core/modele.ts";
import type { Etat } from "../etat.svelte.ts";
import { retirerAnnulation } from "./regler.ts";

export type EffetMontre = Exclude<EffetReglage, { readonly etat: "libre" }>;
export class Demande {
  readonly #etat: Etat;
  /** Refus ou confirmation affichés par `FenetreEffet`. */
  effet = $state.raw<EffetMontre | null>(null);
  #ecrire: (() => void) | null = null;
  constructor(etat: Etat) { this.#etat = etat; }

  /** `ecrire` est appelée tout de suite si rien de clôturé ni de déclaré ne bouge, sinon après confirmation, jamais après un refus. */
  essayer(apres: Dossier, ecrire: () => void): void {
    const e = effetReglage(this.#etat.dossier, apres, this.#etat.contexte.maintenant);
    if (e.etat === "libre") { ecrire(); return; }
    retirerAnnulation(this.#etat);
    this.#ecrire = e.etat === "a-confirmer" ? ecrire : null; this.effet = e;
  }
  confirmer(): void { const f = this.#ecrire; this.fermer(); f?.(); }
  fermer(): void { this.effet = null; this.#ecrire = null; }
}
