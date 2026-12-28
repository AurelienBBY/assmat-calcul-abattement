/** Le mot de l'employeur pour un accueil ponctuel : « relais » au CCAS de Grenoble, « ponctuel » ailleurs. */
import type { Employeur } from "../core/modele.ts";
import { ficheDe } from "./liste.ts";

export interface MotsPonctuel { /** « Accueil relais » */ readonly titre: string; /** « relais » */ readonly court: string; /** « Relais », « Accueil ponctuel » */ readonly bouton: string; /** « en relais », « en accueil ponctuel » */ readonly en: string }
export function motsPonctuel(e: Employeur): MotsPonctuel {
  const mot = ficheDe(e.fiche)?.motPonctuel;
  return mot ? { titre: `Accueil ${mot}`, court: mot, bouton: `${mot.charAt(0).toUpperCase()}${mot.slice(1)}`, en: `en ${mot}` } : { titre: "Accueil ponctuel", court: "ponctuel", bouton: "Accueil ponctuel", en: "en accueil ponctuel" };
}
