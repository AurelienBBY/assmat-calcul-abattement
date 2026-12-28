/** Saisie d'un enfant et de ses horaires habituels, partagée par la première ouverture et les Paramètres. Aucune écriture ici. */
import { vivants } from "../../core/contexte.ts";
import { controlerSemaine } from "../../core/horaires.ts";
import type { Creneau, Enfant, Periode, Semaine } from "../../core/modele.ts";
import type { DateIso, Id, Minutes } from "../../core/types.ts";
import { dateComplete, heure } from "../formats.ts";

export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
const VIDE: Creneau = { arrivee: null, depart: null };

/** Un horaire commun à plusieurs jours, ou un horaire par jour. Les deux saisies sont gardées : changer d'avis ne perd rien. */
export interface SaisieSemaine { readonly differents: boolean; readonly jours: readonly boolean[]; readonly commun: Creneau; readonly parJour: readonly Creneau[] }
export const semaineNeuve = (): SaisieSemaine => ({ differents: false, jours: JOURS.map((_, i) => i < 5), commun: VIDE, parJour: JOURS.map(() => VIDE) });

const rempli = (c: Creneau | null | undefined): c is Creneau => !!c && (c.arrivee !== null || c.depart !== null);
const meme = (a: Creneau, b: Creneau): boolean => a.arrivee === b.arrivee && a.depart === b.depart;
export function semaineDe(s: SaisieSemaine): Semaine {
  const j = (i: number): Creneau | null => { const c = s.differents ? s.parJour[i] : s.jours[i] ? s.commun : null; return rempli(c) ? c : null; };
  return [j(0), j(1), j(2), j(3), j(4), j(5), j(6)];
}
export function saisieDe(semaine: Semaine): SaisieSemaine {
  const pleins = semaine.filter(rempli), commun = pleins[0]; if (!commun) return semaineNeuve();
  return { differents: !pleins.every((c) => meme(c, commun)), jours: semaine.map(rempli), commun, parJour: semaine.map((c) => c ?? VIDE) };
}
/** Coché : chaque jour part de l'horaire commun, sauf s'il avait déjà le sien. Décoché : le premier horaire rempli vaut pour tous les jours d'accueil. */
export function basculer(s: SaisieSemaine, differents: boolean): SaisieSemaine {
  if (differents === s.differents) return s;
  const premier = s.parJour.find(rempli);
  if (!differents) return premier ? { ...s, differents, commun: premier, jours: s.parJour.map(rempli) } : { ...s, differents };
  const intact = premier && meme(premier, s.commun) && s.parJour.every((c, i) => rempli(c) === s.jours[i]);
  return { ...s, differents, parJour: intact ? s.parJour : s.jours.map((oui) => (oui ? s.commun : VIDE)) };
}

/** `champ` : valeur de `data-champ` où ramener le clavier. */
export interface Faute { readonly champ: string | null; readonly texte: string }
/** `vide` : aucun jour d'accueil est accepté (enfant sans horaires réguliers). */
export function fauteSemaine(s: SaisieSemaine, vide: boolean): Faute | null {
  if (!s.differents && s.jours.some(Boolean) && (s.commun.arrivee === null || s.commun.depart === null))
    return { champ: s.commun.arrivee === null ? "arrivee" : "depart", texte: "Indiquer l'heure d'arrivée et l'heure de départ, ou retirer tous les jours si l'enfant n'a pas d'horaires réguliers." };
  const d = controlerSemaine(semaineDe(s))[0]; if (!d) return null;
  if (d.jour === null) return vide ? null : { champ: "jours", texte: "Choisir au moins un jour. Si l'accueil s'arrête, indiquer plutôt le dernier jour d'accueil." };
  const jour = JOURS[d.jour] ?? "", c = s.parJour[d.jour];
  if (!s.differents) return { champ: "depart", texte: "Le départ doit être après l'arrivée." };
  return d.defaut === "incomplet" ? { champ: `${c?.arrivee === null ? "arrivee" : "depart"}-${d.jour}`, texte: `Indiquer l'arrivée et le départ du ${jour}, ou laisser les deux vides.` } : { champ: `depart-${d.jour}`, texte: `Le départ du ${jour} doit être après l'arrivée.` };
}

export interface SaisieEnfant { readonly prenom: string; readonly premierJour: DateIso | null; readonly dernierJour: DateIso | null; readonly semaine: SaisieSemaine }
export const enfantNeuf = (): SaisieEnfant => ({ prenom: "", premierJour: null, dernierJour: null, semaine: semaineNeuve() });
export const commenceEnfant = (e: SaisieEnfant): boolean => e.prenom.trim() !== "" || e.premierJour !== null || e.dernierJour !== null || rempli(e.semaine.commun) || e.semaine.parJour.some(rempli);

