/** Écritures de la page Paramètres et de la première ouverture, hors enfants, absences et années (voir `MoisOuvert.changerEnsemble`). */
import type { Dossier, Reglages, SmicAjoute } from "../../core/modele.ts";
import type { Identite, Stockage } from "../../stockage/contrat.ts";
import type { MessageBref } from "../composants/index.ts";
import type { Etat } from "../etat.svelte.ts";

/** Le message n'apparaît qu'une fois la donnée sur l'ordinateur ; un échec est annoncé par `etat.enregistrer`. */
async function ecrire(etat: Etat, apres: Dossier, f: (s: Stockage) => Promise<void>, message: () => MessageBref): Promise<boolean> {
  const ok = await etat.enregistrer(apres, f);
  if (ok) etat.message = message();
  return ok;
}
/** Un « Annuler » resté affiché s'appliquerait sous une fenêtre qui vient de préparer son brouillon. */
export function retirerAnnulation(etat: Etat): void { if (etat.message?.action) etat.message = null; }
const ENREGISTRE = (): MessageBref => ({ texte: "Enregistré." });
export function changerReglages(etat: Etat, r: Partial<Reglages>): void {
  const n = { ...etat.dossier.reglages, ...r };
  void ecrire(etat, { ...etat.dossier, reglages: n }, (s) => s.ecrireReglages(n), ENREGISTRE);
}
export function changerIdentite(etat: Etat, i: Partial<Identite>): void {
  const { prenom, nom, employeur } = etat.dossier, n: Identite = { prenom, nom, employeur, ...i };
  void ecrire(etat, { ...etat.dossier, ...n }, (s) => s.ecrireIdentite(n), ENREGISTRE);
}
/** « Annuler » ne vaut que si rien de ce qui compte pour les montants n'a changé depuis. */
export function changerSmic(etat: Etat, liste: readonly SmicAjoute[], phrase: string): void {
  const avant = etat.dossier.smicAjoutes, apres: Dossier = { ...etat.dossier, smicAjoutes: liste };
  const annuler = (): void => {
    const d = etat.dossier;
    if (d.smicAjoutes !== apres.smicAjoutes || d.mois !== apres.mois || d.annees !== apres.annees || d.enfants !== apres.enfants) { etat.message = { texte: "Une autre saisie a été faite depuis : à corriger à la main." }; return; }
    void ecrire(etat, { ...d, smicAjoutes: avant }, (s) => s.ecrireSmicAjoutes(avant), () => ({ texte: "Annulé." }));
  };
  void ecrire(etat, apres, (s) => s.ecrireSmicAjoutes(liste), () => ({ texte: phrase, action: { texte: "Annuler", faire: annuler } }));
}
