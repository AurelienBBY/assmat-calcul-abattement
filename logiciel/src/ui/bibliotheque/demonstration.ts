/** L'exemple inventé, avec un seul module activé : pour les captures et pour « Voir avec l'exemple ». */
import type { Dossier } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";
import { dossierExemple } from "../../exemple/exemple.ts";
import type { Capture } from "../../modules/contrat.ts";

/** Un identifiant qui n'est pas celui d'un module (« base ») : aucun module. */
export function dossierMontre(id: string, vue: string, aujourdhui: DateIso): Dossier {
  const d = dossierExemple(aujourdhui), reglages = (x: string) => d.modules.find((m) => m.id === x)?.reglages ?? null;
  const ids = vue === "tableau" || vue === id ? [id] : [id, vue];
  return { ...d, modules: ids.map((x) => ({ id: x, actif: true, reglages: reglages(x) })), reglages: { ...d.reglages, vueSaisie: vue } };
}
/** Écran à montrer : celui de la première capture. null : rien à voir ailleurs que dans les Paramètres, déjà ouverts. */
export const ecranMontre = (l: readonly Capture[]): Capture | null => l.find((c) => c.page !== "parametres") ?? null;
