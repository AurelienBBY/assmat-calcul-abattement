/** Pourquoi un mois en cours ne peut pas encore être validé, et ce qui le permettrait. */
import type { DateIso } from "../../core/types.ts";
import { dateLongue } from "../formats.ts";
export function attente(aujourdhui: DateIso, premier: DateIso, restants: readonly DateIso[]): string {
  const dernier = restants[restants.length - 1];
  if (premier > aujourdhui) return "Validation possible une fois le mois commencé.";
  if (!dernier) return "Validation possible à la fin du mois.";
  return `${restants.length > 1 ? "Encore des accueils prévus, le dernier" : "Encore un accueil prévu,"} ${dateLongue(dernier)}. Congés ou absence : les noter permet de valider sans attendre la fin du mois.`;
}
