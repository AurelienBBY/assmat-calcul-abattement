/**
 * Ce que montre le tableau : une colonne par jour, une ligne par enfant ou relais. Rien n'est calculé ici, tout vient de `src/core`.
 * Le calendrier d'une vue par jour lit les mêmes colonnes.
 */
import { estWeekend, ferieLe, jourSemaine } from "../../../core/calendrier.ts";
import { enfantParId, jourDu, type Contexte } from "../../../core/contexte.ts";
import { horairesARevoir, type PointHoraire } from "../../../core/controles.ts";
import { sansPersonne } from "../../../core/mois.ts";
import { creneauVide, estAccueilli, horaireHabituel, presencesHabituelles, weekendAttendu } from "../../../core/horaires.ts";
import { ajouterEnfant, ajouterRelais, changerHeure, noterAbsent, noterPresent, retirerPresence, type Cible } from "../../../core/jour.ts";
import type { Creneau, Enfant, Jour, Mois, MotifEnfant, MotifSansAccueil, Presence } from "../../../core/modele.ts";
import type { DateIso, Id, Minutes } from "../../../core/types.ts";
import { dateLongue, heure, lireHeureSaisie, majuscule, type Lecture } from "../../formats.ts";
import { couleurEnfant } from "../jour/outils.ts";
import type { Modification } from "../ouvert.svelte.ts";

// ---------------------------------------------------------------- Codes de la fiche papier
export const MOTIFS: Record<MotifSansAccueil, { readonly code: string; readonly nom: string }> = {
  conges: { code: "CA", nom: "Congés" }, arret: { code: "AM", nom: "Arrêt maladie" }, formation: { code: "FO", nom: "Formation" },
  rtt: { code: "RTT", nom: "RTT" }, autre: { code: "AU", nom: "Autre absence" }, inconnu: { code: "Abs.", nom: "Absence sans motif" }
};
export const MOTIFS_ENFANT: Record<MotifEnfant, { readonly code: string; readonly nom: string }> = {
  malade: { code: "EM", nom: "malade" }, conges: { code: "EC", nom: "en congé" }, autre: { code: "Abs.", nom: "absence" }, inconnu: { code: "Abs.", nom: "absence" }
};
const MOTS_MATERNELLE: Readonly<Record<string, MotifSansAccueil>> = { ca: "conges", conge: "conges", conges: "conges", am: "arret", arret: "arret", malade: "arret", maladie: "arret", fo: "formation", formation: "formation", rtt: "rtt", au: "autre", autre: "autre" };
const MOTS_ENFANT: Readonly<Record<string, MotifEnfant>> = { em: "malade", malade: "malade", ec: "conges", conge: "conges", conges: "conges", abs: "autre", absent: "autre", absente: "autre" };
const mot = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.\s]/g, "");
const dans = <T>(l: Readonly<Record<string, T>>, t: string): T | null => (Object.hasOwn(l, mot(t)) ? l[mot(t)] ?? null : null);

/** Une case d'enfant contient une heure ou un motif d'absence. */
export type Valeur = Minutes | MotifEnfant;
export function lireCase(texte: string): Lecture<Valeur> {
  const motif = dans(MOTS_ENFANT, texte);
  return motif ? { etat: "ok", valeur: motif } : lireHeureSaisie(texte);
}
export function lireCode(texte: string): Lecture<MotifSansAccueil> {
  if (!mot(texte)) return texte.trim() ? { etat: "incompris" } : { etat: "vide" };
  const motif = dans(MOTS_MATERNELLE, texte);
  return motif ? { etat: "ok", valeur: motif } : { etat: "incompris" };
}
/** Pourquoi le texte d'une case n'est pas compris, et quoi écrire. */
export function raison(texte: string, maternelle: boolean): string {
  if (maternelle) return dans(MOTS_ENFANT, texte) ? "EM et EC se notent sur la ligne de l'enfant." : "Codes possibles : CA, AM, FO, RTT, AU.";
  return dans(MOTS_MATERNELLE, texte) ? "CA, AM, FO, RTT et AU se notent sur la ligne « Ass. maternelle ». Pour un enfant : EM ou EC." : "Exemples : 8h30, EM (enfant malade), EC (enfant en congé).";
}

