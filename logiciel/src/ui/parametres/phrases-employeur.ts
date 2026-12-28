/** Ce qu'un changement d'employeur fait, dit avant d'enregistrer. Sans écran ni `Etat` : lu aussi par les essais. */
import { anneesAvantChangement } from "../../core/annee.ts";
import { estDeclaree, vivants } from "../../core/contexte.ts";
import type { Dossier, Employeur } from "../../core/modele.ts";
import { motsPaie } from "../../employeurs/choix.ts";
import { pluriel } from "../formats.ts";
import { plages } from "./effets.ts";
import { enumerer } from "./enfant.ts";

const caseDe = (e: Employeur, declarant: 1 | 2): string => (e.type === "parents" ? (declarant === 2 ? "1BA" : "1AA") : declarant === 2 ? "1BJ" : "1AJ");
export function phrasesEmployeur(d: Dossier, apres: Employeur): string[] {
  const avant = d.ficheEmployeur, declarant = d.reglages.declarant, a = caseDe(avant, declarant), b = caseDe(apres, declarant), mots = motsPaie(apres).indemnites.nom, l: string[] = [];
  if (a !== b) l.push(`Déclaration : le salaire se note dans la case ${b}, au lieu de ${a}.`);
  const demandees = (e: Employeur): boolean => e.indemnites !== "comprises";
  if (demandees(avant) !== demandees(apres)) l.push(apres.indemnites === "comprises" ? "Salaire du mois : les indemnités ne sont plus demandées. Celles déjà saisies comptent toujours." : "Salaire du mois : les indemnités sont demandées, en plus du net imposable.");
  if (!demandees(avant) && demandees(apres)) {
    const vides = vivants(d.mois).filter((m) => m.cloture && m.indemnites === null && !estDeclaree(d.annees, m.annee));
    if (vides.length) l.push(`${pluriel(vides.length, "mois clôturé", "mois clôturés")} sans montant d'indemnités : ${enumerer(plages(vides))}. Avant de déclarer, il faudra les rouvrir et écrire ce montant, 0 s'il n'y en a pas.`);
  }
  if (apres.indemnites === "inconnu") l.push("Indemnités : à vérifier sur une fiche de paie. En attendant, elles sont comptées à part.");
  if (demandees(apres) && motsPaie(avant).indemnites.nom !== mots) l.push(`Salaire du mois : « ${mots} » remplace « ${motsPaie(avant).indemnites.nom} ».`);
  const annees = a === b ? [] : [...new Set(d.annees.map((x) => x.annee))].filter((x) => estDeclaree(d.annees, x)).sort();
  if (annees.length) l.push(`${annees.length > 1 ? `Les années ${enumerer(annees.map(String))} sont déclarées : ni leurs montants ni leur case ne changent.` : `L'année ${annees[0]} est déclarée : ni ses montants ni sa case ne changent.`}`);
  const gardees = anneesAvantChangement(d, apres, "").map((x) => String(x.annee));
  if (gardees.length) l.push(`${gardees.length > 1 ? `Années ${enumerer(gardees)}, pas encore déclarées` : `Année ${gardees[0]}, pas encore déclarée`} : l'employeur de l'année sera demandé avant de déclarer.`);
  return l;
}