const nu = (t: string): string => t.trim().replace(/\s+/g, " ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Deux enfants au même prénom seraient impossibles à distinguer dans la saisie et sur les documents. */
export function fautePrenom(prenom: string, autres: readonly string[]): Faute | null {
  if (!prenom.trim()) return { champ: "prenom", texte: "Indiquer le prénom." };
  return autres.some((a) => nu(a) === nu(prenom)) ? { champ: "prenom", texte: `« ${prenom.trim()} » est déjà dans la liste. Ajouter une initiale pour les distinguer, par exemple « ${prenom.trim()} B. ».` } : null;
}
export const fauteDates = (premier: DateIso | null, dernier: DateIso | null): Faute | null =>
  premier !== null && dernier !== null && dernier < premier ? { champ: "dernier", texte: "Le dernier jour doit être après le premier." } : null;
export const fauteEnfant = (e: SaisieEnfant, autres: readonly string[]): Faute | null => fautePrenom(e.prenom, autres) ?? fauteDates(e.premierJour, e.dernierJour) ?? fauteSemaine(e.semaine, true);

export function creerEnfant(e: SaisieEnfant, id: Id, maintenant: string): Enfant {
  const semaine = semaineDe(e.semaine);
  return { id, prenom: e.prenom.trim(), premierJour: e.premierJour, dernierJour: e.dernierJour, horaires: semaine.some((c) => c !== null) ? [{ du: null, semaine }] : [], salaireMajore: [], repasFournis: [], ancienId: null, modifieLe: maintenant, supprimeLe: null };
}
/** Prénoms des autres enfants, partis compris. */
export const autresPrenoms = (enfants: readonly Enfant[], sauf: Id | null): string[] => vivants(enfants).filter((e) => e.id !== sauf).map((e) => e.prenom);

// ---------------------------------------------------------------- Périodes (repas, salaire majoré)
export interface SaisiePeriode { readonly du: DateIso | null; readonly au: DateIso | null }
/** Les lignes entièrement vides sont ignorées. */
export function lirePeriodes(l: readonly SaisiePeriode[]): { readonly etat: "ok"; readonly periodes: readonly Periode[] } | { readonly etat: "faute"; readonly faute: Faute } {
  const faute = (champ: string, texte: string) => ({ etat: "faute", faute: { champ, texte } }) as const, bonnes: { readonly rang: number; readonly p: Periode }[] = [];
  for (const [rang, x] of l.entries()) {
    if (x.du === null) { if (x.au === null) continue; return faute(`du-${rang}`, "Indiquer le début de la période."); }
    if (x.au !== null && x.au < x.du) return faute(`au-${rang}`, "La fin doit être après le début.");
    bonnes.push({ rang, p: { du: x.du, au: x.au } });
  }
  bonnes.sort((a, b) => (a.p.du < b.p.du ? -1 : 1));
  for (const [i, b] of bonnes.entries()) {
    const a = bonnes[i - 1]; if (!a) continue;
    if (a.p.au === null) return faute(`au-${a.rang}`, `Indiquer la fin de la période du ${dateComplete(a.p.du)} : une autre commence le ${dateComplete(b.p.du)}.`);
    if (b.p.du <= a.p.au) return faute(`du-${b.rang}`, `Deux périodes se chevauchent : la précédente finit le ${dateComplete(a.p.au)}.`);
  }
  return { etat: "ok", periodes: bonnes.map((b) => b.p) };
}

// ---------------------------------------------------------------- Phrases
const h = (m: Minutes | null): string => (m === null ? "?" : heure(m));
export const texteHoraire = (c: Creneau | null): string => (rempli(c) ? `${h(c.arrivee)}–${h(c.depart)}` : "—");
/** « du lundi au vendredi », « lundi, mardi et samedi » : une suite d'au moins cinq jours est réunie. */
export const texteJours = (l: readonly number[]): string => { const a = l[0] ?? 0, b = l[l.length - 1] ?? 0; return l.length > 4 && b - a === l.length - 1 ? `du ${JOURS[a] ?? ""} au ${JOURS[b] ?? ""}` : enumerer(l.map((i) => JOURS[i] ?? "")); };
/** « du lundi au vendredi, 8h–17h30 », « lundi et mardi, 8h–17h », « lundi 8h–17h, jeudi 9h–12h » */
export function texteSemaine(s: Semaine): string {
  const l = s.flatMap((c, i) => (rempli(c) ? [{ c, i, jour: JOURS[i] ?? "" }] : [])), un = l[0]; if (!un) return "sans horaires réguliers";
  if (!l.every((x) => meme(x.c, un.c))) return l.map((x) => `${x.jour} ${texteHoraire(x.c)}`).join(", ");
  return `${texteJours(l.map((x) => x.i))}, ${texteHoraire(un.c)}`;
}
/** « a, b et c » */
export const enumerer = (l: readonly string[]): string => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);
export const textePeriode = (p: Periode): string => (p.au === null ? `depuis le ${dateComplete(p.du)}` : p.du === p.au ? `le ${dateComplete(p.du)}` : `du ${dateComplete(p.du)} au ${dateComplete(p.au)}`);
export const texteDates = (e: Pick<Enfant, "premierJour" | "dernierJour">, aujourdhui: DateIso): string =>
  [e.premierJour ? `${e.premierJour > aujourdhui ? "à partir du" : "depuis le"} ${dateComplete(e.premierJour)}` : "", e.dernierJour ? `jusqu'au ${dateComplete(e.dernierJour)}` : ""].filter(Boolean).join(", ");
