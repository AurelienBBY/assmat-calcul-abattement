/** Changer un jour. Chaque fonction rend un nouveau mois et passe par `remplacerJours` (verrou, relecture à refaire). */
import { enfantParId, jourDu, ModificationRefusee, remplacerJours, reglagesAnnee, type Contexte } from "./contexte.ts";
import { rttUtilisable } from "./rtt.ts";
import { horaireType, jourOuRien, jourSansAccueil, presenceDe, presencesHabituelles, ranger } from "./horaires.ts";
import { cleMois, type Creneau, type Jour, type Mois, type MotifEnfant, type MotifSansAccueil, type Presence } from "./modele.ts";
import type { DateIso, Id, Minutes } from "./types.ts";

/** Comme l'ancien outil. */
export const CRENEAUX_MAX = 3;
const VIDE: Creneau = { arrivee: null, depart: null };

/** Un relais n'a pas d'identifiant : il est désigné par sa place dans `presences` de ce jour. */
export type Cible = { readonly type: "enfant"; readonly enfant: Id } | { readonly type: "relais"; readonly rang: number };

/** Le jour à changer. Sans accueil : il faut d'abord rétablir l'accueil (`journeeHabituelle`, `retirerAbsences`). */
function ouvert(mois: Mois, date: DateIso): Jour {
  const j = jourDu(mois, date); if (j?.sansAccueil) throw new ModificationRefusee("jour-sans-accueil");
  return j ?? { date, sansAccueil: null, confirme: false, presences: [], reunions: [] };
}
const mettre = (mois: Mois, ctx: Contexte, j: Jour): Mois => remplacerJours(mois, ctx, new Map([[j.date, jourOuRien(j, ctx.enfants)]]));

function placeDe(j: Jour, c: Cible): number {
  const i = c.type === "relais" ? (j.presences[c.rang]?.qui.type === "relais" ? c.rang : -1) : j.presences.findIndex((p) => p.qui.type === "enfant" && p.qui.enfant === c.enfant);
  if (i < 0) throw new ModificationRefusee("introuvable");
  return i;
}
/** Un enfant pas encore noté ce jour-là s'ajoute avec `ajouterEnfant`. */
function changerPresence(mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, f: (p: Presence) => Presence): Mois {
  const j = ouvert(mois, date), i = placeDe(j, cible);
  return mettre(mois, ctx, { ...j, presences: j.presences.map((p, k) => (k === i ? f(p) : p)) });
}
/** Horaire proposé pour cet enfant, sinon une ligne vide à remplir. */
function propose(ctx: Contexte, date: DateIso, p: Presence): readonly Creneau[] {
  const e = p.qui.type === "enfant" ? enfantParId(ctx.enfants, p.qui.enfant) : null, c = e ? horaireType(e, date) : null;
  return c ? [c] : [VIDE];
}
const changer = (l: readonly Creneau[], rang: number, champ: keyof Creneau, heure: Minutes | null): Creneau[] => {
  const pleine = l.length ? l : [VIDE];
  if (!pleine[rang]) throw new ModificationRefusee("introuvable");
  return pleine.map((c, i) => (i === rang ? { ...c, [champ]: heure } : c));
};

// --- Présences
/** Une heure saisie pour un enfant absent le remet présent, avec son horaire habituel pour l'autre heure. */
export const changerHeure = (mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, rang: number, champ: keyof Creneau, heure: Minutes | null): Mois =>
  changerPresence(mois, ctx, date, cible, (p) => ({ qui: p.qui, absent: false, creneaux: changer(p.absent ? propose(ctx, date, p) : p.creneaux, rang, champ, heure) }));

export const ajouterCreneau = (mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, creneau: Creneau = VIDE): Mois =>
  changerPresence(mois, ctx, date, cible, (p) => {
    const l = p.absent ? propose(ctx, date, p) : p.creneaux;
    if (l.length >= CRENEAUX_MAX) throw new ModificationRefusee("trop-de-creneaux");
    return { qui: p.qui, absent: false, creneaux: [...l, creneau] };
  });
export const retirerCreneau = (mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, rang: number): Mois =>
  changerPresence(mois, ctx, date, cible, (p) => { if (p.absent || !p.creneaux[rang]) throw new ModificationRefusee("introuvable"); return { ...p, creneaux: p.creneaux.filter((_, i) => i !== rang) }; });

