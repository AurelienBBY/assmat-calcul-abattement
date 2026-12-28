/** Situations dont les écrans existaient avant les modules : ils ne s'affichent que si le module est actif, ou déjà utilisé. */
import type { Dossier } from "../core/modele.ts";
import { ficheDe } from "../employeurs/liste.ts";
import accueilPonctuel from "../modules/accueil-ponctuel/module.ts";
import { estActif } from "../modules/contrat.ts";
import repasFournis from "../modules/repas-fournis/module.ts";
import salaireMajore from "../modules/salaire-majore/module.ts";
import weekEnd from "../modules/week-end/module.ts";

export const avecWeekend = (d: Dossier): boolean => estActif(weekEnd, d);
export const avecSalaireMajore = (d: Dossier): boolean => estActif(salaireMajore, d);
export const avecRepas = (d: Dossier): boolean => estActif(repasFournis, d);
export const avecPonctuel = (d: Dossier): boolean => estActif(accueilPonctuel, d);

/** Le mot de l'employeur pour un accueil ponctuel : « relais » au CCAS de Grenoble, « ponctuel » ailleurs. */
export interface MotsPonctuel { /** « Accueil relais » */ readonly titre: string; /** « relais » */ readonly court: string; /** « Relais », « Accueil ponctuel » */ readonly bouton: string; /** « en relais », « en accueil ponctuel » */ readonly en: string }
export function motsPonctuel(d: Dossier): MotsPonctuel {
  const mot = ficheDe(d.ficheEmployeur.fiche)?.motPonctuel;
  return mot ? { titre: `Accueil ${mot}`, court: mot, bouton: `${mot.charAt(0).toUpperCase()}${mot.slice(1)}`, en: `en ${mot}` } : { titre: "Accueil ponctuel", court: "ponctuel", bouton: "Accueil ponctuel", en: "en accueil ponctuel" };
}
