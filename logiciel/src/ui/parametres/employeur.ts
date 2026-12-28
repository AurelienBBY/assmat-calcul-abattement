/** Enregistre un changement d'employeur. Ce qu'il fait est dit avant, par `phrasesEmployeur`. */
import { anneesAvantChangement } from "../../core/annee.ts";
import type { Annee, Dossier, Employeur } from "../../core/modele.ts";
import type { Etat } from "../etat.svelte.ts";

/** Employeur et modules ensemble. « Annuler » les remet tant que rien d'autre n'y a touché. */
export async function changerEmployeur(etat: Etat, ficheEmployeur: Employeur, modules: Dossier["modules"]): Promise<boolean> {
  const avant = etat.dossier, neuves = anneesAvantChangement(avant, ficheEmployeur, etat.contexte.maintenant);
  const ecrire = (e: Employeur, l: Dossier["modules"], annees: readonly Annee[]): Promise<boolean> => {
    const d = etat.dossier, ote = new Set(annees.map((a) => a.annee));
    return etat.enregistrer({ ...d, ficheEmployeur: e, modules: l, annees: annees.length ? [...d.annees.filter((a) => !ote.has(a.annee)), ...annees].sort((a, b) => a.annee - b.annee) : d.annees }, (s) => s.ecrireEnsemble({ employeur: e, modules: l, annees }));
  };
  if (!(await ecrire(ficheEmployeur, modules, neuves))) return false;
  const ecrites = etat.dossier.annees;
  etat.message = { texte: "Employeur enregistré.", action: { texte: "Annuler", faire: () => {
    if (etat.dossier.ficheEmployeur !== ficheEmployeur || etat.dossier.modules !== modules || etat.dossier.annees !== ecrites) { etat.message = { texte: "Un autre réglage a été changé depuis : à corriger à la main." }; return; }
    void ecrire(avant.ficheEmployeur, avant.modules, neuves.map((a) => avant.annees.find((x) => x.annee === a.annee) ?? { ...a, employeurDeclare: null })).then((ok) => { if (ok) etat.message = { texte: "Annulé." }; });
  } } };
  return true;
}
