import type { Annee } from "./modele.ts";
import type { DateIso } from "./types.ts";

/** Un RTT ne se pose que dans la période d'utilisation de l'année. `annee` vient de `reglagesAnnee`. */
export const rttUtilisable = (annee: Annee, date: DateIso): boolean => annee.rtt !== null && annee.rtt.actif && annee.rtt.du <= date && date <= annee.rtt.au;
