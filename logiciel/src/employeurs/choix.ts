/** Du choix de l'employeur aux réglages. Aucun montant ici : une fiche ne change que des mots, des cases et des modules proposés. */
import type { Employeur, Json, ModuleRegle } from "../core/modele.ts";
import type { FicheEmployeur } from "./contrat.ts";
import { lignes } from "./generiques.ts";
import { ficheDe } from "./liste.ts";

/** Aucune fiche : tout se règle à la main. */
export const AUTRE = "autre";
export interface ReponseEmployeur {
  /** Identifiant d'une fiche, `AUTRE`, ou null tant que rien n'est choisi. */
  readonly choix: string | null;
  /** Demandé seulement pour `AUTRE`. */
  readonly type: Employeur["type"];
  /** « inconnu » : « Je ne sais pas ». Compté comme à part, et l'écran le dit. */
  readonly indemnites: Employeur["indemnites"] | null;
}
export const SANS_REPONSE: ReponseEmployeur = { choix: null, type: null, indemnites: null };
export const reponseDe = (e: Employeur): ReponseEmployeur => ({ choix: e.fiche ?? (e.type === null ? null : AUTRE), type: e.type, indemnites: e.fiche === null && e.type === null ? null : e.indemnites });

/** La fiche ne le sait pas : la question est posée. */
export const demandeIndemnites = (r: ReponseEmployeur): boolean => r.choix !== null && (ficheDe(r.choix)?.indemnites ?? null) === null;
export function employeurDe(r: ReponseEmployeur): Employeur {
  const f = ficheDe(r.choix), dit = f?.indemnites ?? r.indemnites;
  return { fiche: f?.id ?? null, type: f ? f.type : r.choix === AUTRE ? r.type : null, indemnites: r.choix === null ? "a-part" : dit ?? "inconnu" };
}
/** Mots de la fiche de paie de cet employeur. */
export const motsPaie = (e: Employeur): FicheEmployeur["lignes"] => ficheDe(e.fiche)?.lignes ?? lignes;

/** Le même mot, au milieu d'une phrase : « indemnités », « IRF ». */
export const indemnitesDans = (e: Employeur): string => { const n = motsPaie(e).indemnites.nom; return n === n.toUpperCase() ? n : n.charAt(0).toLowerCase() + n.slice(1); };
/** Modules que la fiche propose, parmi ceux de cette version, et qui ne sont pas encore actifs. */
export const modulesProposes = (fiche: string | null, connus: readonly string[], actifs: readonly string[]): string[] => (ficheDe(fiche)?.modules ?? []).map((m) => m.id).filter((id) => connus.includes(id) && !actifs.includes(id));
/** Les active, avec les réglages de la fiche ; des réglages déjà faits par la personne passent avant. */
export function avecModules(l: readonly ModuleRegle[], ids: readonly string[], fiche: string | null, depart: (id: string) => Json): ModuleRegle[] {
  const prevus = new Map((ficheDe(fiche)?.modules ?? []).map((m) => [m.id, m.reglages])), pareil = (a: Json, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b);
  const neufs = ids.map((id): ModuleRegle => { const avant = l.find((m) => m.id === id), touche = avant !== undefined && avant.reglages !== null && !pareil(avant.reglages, depart(id)); return { id, actif: true, reglages: touche ? avant.reglages : prevus.get(id) ?? avant?.reglages ?? depart(id) }; });
  return [...l.filter((m) => !ids.includes(m.id)), ...neufs];
}
