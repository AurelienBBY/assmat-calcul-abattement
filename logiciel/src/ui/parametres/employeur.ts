/** Ce qu'un changement d'employeur fait, dit avant d'enregistrer ; puis l'enregistrement. */
import { estDeclaree } from "../../core/contexte.ts";
import type { Dossier, Employeur } from "../../core/modele.ts";
import { motsPaie } from "../../employeurs/choix.ts";
import type { Etat } from "../etat.svelte.ts";
import { enumerer } from "./enfant.ts";

const caseDe = (e: Employeur, declarant: 1 | 2): string => (e.type === "parents" ? (declarant === 2 ? "1BA" : "1AA") : declarant === 2 ? "1BJ" : "1AJ");
export function phrasesEmployeur(d: Dossier, apres: Employeur): string[] {
  const avant = d.ficheEmployeur, declarant = d.reglages.declarant, a = caseDe(avant, declarant), b = caseDe(apres, declarant), mots = motsPaie(apres).indemnites.nom, l: string[] = [];
  if (a !== b) l.push(`Déclaration : le salaire se note dans la case ${b}, au lieu de ${a}.`);
  const demandees = (e: Employeur): boolean => e.indemnites !== "comprises";
  if (demandees(avant) !== demandees(apres)) l.push(apres.indemnites === "comprises" ? "Salaire du mois : les indemnités ne sont plus demandées. Celles déjà saisies comptent toujours." : "Salaire du mois : les indemnités sont demandées, en plus du net imposable.");
  if (apres.indemnites === "inconnu") l.push("Indemnités : à vérifier sur une fiche de paie. En attendant, elles sont comptées à part.");
  if (demandees(apres) && motsPaie(avant).indemnites.nom !== mots) l.push(`Salaire du mois : « ${mots} » remplace « ${motsPaie(avant).indemnites.nom} ».`);
  const annees = a === b ? [] : [...new Set(d.annees.map((x) => x.annee))].filter((x) => estDeclaree(d.annees, x)).sort();
  if (annees.length) l.push(`${annees.length > 1 ? `Les années ${enumerer(annees.map(String))} sont déclarées : ni leurs montants ni leur case ne changent.` : `L'année ${annees[0]} est déclarée : ni ses montants ni sa case ne changent.`}`);
  return l;
}
/** Employeur et modules ensemble. « Annuler » les remet tant que rien d'autre n'y a touché. */
export async function changerEmployeur(etat: Etat, ficheEmployeur: Employeur, modules: Dossier["modules"]): Promise<boolean> {
  const avant = etat.dossier, ecrire = (e: Employeur, l: Dossier["modules"]): Promise<boolean> => etat.enregistrer({ ...etat.dossier, ficheEmployeur: e, modules: l }, (s) => s.ecrireEnsemble({ employeur: e, modules: l }));
  if (!(await ecrire(ficheEmployeur, modules))) return false;
  etat.message = { texte: "Employeur enregistré.", action: { texte: "Annuler", faire: () => {
    if (etat.dossier.ficheEmployeur !== ficheEmployeur || etat.dossier.modules !== modules) { etat.message = { texte: "Un autre réglage a été changé depuis : à corriger à la main." }; return; }
    void ecrire(avant.ficheEmployeur, avant.modules).then((ok) => { if (ok) etat.message = { texte: "Annulé." }; });
  } } };
  return true;
}
