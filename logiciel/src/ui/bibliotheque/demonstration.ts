/** L'exemple inventé, avec un seul module activé : pour les captures et pour « Voir avec l'exemple ». */
import { datesDuMois, jourSemaine } from "../../core/calendrier.ts";
import { ajouterEnfant } from "../../core/jour.ts";
import type { Dossier, Json, Mois } from "../../core/modele.ts";
import type { DateIso, Minutes } from "../../core/types.ts";
import { dossierExemple } from "../../exemple/exemple.ts";
import type { Capture } from "../../modules/contrat.ts";
import { ecransDe } from "../../modules/registre.ts";

/** Un identifiant qui n'est pas celui d'un module (« base ») : aucun module. */
export function dossierMontre(id: string, c: Pick<Capture, "vue" | "reglages">, aujourdhui: DateIso): Dossier {
  const d = dossierExemple(aujourdhui), vue = c.vue ?? "tableau", reglages = (x: string): Json => (x === id ? c.reglages : undefined) ?? d.modules.find((m) => m.id === x)?.reglages ?? null;
  const ids = vue === "tableau" || vue === id ? [id] : [id, vue], weekend = ecransDe(id).permet?.includes("week-end") ?? false;
  return {
    ...d, mois: weekend ? avecSamedi(d, aujourdhui) : d.mois, modules: ids.map((x) => ({ id: x, actif: true, reglages: reglages(x) })), reglages: { ...d.reglages, vueSaisie: vue },
    // Les mots courants, et non ceux d'un employeur précis.
    ficheEmployeur: { fiche: null, type: "collectivite", indemnites: "a-part" }
  };
}
/** Tom vient aussi un samedi, dans le mois à finir : sans cela, il n'y aurait rien à voir le week-end. */
function avecSamedi(d: Dossier, aujourdhui: DateIso): readonly Mois[] {
  const m = d.mois.find((x) => !x.cloture), tom = d.enfants[1], samedi = m && datesDuMois(m.annee, m.mois).filter((x) => jourSemaine(x) === 5)[1];
  if (!m || !tom || !samedi) return d.mois;
  const neuf = ajouterEnfant(m, { ...d, aujourdhui, maintenant: m.modifieLe }, samedi, tom.id, [{ arrivee: 540 as Minutes, depart: 840 as Minutes }]);
  return d.mois.map((x) => (x === m ? neuf : x));
}
/** Écran à montrer : celui de la première capture. null : rien à voir ailleurs que dans les Paramètres, déjà ouverts. */
export const ecranMontre = (l: readonly Capture[]): Capture | null => l.find((c) => c.page !== "parametres") ?? null;