// ---------------------------------------------------------------- Lignes et colonnes
export interface Ligne { readonly cle: string; readonly nom: string; readonly enfant: Id | null; readonly couleur: string }
export type Cellule =
  | { readonly genre: "simple"; readonly arrivee: Minutes | null; readonly depart: Minutes | null; readonly motif: MotifEnfant | null; readonly modifie: Champs; readonly manque: Champs }
  /** Plusieurs horaires : la case n'en montrerait qu'un, elle ouvre donc la fiche du jour. */
  | { readonly genre: "fiche"; readonly horaires: readonly string[]; readonly manque: boolean };
type Champs = { readonly arrivee: boolean; readonly depart: boolean };
const NON: Champs = { arrivee: false, depart: false }, OUI: Champs = { arrivee: true, depart: true };
const VIDE: Extract<Cellule, { readonly genre: "simple" }> = { genre: "simple", arrivee: null, depart: null, motif: null, modifie: NON, manque: NON };

export interface Colonne {
  readonly date: DateIso;
  readonly numero: number;
  readonly weekend: boolean;
  /** « a-remplir » : un enfant était attendu et rien n'est noté. « repos » : week-end sans saisie. */
  readonly etat: "ouvert" | "sans-accueil" | "ferie" | "a-remplir" | "repos";
  readonly motif: MotifSansAccueil | null;
  readonly ferie: string | null;
  readonly aCompleter: boolean;
  readonly modifie: boolean;
  readonly cellules: ReadonlyMap<string, Cellule>;
}
const COURTS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as const;
export const jourCourt = (d: DateIso): string => COURTS[jourSemaine(d)] ?? "";
export const texteCreneau = (c: Creneau): string => `${c.arrivee === null ? "?" : heure(c.arrivee)}–${c.depart === null ? "?" : heure(c.depart)}`;

/** Un horaire ajouté puis laissé vide ne compte pas, sauf s'il est seul. */
const remplis = (l: readonly Creneau[]): readonly Creneau[] => { const r = l.filter((c) => !creneauVide(c)); return r.length ? r : l.slice(0, 1); };
const cleDe = (p: Presence): string => (p.qui.type === "enfant" ? p.qui.enfant : `relais:${p.qui.prenom.trim().toLowerCase()}`);

/** Jours du mois à montrer. Samedi et dimanche : avec le module « week-end » (`tous`), ou s'ils sont saisis, attendus ou choisis. */
export const joursMontres = (mois: Mois, dates: readonly DateIso[], enfants: readonly Enfant[], tous: boolean, aUnHoraire: (j: Jour) => boolean, choisi: DateIso | null): DateIso[] =>
  dates.filter((d) => { const j = jourDu(mois, d); return tous || !estWeekend(d) || d === choisi || (j !== null && (!sansPersonne(j) || aUnHoraire(j))) || weekendAttendu(d, enfants); });

/** Lignes de tout le mois, pour qu'elles ne changent pas d'une moitié à l'autre. `gardes` : relais vidés de leur dernier jour pendant la saisie. */
export function lignes(mois: Mois, dates: readonly DateIso[], enfants: readonly Enfant[], gardes: ReadonlyMap<string, string>): Ligne[] {
  const notes = new Set<string>(), relais = new Map(gardes);
  for (const j of mois.jours) for (const p of j.presences) { notes.add(cleDe(p)); if (p.qui.type === "relais" && !relais.has(cleDe(p))) relais.set(cleDe(p), p.qui.prenom.trim() || "Sans prénom"); }
  return [
    ...enfants.flatMap((e) => (notes.has(e.id) || (e.supprimeLe === null && dates.some((d) => estAccueilli(e, d))) ? [{ cle: e.id, nom: e.prenom, enfant: e.id, couleur: couleurEnfant(enfants, e.id) }] : [])),
    ...[...relais].sort(([, a], [, b]) => a.localeCompare(b, "fr")).map(([cle, nom]) => ({ cle, nom, enfant: null, couleur: "var(--enfant-4)" }))
  ];
}

