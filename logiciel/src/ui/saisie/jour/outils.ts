/** Affichage d'un jour : noms, couleurs, textes d'état, et lien entre une heure à l'écran et sa place dans le modèle. */
import { ferieLe, lundiDe } from "../../../core/calendrier.ts";
import { enfantParId, jourDu, vivants, type Contexte } from "../../../core/contexte.ts";
import { changerHeure, type Cible } from "../../../core/jour.ts";
import type { Creneau, Enfant, Jour, Mois, MotifEnfant, MotifSansAccueil, Presence } from "../../../core/modele.ts";
import { etatJour } from "../../../core/mois.ts";
import type { DateIso, Minutes } from "../../../core/types.ts";
import type { HorairesModule } from "../../../modules/ecrans.ts";
import { ecransDe } from "../../../modules/registre.ts";
import { dateLongue, heure } from "../../formats.ts";
import type { MoisOuvert } from "../ouvert.svelte.ts";
import { semainesAffichees } from "../semaine/jours.ts";

export const MOTIFS: Record<MotifSansAccueil, string> = { conges: "Congés", arret: "Arrêt maladie", formation: "Formation", rtt: "RTT", autre: "Autre absence", inconnu: "Absence" };
export const ABSENT: Record<MotifEnfant, string> = { malade: "malade", conges: "en congé", autre: "absence", inconnu: "absence" };

// --- Lignes d'un jour
export interface Ligne {
  /** Stable tant que le jour ne perd pas de relais : « e:… » pour un enfant, « r:0 » pour le premier relais. */
  readonly cle: string;
  readonly cible: Cible;
  readonly nom: string;
  readonly couleur: string;
  readonly enfant: Enfant | null;
  readonly presence: Presence;
}
const RELAIS = "var(--enfant-4)";
/** La même couleur partout pour un enfant ; la dernière pour les relais. */
export function couleurEnfant(enfants: readonly Enfant[], id: string): string {
  const i = vivants(enfants).findIndex((e) => e.id === id);
  return i < 0 ? RELAIS : `var(--enfant-${i % 4})`;
}
export function lignes(jour: Jour, enfants: readonly Enfant[]): Ligne[] {
  let relais = 0;
  return jour.presences.map((presence, rang): Ligne => {
    const { qui } = presence;
    if (qui.type === "relais") return { cle: `r:${relais++}`, cible: { type: "relais", rang }, nom: qui.prenom.trim() || "Sans prénom", couleur: RELAIS, enfant: null, presence };
    const enfant = enfantParId(enfants, qui.enfant);
    return { cle: `e:${qui.enfant}`, cible: { type: "enfant", enfant: qui.enfant }, nom: enfant?.prenom ?? "Enfant", couleur: couleurEnfant(enfants, qui.enfant), enfant, presence };
  });
}

// --- Une heure à l'écran
/** Une ligne d'horaires tenue par un module (les réunions) : sa clé est l'identifiant du module. null : ligne d'un enfant. */
const duModule = (ligne: string): HorairesModule | null => ecransDe(ligne).horaires ?? null;
/** `ligne` : clé d'une `Ligne`, ou identifiant d'un module. `rang` : place de l'horaire. */
export interface Bord { readonly date: DateIso; readonly ligne: string; readonly rang: number; readonly champ: keyof Creneau }
export const cleBord = (b: Bord): string => `${b.date}|${b.ligne}|${b.rang}|${b.champ}`;

export function creneauxDe(jour: Jour | null, ligne: string, enfants: readonly Enfant[]): readonly Creneau[] {
  if (!jour) return [];
  const h = duModule(ligne); if (h) return h.lire(jour);
  const p = lignes(jour, enfants).find((l) => l.cle === ligne)?.presence;
  return p && !p.absent ? p.creneaux : [];
}

const FIN = 1439;
/**
 * Jusqu'où une heure peut aller sans croiser l'autre bout ni un horaire voisin, bornes comprises.
 * `position` : endroit affiché, utile seulement si l'autre bout manque.
 */
export function limites(l: readonly Creneau[], rang: number, champ: keyof Creneau, position: number): readonly [number, number] {
  const c = l[rang], autre = (champ === "depart" ? c?.arrivee : c?.depart) ?? null, repere = autre ?? position;
  const voisins = l.flatMap((x, i) => (i === rang ? [] : [x.arrivee, x.depart])).filter((v) => v !== null);
  const avant = Math.max(0, ...voisins.filter((v) => (champ === "depart" ? v <= repere : v < repere)));
  const apres = Math.min(FIN, ...voisins.filter((v) => (champ === "depart" ? v > repere : v >= repere)));
  return champ === "depart" ? [autre === null ? avant : autre + 1, apres] : [avant, autre === null ? apres : autre - 1];
}

