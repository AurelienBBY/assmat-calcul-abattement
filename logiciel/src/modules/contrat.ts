/**
 * Contrat d'un module. Un dossier par module, dans src/modules :
 *   module.ts   sa description et ses réglages, sans aucun écran (ce fichier est aussi lu par les essais et par la fabrique de captures) ;
 *   calcul.ts   ses calculs, s'il en a, sans écran ni date du jour cachée ;
 *   ecrans.ts   les écrans qu'il ajoute, et où ;
 *   essais/     ses essais.
 * Le logiciel trouve le dossier tout seul (registre.ts) : rien d'autre à modifier. Guide : docs/contribuer.md.
 *
 * Deux sortes de modules, à ne jamais mélanger :
 * - « situation » : change le montant à déclarer (week-end, repas fournis…). Le calcul reste dans src/core ; le module montre ou cache les écrans.
 *   Une situation utilisée ne se désactive pas : `utilise` dit pourquoi. Source officielle obligatoire.
 * - les autres : aucun effet sur la déclaration. Un essai commun allume et éteint chaque module et compare la déclaration.
 *
 * Un module lit tout le dossier mais n'écrit que ses réglages et ses données, par `etat.modules`. Seules les vues de saisie et les situations
 * modifient les présences, uniquement par les fonctions de src/core. Jamais de réseau, jamais d'import d'un autre module.
 */
import type { Dossier, Json } from "../core/modele.ts";

export type Famille = "situation" | "saisie" | "suivi" | "justificatif" | "document";
export const FAMILLES: Readonly<Record<Famille, { readonly nom: string; readonly resume: string }>> = {
  situation: { nom: "Situations particulières", resume: "À activer si elles vous concernent. Elles changent le montant à déclarer." },
  saisie: { nom: "Façons de saisir", resume: "Les mêmes présences, présentées autrement." },
  suivi: { nom: "Suivis", resume: "Répondre à une autre question avec les présences déjà saisies." },
  justificatif: { nom: "Justificatifs", resume: "Garder les papiers avec le mois." },
  document: { nom: "Documents", resume: "Imprimer ou exporter." }
};

export interface Source { readonly texte: string; readonly adresse: string | null; /** AAAA-MM-JJ */ readonly verifieLe: string | null }

/** Une capture est fabriquée à partir de l'exemple (`npm run captures`), jamais à la main : elle suit les écrans et ne montre aucune vraie donnée. */
export interface Capture {
  readonly nom: string;
  readonly legende: string;
  readonly page: "accueil" | "saisie" | "annees" | "parametres";
  readonly etape?: "presences" | "salaire" | "bilan";
  readonly vue?: string;
  /** Boutons à presser avant la capture, par leur nom affiché. */
  readonly gestes?: readonly string[];
  /** Élément à cadrer (sélecteur). Absent : toute la fenêtre. */
  readonly cadre?: string;
  /** Réglages du module pour cette image. Absent : ceux de l'exemple, sinon ceux de départ. */
  readonly reglages?: Json;
  /** Mois à ouvrir dans l'année de l'exemple, de 1 à 12. Absent : le mois à finir. */
  readonly mois?: number;
}

/** Question de l'aide. Affichée seulement quand le module est actif. */
export interface Question { readonly question: string; readonly reponse: readonly string[]; /** Autres mots pour la retrouver : « vacances maladie ». */ readonly mots?: string }

/** Ce que dit la page du module, dans la bibliothèque. Tout est obligatoire : sans explication, un module est refusé par les essais. */
export interface Presentation {
  /** Fond de sa carte et de son pictogramme : « #ffc93c ». Clair, le texte noir s'y lit. */
  readonly couleur: string;
  /** Pictogramme : tracés SVG à plat, dans un carré de 78 sur 78. Ni script, ni image, ni texte. */
  readonly picto: string;
  /** « À quoi ça sert », en une phrase. */
  readonly resume: string;
  readonly pour: string;
  readonly inutile: string;
  /** Trois ou quatre étapes courtes. */
  readonly etapes: readonly string[];
  /** Exemple chiffré ou concret. null seulement pour une façon de saisir. */
  readonly exemple: string | null;
  /** Seulement quand « Aucun effet sur la déclaration » tromperait, par exemple parce qu'il fait entrer des mois. */
  readonly effet?: { readonly court: string; readonly detail: string };
  /** Où il apparaît une fois activé. */
  readonly ou: readonly string[];
  readonly captures: readonly Capture[];
  readonly sources: readonly Source[];
}

export interface Module<R extends Json = Json> {
  /** Nom du dossier. Ne change plus une fois livré : il est écrit dans les données. */
  readonly id: string;
  readonly nom: string;
  readonly famille: Famille;
  readonly presentation: Presentation;
  /** Textes que lui seul affiche, tels qu'ils sont écrits à l'écran. Un essai vérifie qu'aucun ne reste quand il est éteint. */
  readonly mots: readonly string[];
  readonly aide?: readonly Question[];
  /** `lire` accepte n'importe quoi (ancienne version, fichier modifié) et rend toujours des réglages valables. */
  readonly reglages: { readonly depart: R; readonly lire: (x: Json) => R };
  /** Situation : phrase qui dit où elle sert déjà (« 3 samedis saisis en 2026 »), ou null. Tant qu'elle sert, elle reste active. */
  readonly utilise?: (d: Dossier) => string | null;
}

/** Vérifie le type des réglages : `export default decrire({ … })`. */
export const decrire = <R extends Json>(m: Module<R>): Module<R> => m;
/** Module sans réglage. */
export const SANS_REGLAGE = { depart: null, lire: (): null => null } as const;

/** Actif si la personne l'a voulu, ou si ses données en ont besoin. */
export const estActif = (m: Module, d: Dossier): boolean => (d.modules.find((x) => x.id === m.id)?.actif ?? false) || (m.utilise?.(d) ?? null) !== null;
export const reglagesDe = <R extends Json>(m: Module<R>, d: Dossier): R => { const x = d.modules.find((y) => y.id === m.id); return x ? m.reglages.lire(x.reglages) : m.reglages.depart; };