/** `aUnHoraire` : le jour porte aussi un horaire d'un module actif (une réunion). */
export interface Lecteur extends Pick<Contexte, "enfants"> { readonly aUnHoraire: (j: Jour) => boolean }
/** `limite` : seuls les jours d'avant sont signalés à compléter ; null = tout le mois. `tous` : un week-end vide se remplit comme un autre jour. */
export function colonne(date: DateIso, note: Jour | null, ctx: Lecteur, limite: DateIso | null, tous = false): Colonne {
  const numero = Number(date.slice(8)), weekend = estWeekend(date), ferie = ferieLe(date), passe = limite === null || date < limite;
  const base = { date, numero, weekend, ferie, motif: null, aCompleter: false, modifie: false, cellules: new Map<string, Cellule>() };
  const attendus = presencesHabituelles(date, ctx.enfants), annexe = note !== null && ctx.aUnHoraire(note);
  // Un jour qui n'existe que pour la donnée d'un module éteint reste ce qu'il est sans elle.
  const j = note && (annexe || attendus.length || !sansPersonne(note)) ? note : null;
  if (!j) return ferie ? { ...base, etat: "ferie" } : attendus.length ? { ...base, etat: "a-remplir", aCompleter: passe } : weekend && !tous ? { ...base, etat: "repos" } : { ...base, etat: "ouvert" };
  if (j.sansAccueil !== null) return { ...base, etat: "sans-accueil", motif: j.sansAccueil };

  const points = passe ? horairesARevoir(j) : [], cellules = base.cellules;
  for (const [rang, p] of j.presences.entries()) {
    const cle = cleDe(p), point = points.find((x) => x.rang === rang), deja = cellules.get(cle);
    const horaires = p.absent ? [MOTIFS_ENFANT[p.motif].nom] : remplis(p.creneaux).map(texteCreneau);
    // Deux relais du même prénom le même jour partagent une ligne : la fiche les montre tous.
    if (deja) cellules.set(cle, { genre: "fiche", horaires: [...(deja.genre === "fiche" ? deja.horaires : [deja.motif ? MOTIFS_ENFANT[deja.motif].nom : texteCreneau(deja)]), ...horaires], manque: Boolean(point) || (deja.genre === "fiche" ? deja.manque : deja.manque.arrivee || deja.manque.depart) });
    else if (p.absent) cellules.set(cle, { ...VIDE, motif: p.motif });
    else if (remplis(p.creneaux).length > 1) cellules.set(cle, { genre: "fiche", horaires, manque: Boolean(point) });
    else {
      const c = remplis(p.creneaux)[0] ?? { arrivee: null, depart: null }, e = p.qui.type === "enfant" ? enfantParId(ctx.enfants, p.qui.enfant) : null, h = e && horaireHabituel(e, date);
      cellules.set(cle, { genre: "simple", arrivee: c.arrivee, depart: c.depart, motif: null,
        modifie: e ? { arrivee: c.arrivee !== (h?.arrivee ?? null), depart: c.depart !== (h?.depart ?? null) } : NON,
        manque: { arrivee: point?.defaut === "arrivee-manquante" || point?.defaut === "horaire-vide", depart: point !== undefined && point.defaut !== "arrivee-manquante" } });
    }
  }
  // Attendu et pas noté : la case est vide, mais c'est un changement.
  for (const p of attendus) if (!cellules.has(cleDe(p))) cellules.set(cleDe(p), { ...VIDE, modifie: OUI });
  return {
    ...base, etat: "ouvert", cellules, aCompleter: points.length > 0,
    modifie: annexe || j.presences.some((p) => p.qui.type === "relais") || [...cellules.values()].some((c) => c.genre === "fiche" || c.motif !== null || c.modifie.arrivee || c.modifie.depart)
  };
}
export const celluleDe = (c: Colonne, l: Ligne): Cellule => c.cellules.get(l.cle) ?? VIDE;

