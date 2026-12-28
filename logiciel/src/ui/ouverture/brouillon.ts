/**
 * Première ouverture en cours. Rien n'est écrit dans les données avant la fin : le brouillon est gardé à part, sur cet ordinateur,
 * pour reprendre au même endroit après une fermeture. Il est effacé dès que des données existent.
 */
import { cleMois } from "../../core/modele.ts";
import { lireDate, type DateIso, type Minutes } from "../../core/types.ts";
import type { Creneau } from "../../core/modele.ts";
import { SANS_REPONSE, type ReponseEmployeur } from "../../employeurs/choix.ts";
import type { SaisieEnfant, SaisieSemaine } from "../parametres/enfant.ts";

export const ETAPES = ["identite", "employeur", "situation", "enfants", "depart", "affichage", "verification"] as const;
export type EtapeOuverture = (typeof ETAPES)[number];
export interface Brouillon {
  readonly etape: EtapeOuverture | null;
  readonly prenom: string; readonly nom: string; readonly employeur: string;
  /** « Qui vous emploie ? » ; `employeur` est le nom, libre. */
  readonly employe: ReponseEmployeur;
  /** Modules cochés, activés à la fin. */
  readonly modules: readonly string[];
  readonly enfants: readonly SaisieEnfant[];
  /** Enfant en cours de saisie ; `rang` : sa place s'il est déjà dans la liste. */
  readonly enCours: { readonly enfant: SaisieEnfant; readonly rang: number | null } | null;
  /** « 2026-01 » ; null : pas choisi, le mois en cours sert. */
  readonly depart: string | null;
}
export const brouillonVide = (): Brouillon => ({ etape: null, prenom: "", nom: "", employeur: "", employe: SANS_REPONSE, modules: [], enfants: [], enCours: null, depart: null });

const CLE = "abassmat:premiere-ouverture";
let memoire: string | null = null; // si l'ordinateur refuse le stockage : au moins le temps de la séance
const coffre = (f: (s: Storage) => string | null): string | null => { try { return f(localStorage); } catch { return null; } };
export function garderBrouillon(b: Brouillon): void { const t = JSON.stringify(b); memoire = t; coffre((s) => { s.setItem(CLE, t); return null; }); }
export function oublierBrouillon(): void { memoire = null; coffre((s) => { s.removeItem(CLE); return null; }); }

// --- Relecture prudente : un brouillon abîmé empêcherait le logiciel de s'ouvrir.
class Illisible extends Error {}
type Objet = Readonly<Record<string, unknown>>;
const objet = (x: unknown): Objet => { if (typeof x !== "object" || x === null || Array.isArray(x)) throw new Illisible(); return x as Objet; };
const texte = (x: unknown): string => { if (typeof x !== "string") throw new Illisible(); return x; };
const liste = (x: unknown): readonly unknown[] => { if (!Array.isArray(x)) throw new Illisible(); return x; };
const ouNul = <T>(x: unknown, f: (x: unknown) => T): T | null => (x === null ? null : f(x));
const date = (x: unknown): DateIso => { const d = lireDate(texte(x)); if (!d) throw new Illisible(); return d; };
const minutes = (x: unknown): Minutes => { if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x > 1439) throw new Illisible(); return x as Minutes; };
const creneau = (x: unknown): Creneau => { const o = objet(x); return { arrivee: ouNul(o["arrivee"], minutes), depart: ouNul(o["depart"], minutes) }; };
/** Du lundi au dimanche ; un brouillon d'avant s'arrête au vendredi. */
const sept = <T>(x: unknown, f: (x: unknown) => T, vide: T): readonly T[] => { const l = liste(x); if (l.length !== 7 && l.length !== 5) throw new Illisible(); return Array.from({ length: 7 }, (_, i) => (i < l.length ? f(l[i]) : vide)); };
const semaine = (x: unknown): SaisieSemaine => { const o = objet(x); return { differents: o["differents"] === true, jours: sept(o["jours"], (y) => y === true, false), commun: creneau(o["commun"]), parJour: sept(o["parJour"], creneau, { arrivee: null, depart: null }) }; };
const enfant = (x: unknown): SaisieEnfant => { const o = objet(x); return { prenom: texte(o["prenom"]), premierJour: ouNul(o["premierJour"], date), dernierJour: ouNul(o["dernierJour"], date), semaine: semaine(o["semaine"]) }; };
const parmi = <T extends string>(x: unknown, l: readonly T[]): T => { const v = l.find((y) => y === x); if (v === undefined) throw new Illisible(); return v; };
/** Absent d'un brouillon commencé avec une version d'avant : pas de réponse. */
const employe = (x: unknown): ReponseEmployeur => { if (x === undefined) return SANS_REPONSE; const o = objet(x); return { choix: ouNul(o["choix"], texte), type: ouNul(o["type"], (y) => parmi(y, ["collectivite", "parents"])), indemnites: ouNul(o["indemnites"], (y) => parmi(y, ["a-part", "comprises", "inconnu"])) }; };
export function lireTexte(t: string): Brouillon | null {
  try {
    const o = objet(JSON.parse(t)), enfants = liste(o["enfants"]).map(enfant), c = ouNul(o["enCours"], objet), rang = c ? c["rang"] : null;
    return {
      etape: ouNul(o["etape"], (x) => { const e = ETAPES.find((y) => y === x); if (!e) throw new Illisible(); return e; }),
      prenom: texte(o["prenom"]), nom: texte(o["nom"]), employeur: texte(o["employeur"]), employe: employe(o["employe"]), modules: o["modules"] === undefined ? [] : liste(o["modules"]).map(texte), enfants,
      enCours: c ? { enfant: enfant(c["enfant"]), rang: typeof rang === "number" && enfants[rang] ? rang : null } : null,
      depart: ouNul(o["depart"], (x) => { const m = texte(x); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)) throw new Illisible(); return m; })
    };
  } catch (e) { if (e instanceof Illisible || e instanceof SyntaxError) return null; throw e; }
}
export function lireBrouillon(): Brouillon | null { const t = coffre((s) => s.getItem(CLE)) ?? memoire; return t === null ? null : lireTexte(t); }

/** Du mois donné au mois en cours, le plus récent d'abord. */
export function moisPossibles(aujourdhui: DateIso, nombre = 24): string[] {
  const n = Number(aujourdhui.slice(0, 4)) * 12 + Number(aujourdhui.slice(5, 7)) - 1;
  return Array.from({ length: nombre }, (_, i) => cleMois(Math.floor((n - i) / 12), ((n - i) % 12) + 1));
}