// --- Dessin d'un horaire, dans la semaine comme dans la frise
export interface Echelle { readonly de: number; readonly a: number }
/** De 7 h à 19 h au moins, en heures entières, avec un peu de place pour tirer au-delà. */
export const echelle = (minutes: readonly number[]): Echelle => ({
  de: Math.max(0, Math.floor(Math.min(420, ...minutes.map((v) => v - 15)) / 60) * 60),
  a: Math.min(1440, Math.ceil(Math.max(1140, ...minutes.map((v) => v + 30)) / 60) * 60)
});
export const pourcent = (e: Echelle, v: number): number => ((v - e.de) / (e.a - e.de)) * 100;
/** Où dessiner un horaire : l'heure qui manque est mise à l'heure habituelle, sinon une heure plus loin. */
export function placer(c: Creneau, habituel: Creneau | null): readonly [number, number] {
  const h = { a: habituel?.arrivee ?? 480, b: habituel?.depart ?? 1020 };
  if (c.arrivee === null && c.depart === null) return [h.a, h.b];
  if (c.depart === null) { const a = c.arrivee ?? h.a; return [a, h.b > a ? h.b : Math.min(FIN, a + 60)]; }
  if (c.arrivee === null) return [h.a < c.depart ? h.a : Math.max(0, c.depart - 60), c.depart];
  return [c.arrivee, c.depart > c.arrivee ? c.depart : Math.min(FIN, c.arrivee + 60)];
}

export function changerBord(mois: Mois, ctx: Contexte, b: Bord, v: Minutes | null): Mois {
  const h = duModule(b.ligne); if (h) return h.changer(mois, ctx, b.date, b.rang, b.champ, v);
  const jour = jourDu(mois, b.date), l = jour && lignes(jour, ctx.enfants).find((x) => x.cle === b.ligne);
  return l ? changerHeure(mois, ctx, b.date, l.cible, b.rang, b.champ, v) : mois;
}
export function nomBord(jour: Jour | null, b: Bord, enfants: readonly Enfant[]): string {
  const h = duModule(b.ligne); if (h) return `${h.nom}, ${h.bornes[b.champ === "arrivee" ? 0 : 1].toLowerCase()}`;
  const nom = jour ? lignes(jour, enfants).find((l) => l.cle === b.ligne)?.nom : undefined;
  return `${nom ?? "Enfant"}, ${b.champ === "arrivee" ? "arrivée" : "départ"}`;
}
/** Réglages de suite dans la même bulle : « Annuler » rend l'heure d'avant le premier. */
let suite: { readonly avant: Mois; readonly apres: Mois } | null = null;
export const finirSuite = (): void => { suite = null; };
export function poserHeure(ouvert: MoisOuvert, b: Bord, v: Minutes): void {
  const nom = nomBord(jourDu(ouvert.mois, b.date), b, ouvert.etat.dossier.enfants), avant = suite?.apres === ouvert.mois ? suite.avant : ouvert.mois;
  if (!ouvert.changer((m, ctx) => changerBord(m, ctx, b, v))) return;
  suite = { avant, apres: ouvert.mois };
  const { etat } = ouvert, ecrit = etat.dossier;
  etat.message = { texte: `${nom} : ${heure(v)}.`, action: { texte: "Annuler", faire: () => {
    const d = etat.dossier;
    if (d.mois !== ecrit.mois || d.absences !== ecrit.absences || d.enfants !== ecrit.enfants) { etat.message = { texte: "Une autre saisie a été faite depuis : à corriger à la main." }; return; }
    suite = null;
    ouvert.changerEnsemble({ mois: [{ ...avant, modifieLe: ouvert.ctx.maintenant }] });
    etat.message = { texte: "Annulé." };
  } } };
}