/** Une colonne n'est refaite que si son jour a changé : sinon une frappe redessinerait tout le mois. */
export function creerColonnes(): (mois: Mois, dates: readonly DateIso[], ctx: Lecteur, limite: DateIso | null, tous?: boolean) => Colonne[] {
  const connues = new Map<DateIso, { readonly j: Jour | null; readonly enfants: readonly Enfant[]; readonly aUnHoraire: Lecteur["aUnHoraire"]; readonly limite: DateIso | null; readonly tous: boolean; readonly c: Colonne }>();
  return (mois, dates, ctx, limite, tous = false) => dates.map((d) => {
    const j = jourDu(mois, d), vue = connues.get(d);
    if (vue && vue.j === j && vue.enfants === ctx.enfants && vue.aUnHoraire === ctx.aUnHoraire && vue.limite === limite && vue.tous === tous) return vue.c;
    const c = colonne(d, j, ctx, limite, tous);
    connues.set(d, { j, enfants: ctx.enfants, aUnHoraire: ctx.aUnHoraire, limite, tous, c });
    return c;
  });
}

// ---------------------------------------------------------------- Écrire dans une case
const cibleDe = (mois: Mois, date: DateIso, l: Ligne): Cible | null => {
  const rang = jourDu(mois, date)?.presences.findIndex((p) => cleDe(p) === l.cle) ?? -1;
  return rang < 0 ? null : l.enfant ? { type: "enfant", enfant: l.enfant } : { type: "relais", rang };
};
/** Une heure, un code, ou null pour une case vidée : absence retirée, heure effacée, ou enfant retiré quand il ne reste aucune heure. */
export const ecrireCase = (l: Ligne, date: DateIso, champ: keyof Creneau, v: Valeur | null): Modification => (mois, ctx) => {
  const deja = cibleDe(mois, date, l);
  if (v === null && !deja) return mois;
  const m = deja ? mois : l.enfant ? ajouterEnfant(mois, ctx, date, l.enfant) : ajouterRelais(mois, ctx, date, l.cle === "relais:" ? "" : l.nom), cible = deja ?? cibleDe(m, date, l);
  if (!cible) return mois;
  if (typeof v === "string") return noterAbsent(m, ctx, date, cible, v);
  const p = jourDu(m, date)?.presences.find((x) => cleDe(x) === l.cle), autre = champ === "arrivee" ? "depart" : "arrivee";
  const c = p && !p.absent ? remplis(p.creneaux)[0] : undefined, rang = c && p && !p.absent ? p.creneaux.indexOf(c) : 0;
  if (v === null && p?.absent) return noterPresent(m, ctx, date, cible);
  if (v === null && p && !p.absent && (c?.[autre] ?? null) === null) return retirerPresence(m, ctx, date, cible);
  return changerHeure(m, ctx, date, cible, rang, champ, v);
};

// ---------------------------------------------------------------- Mots
/** « heure de départ manquante (Tom) » */
export function textePoint(p: PointHoraire, enfants: readonly Enfant[]): string {
  const nom = p.qui.type === "relais" ? p.qui.prenom.trim() || "enfant sans prénom" : enfantParId(enfants, p.qui.enfant)?.prenom ?? "enfant";
  const quoi = { "horaire-vide": "horaire manquant", "arrivee-manquante": "heure d'arrivée manquante", "depart-manquant": "heure de départ manquante", "depart-avant-arrivee": "le départ est avant l'arrivée", chevauchement: "deux horaires se chevauchent" }[p.defaut];
  return `${quoi} (${nom})`;
}
export const etatEnMots = (c: Colonne): string => (c.aCompleter ? "à compléter" : c.motif ? MOTIFS[c.motif].nom.toLowerCase().replace("rtt", "RTT") : c.etat === "ferie" ? `férié, ${c.ferie}` : c.modifie ? "modifié" : "");
/** « Mercredi 9 décembre » */
export const titreJour = (d: DateIso): string => majuscule(dateLongue(d));