export const noterAbsent = (mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, motif: MotifEnfant): Mois => changerPresence(mois, ctx, date, cible, (p) => ({ qui: p.qui, absent: true, motif }));
/** Ajoute un enfant qui n'est pas noté ce jour-là, avec `creneaux`, sinon son horaire habituel, sinon une ligne à remplir. */
export function ajouterEnfant(mois: Mois, ctx: Contexte, date: DateIso, enfant: Id, creneaux?: readonly Creneau[]): Mois {
  const j = ouvert(mois, date), e = enfantParId(ctx.enfants, enfant); if (!e) throw new ModificationRefusee("introuvable");
  if (j.presences.some((p) => p.qui.type === "enfant" && p.qui.enfant === enfant)) throw new ModificationRefusee("deja-note");
  const p = presenceDe(enfant, []);
  return mettre(mois, ctx, { ...j, presences: ranger([...j.presences, presenceDe(enfant, creneaux?.length ? creneaux : propose(ctx, date, p))], ctx.enfants) });
}
/** Remet un enfant présent. `creneaux` : ses horaires d'avant l'absence, si l'écran les a gardés. */
export const noterPresent = (mois: Mois, ctx: Contexte, date: DateIso, cible: Cible, creneaux?: readonly Creneau[]): Mois =>
  changerPresence(mois, ctx, date, cible, (p) => (!p.absent && p.creneaux.length ? p : { qui: p.qui, absent: false, creneaux: creneaux?.length ? creneaux : propose(ctx, date, p) }));
/** L'enfant n'était pas attendu, ou le relais est retiré. Plus personne un jour habituel : la journée reste notée, sans présence. */
export function retirerPresence(mois: Mois, ctx: Contexte, date: DateIso, cible: Cible): Mois {
  const j = ouvert(mois, date), i = placeDe(j, cible);
  return mettre(mois, ctx, { ...j, presences: j.presences.filter((_, k) => k !== i) });
}

// --- Relais : le prénom n'est noté que ce jour-là, jamais dans la liste des enfants
export function ajouterRelais(mois: Mois, ctx: Contexte, date: DateIso, prenom: string, creneau: Creneau = VIDE): Mois {
  const j = ouvert(mois, date);
  return mettre(mois, ctx, { ...j, presences: [...j.presences, { qui: { type: "relais", prenom: prenom.trim(), ancienId: null }, absent: false, creneaux: [creneau] }] });
}
export const nommerRelais = (mois: Mois, ctx: Contexte, date: DateIso, rang: number, prenom: string): Mois =>
  changerPresence(mois, ctx, date, { type: "relais", rang }, (p) => (p.qui.type === "relais" ? { ...p, qui: { ...p.qui, prenom: prenom.trim() } } : p));

// --- Réunions
/** Refusé un jour où des enfants étaient attendus et où rien n'est noté : la réunion ferait passer l'oubli pour une journée complète. */
export const ajouterReunion = (mois: Mois, ctx: Contexte, date: DateIso, creneau: Creneau = VIDE): Mois => {
  if (date.startsWith(cleMois(mois.annee, mois.mois)) && !jourDu(mois, date) && presencesHabituelles(date, ctx.enfants).length) throw new ModificationRefusee("jour-a-noter");
  const j = ouvert(mois, date);
  return mettre(mois, ctx, { ...j, reunions: [...j.reunions, creneau] });
};
export function changerReunion(mois: Mois, ctx: Contexte, date: DateIso, rang: number, champ: keyof Creneau, heure: Minutes | null): Mois {
  const j = ouvert(mois, date); if (!j.reunions[rang]) throw new ModificationRefusee("introuvable");
  return mettre(mois, ctx, { ...j, reunions: changer(j.reunions, rang, champ, heure) });
}
export function retirerReunion(mois: Mois, ctx: Contexte, date: DateIso, rang: number): Mois {
  const j = ouvert(mois, date); if (!j.reunions[rang]) throw new ModificationRefusee("introuvable");
  return mettre(mois, ctx, { ...j, reunions: j.reunions.filter((_, i) => i !== rang) });
}

// --- Toute la journée
/** Aucun accueil : présences et réunions du jour sont effacées. Le motif « RTT » exige un droit à cette date. */
export function noterSansAccueil(mois: Mois, ctx: Contexte, date: DateIso, motif: MotifSansAccueil): Mois {
  if (motif === "rtt" && !rttUtilisable(reglagesAnnee(ctx.annees, mois.annee, ctx.maintenant), date)) throw new ModificationRefusee("rtt-indisponible");
  return mettre(mois, ctx, jourSansAccueil(date, motif));
}
/** Journée habituelle ; les réunions restent. Un jour férié redevient férié, sauf `memeFerie` (accueil malgré tout). */
export function journeeHabituelle(mois: Mois, ctx: Contexte, date: DateIso, memeFerie = false): Mois {
  return mettre(mois, ctx, { date, sansAccueil: null, confirme: false, presences: presencesHabituelles(date, ctx.enfants, memeFerie), reunions: jourDu(mois, date)?.reunions ?? [] });
}
