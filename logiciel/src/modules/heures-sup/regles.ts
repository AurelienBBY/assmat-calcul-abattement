/** Règles prêtes, et « Ma règle ». Pour en ajouter une : un élément de plus dans `REGLES`, avec sa source. Aucun autre fichier à changer. */
import type { Json, JsonObjet } from "../../core/modele.ts";
import type { Source } from "../contrat.ts";
import type { Regle } from "./calcul.ts";

export interface ReglePrete {
  /** Écrit dans les réglages : ne change plus une fois livré. */
  readonly id: string;
  readonly nom: string;
  readonly regle: Regle;
  /** Ce qui n'est pas sûr, dit à l'écran. null : tout est vérifié. */
  readonly aVerifier: string | null;
  readonly source: Source;
}
export const REGLES: readonly ReglePrete[] = [
  {
    id: "ccas-grenoble", nom: "CCAS de Grenoble",
    regle: { seuilJour: 600, seuilSemaine: null, arrondi: { minutes: 30, sens: "commence" }, reunions: true, duree: "amplitude", par: "ensemble" },
    aVerifier: "Règle relevée auprès d'une assistante maternelle du CCAS, à comparer avec le règlement.",
    source: { texte: "Pratique d'une assistante maternelle du CCAS de Grenoble", adresse: null, verifieLe: null }
  },
  {
    id: "semaine-45", nom: "Au-delà de 45 h par semaine",
    regle: { seuilJour: null, seuilSemaine: 2700, arrondi: { minutes: 1, sens: "plein" }, reunions: false, duree: "amplitude", par: "enfant" },
    aVerifier: "Le seuil de 45 h est vérifié. Aucun texte officiel trouvé ne dit comment compter une semaine à cheval sur deux mois : elle est comptée ici en entier dans le mois où elle finit, ou dans celui où elle commence si rien n'est saisi le mois suivant. Le compte est fait enfant par enfant, un contrat par enfant : à comparer avec chaque contrat.",
    source: { texte: "Service-public : temps de travail d'une assistante maternelle employée par un particulier", adresse: "https://www.service-public.gouv.fr/particuliers/vosdroits/F838", verifieLe: "2026-12-28" }
  }
];

export const MA_REGLE = "ma-regle";
/** `regle` : identifiant d'une règle prête, `MA_REGLE`, ou null tant que rien n'est choisi. `mienne` est gardée quand une autre est choisie. */
export interface Reglages extends JsonObjet { readonly regle: string | null; readonly mienne: MaRegle | null }
/** `Regle`, en JSON. */
type MaRegle = { readonly [K in keyof Regle]: Regle[K] } & JsonObjet;
export const DEPART: Reglages = { regle: null, mienne: null };
/** Point de départ de « Ma règle » quand aucune autre n'était choisie. */
export const NEUVE: Regle = { seuilJour: null, seuilSemaine: 2700, arrondi: { minutes: 1, sens: "plein" }, reunions: false, duree: "amplitude", par: "ensemble" };
export const ARRONDIS = [1, 5, 10, 15, 30, 60] as const;
export const SEUILS = { jour: 1440, semaine: 10_080 } as const;

const objet = (x: Json | undefined): JsonObjet => (typeof x === "object" && x !== null && !Array.isArray(x) ? (x as JsonObjet) : {});
const seuil = (x: Json | undefined, max: number): number | null => (typeof x === "number" && Number.isInteger(x) && x > 0 && x <= max ? x : null);
const parmi = <T extends string | number>(x: Json | undefined, l: readonly T[], sinon: T): T => l.find((y) => y === x) ?? sinon;
function lireRegle(x: Json | undefined): MaRegle | null {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return null;
  const o = objet(x), a = objet(o["arrondi"]), par = parmi(o["par"], ["ensemble", "enfant"] as const, NEUVE.par);
  return { seuilJour: seuil(o["seuilJour"], SEUILS.jour), seuilSemaine: seuil(o["seuilSemaine"], SEUILS.semaine), par, duree: parmi(o["duree"], ["amplitude", "presence"] as const, NEUVE.duree),
    arrondi: { minutes: parmi(a["minutes"], ARRONDIS, 1), sens: parmi(a["sens"], ["commence", "plein"] as const, "plein") }, reunions: o["reunions"] === true && par === "ensemble" };
}
/** Une règle inconnue (version plus récente) revient à « aucune » : jamais un calcul qui n'est pas celui choisi. */
export function lireReglages(x: Json): Reglages {
  const o = objet(x), mienne = lireRegle(o["mienne"]), id = o["regle"];
  return { mienne, regle: typeof id === "string" && (REGLES.some((r) => r.id === id) || (id === MA_REGLE && mienne)) ? id : null };
}
export const enReglage = (r: Regle): MaRegle => ({ ...r });

/** La règle à appliquer. null : pas encore choisie, ou « Ma règle » sans aucun seuil. */
export function regleDe(r: Reglages): Regle | null {
  const x = r.regle === MA_REGLE ? r.mienne : REGLES.find((y) => y.id === r.regle)?.regle ?? null;
  return x && (x.seuilJour !== null || x.seuilSemaine !== null) ? x : null;
}
export const nomDe = (r: Reglages): string => (r.regle === MA_REGLE ? "Ma règle" : REGLES.find((x) => x.id === r.regle)?.nom ?? "Aucune règle choisie");

const TRANCHES: Readonly<Record<number, { readonly commence: string; readonly plein: string }>> = {
  1: { commence: "chaque minute compte", plein: "chaque minute compte" },
  5: { commence: "toute tranche de 5 minutes commencée compte", plein: "seules les tranches entières de 5 minutes comptent" },
  10: { commence: "toute tranche de 10 minutes commencée compte", plein: "seules les tranches entières de 10 minutes comptent" },
  15: { commence: "tout quart d'heure commencé compte", plein: "seuls les quarts d'heure entiers comptent" },
  30: { commence: "toute demi-heure commencée compte", plein: "seules les demi-heures entières comptent" },
  60: { commence: "toute heure commencée compte", plein: "seules les heures entières comptent" }
};
/** La règle en quelques phrases. `duree` : celle des écrans, passée par l'appelant. */
export function enPhrases(r: Regle, duree: (minutes: number) => string): string {
  const seuils = [r.seuilJour === null ? "" : `de ${duree(r.seuilJour)} dans la journée`, r.seuilSemaine === null ? "" : `de ${duree(r.seuilSemaine)} dans la semaine`].filter(Boolean).join(" ou ");
  return [`Au-delà ${seuils}, ${TRANCHES[r.arrondi.minutes]?.[r.arrondi.sens] ?? `arrondi à ${r.arrondi.minutes} minutes`}.`, r.par === "enfant" ? "Chaque enfant a son propre compte." : "",
    r.duree === "presence" ? "Les moments sans enfant ne comptent pas." : "Le temps va de la première arrivée au dernier départ.",
    r.reunions ? `Les réunions s'ajoutent${r.seuilJour === null ? "" : " ; un jour sans enfant, elles comptent en entier"}.` : ""].filter(Boolean).join(" ");
}
/** « 45 », « 45h », « 7h30 ». null : pas compris ou hors limites. */
export function lireSeuil(texte: string, max: number): number | null {
  const m = /^(\d{1,3})(?:h(\d{2})?)?$/.exec(texte.toLowerCase().replace(/\s+/g, "")), min = Number(m?.[2] ?? 0), n = m && min < 60 ? Number(m[1]) * 60 + min : 0;
  return n > 0 && n <= max ? n : null;
}
