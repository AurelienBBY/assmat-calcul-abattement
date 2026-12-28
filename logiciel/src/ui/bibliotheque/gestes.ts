/** Activer et désactiver, avec les mêmes phrases partout. */
import type { Module } from "../../modules/contrat.ts";
import { ecransDe } from "../../modules/registre.ts";
import type { Etat } from "../etat.svelte.ts";

export async function basculer(etat: Etat, m: Module, actif: boolean): Promise<void> {
  if (actif) { if (await etat.modules.activer(m.id)) etat.message = { texte: `${m.nom} : activé.` }; return; }
  if (!(await etat.modules.desactiver(m.id))) return; // la raison est déjà affichée
  etat.message = { texte: `${m.nom} : désactivé. Rien n'est effacé.`, action: { texte: "Annuler", faire: () => { void etat.modules.activer(m.id); } } };
}
export const phraseEffet = (m: Module): string => m.presentation.effet?.court ?? (m.famille === "situation" ? "Change la déclaration" : "Aucun effet sur la déclaration");
/** « 3 samedis saisis en 2026 » devient une phrase. */
export const phraseUtilise = (raison: string): string => `Déjà utilisé : ${raison.replace(/\.$/, "")}.`;

export type Rang = "saisie" | "bilan" | "parametres";
/** L'endroit où un module se voit d'abord. Une situation n'a pas d'écran à elle : ses endroits, écrits pour la personne, le disent. */
export function rangDe(m: Module): Rang {
  const e = ecransDe(m.id), ou = m.presentation.ou.join(" ").toLowerCase();
  if (m.famille === "situation") return /saisie|fiche du jour|ajouter/.test(ou) ? "saisie" : "bilan";
  return e.totaux ? "bilan" : e.vue || e.outils || e.horaires || e.notes || e.jour ? "saisie" : e.bilan || e.annee || e.justificatifs ? "bilan" : "parametres";
}
