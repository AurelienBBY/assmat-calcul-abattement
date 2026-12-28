/** Dire où une situation sert déjà. Partagé par les modules « situation ». */
import { vivants } from "../core/contexte.ts";
import type { Dossier, Enfant, Presence } from "../core/modele.ts";
import type { DateIso, Id } from "../core/types.ts";
import type { Source } from "./contrat.ts";

const NOTICE = { texte: "Impôts : notice des assistants maternels, revenus 2025 (2041-GJ)", adresse: "https://www.impots.gouv.fr/sites/default/files/formulaires/2041-gj/2026/2041-gj_5462.pdf", verifieLe: "2026-12-28" } satisfies Source;
const QUESTION = { texte: "Impôts : « Je suis assistant(e) maternel(le). Comment dois-je déclarer mes revenus ? »", adresse: "https://www.impots.gouv.fr/particulier/questions/je-suis-assistante-maternelle-comment-dois-je-declarer-mes-revenus", verifieLe: "2026-12-28" } satisfies Source;
export const SOURCES: readonly Source[] = [QUESTION, NOTICE];

/** Jours où une présence répond à la question, année par année, de la plus récente à la plus ancienne. */
export function joursParAnnee(d: Dossier, f: (p: Presence, date: DateIso) => boolean): { readonly annee: number; readonly jours: readonly DateIso[] }[] {
  const par = new Map<number, DateIso[]>();
  for (const m of vivants(d.mois)) for (const j of m.jours) if (j.sansAccueil === null && j.presences.some((p) => f(p, j.date))) par.set(m.annee, [...(par.get(m.annee) ?? []), j.date]);
  return [...par].map(([annee, jours]) => ({ annee, jours })).sort((a, b) => b.annee - a.annee);
}
/** Enfants de la liste, et ceux qui n'y sont plus mais dont des présences comptent encore. */
export function enfantsQuiComptent(d: Dossier): Enfant[] {
  const notes = new Set<Id>(); for (const m of vivants(d.mois)) for (const j of m.jours) for (const p of j.presences) if (p.qui.type === "enfant") notes.add(p.qui.enfant);
  return d.enfants.filter((e) => e.supprimeLe === null || notes.has(e.id));
}
/** « Léa », « Léa et Tom » */
export const prenoms = (l: readonly Enfant[]): string => { const n = l.map((e) => e.prenom.trim() || "un enfant sans prénom"); return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} et ${n[n.length - 1] ?? ""}`; };