// --- État d'un jour
export type Genre = "habituel" | "modifie" | "a-completer" | "ferme" | "a-venir";
export interface EtatAffiche { readonly genre: Genre; readonly texte: string }
export function etatAffiche(o: MoisOuvert, date: DateIso): EtatAffiche {
  const mois = o.mois, e = etatJour(mois, date, o.ctx), note = jourDu(mois, date);
  // Un horaire tenu par un module actif se signale comme un écart, sans rien changer aux présences.
  if (e.etat !== "a-completer" && e.etat !== "sans-accueil" && note && o.etat.modules.aUnHoraire(note)) return { genre: "modifie", texte: "Modifié" };
  switch (e.etat) {
    case "habituel": return { genre: "habituel", texte: "Comme d'habitude" };
    case "modifie": return { genre: "modifie", texte: "Modifié" };
    case "a-completer": return { genre: "a-completer", texte: "À compléter" };
    case "sans-accueil": return { genre: "ferme", texte: MOTIFS[e.motif] };
    case "ferie": return { genre: "ferme", texte: "Férié" };
    case "rien-note": return !e.attendu ? { genre: "ferme", texte: "Pas d'accueil" } : e.aVenir ? { genre: "a-venir", texte: "Rien de prévu" } : { genre: "a-completer", texte: "Rien de noté" };
  }
}
const vide = (c: Creneau): boolean => c.arrivee === null && c.depart === null;
/** Horaires qui comptent, avec leur rang : une ligne ouverte et laissée vide à côté d'un horaire rempli n'en est pas un. */
export function utiles(l: readonly Creneau[]): { readonly c: Creneau; readonly rang: number }[] {
  const tous = (l.length ? l : [{ arrivee: null, depart: null }]).map((c, rang) => ({ c, rang })), remplis = tous.filter((x) => !vide(x.c));
  return remplis.length ? remplis : tous.slice(0, 1);
}
const lireCreneau = (c: Creneau): string => `${c.arrivee === null ? "arrivée manquante" : heure(c.arrivee)} à ${c.depart === null ? "départ manquant" : heure(c.depart)}`;
/** Le jour en une phrase, pour la lecture à voix haute. */
export function decrire(jour: Jour | null, date: DateIso, etat: EtatAffiche, enfants: readonly Enfant[], horaires: readonly HorairesModule[] = []): string {
  const debut = `${dateLongue(date)}, ${etat.genre === "ferme" && ferieLe(date) ? "férié" : etat.texte.toLowerCase()}`;
  if (!jour || jour.sansAccueil !== null) return debut;
  const l = [...lignes(jour, enfants).map(({ nom, presence: p }) => `${nom} ${p.absent ? ABSENT[p.motif] : utiles(p.creneaux).map((x) => lireCreneau(x.c)).join(" puis ")}`), ...horaires.flatMap((h) => h.lire(jour).map((c) => `${h.nom.toLowerCase()} ${lireCreneau(c)}`))];
  return `${debut} : ${l.join(", ") || "personne"}`;
}

// --- D'un jour à l'autre
export const datesDuMoisOuvert = (o: MoisOuvert): DateIso[] => semainesAffichees(o).flatMap((s) => s.dates);
/** Premier jour à regarder : à compléter, sinon différent de l'habitude, sinon le premier. */
export function jourAVoir(o: MoisOuvert, dates: readonly DateIso[]): DateIso | undefined {
  const genre = (g: Genre) => dates.find((d) => etatAffiche(o, d).genre === g);
  return genre("a-completer") ?? genre("modifie") ?? dates[0];
}
/** Jour affiché quand `ouvert.jour` est vide ou n'existe plus (un samedi vidé) : même semaine, sinon la première à relire. */
export function jourParDefaut(o: MoisOuvert): DateIso | undefined {
  const l = semainesAffichees(o), perdu = o.jour, meme = perdu && l.find((s) => s.lundi === lundiDe(perdu));
  if (meme) return meme.dates[meme.dates.length - 1];
  return jourAVoir(o, (l.find((s) => !s.relue) ?? l[0])?.dates ?? []);
}

// --- Parcours rapide au clavier : d'une heure à l'autre, puis au jour suivant
export const arrets = (zone: Element): HTMLElement[] => [...zone.querySelectorAll<HTMLElement>("[data-arret] input:not(:disabled), button[data-arret]")];
/** Faux si le jour n'a aucune heure à remplir : le parcours le saute. */
export function aUnArret(o: MoisOuvert, date: DateIso): boolean {
  const j = jourDu(o.mois, date);
  return j ? j.sansAccueil === null && (o.etat.modules.aUnHoraire(j) || j.presences.some((p) => !p.absent)) : etatAffiche(o, date).genre === "a-completer";
}
