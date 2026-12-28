import { anneeDe } from "./calendrier.ts";
import { estDeclaree, indemnitesManquent, moisVide, reglagesAnnee, vivants, type Contexte } from "./contexte.ts";
import { bilanAnnee, estPrete } from "./bilan.ts";
import { cleMois, type Mois } from "./modele.ts";
import { commence, etatSemaines, joursPreremplis, nombreDeJours, pointsACompleter, aFinirEnAvance } from "./mois.ts";
import type { Bareme } from "./smic.ts";
import type { Centimes } from "./types.ts";

type Face = "recto" | "verso";
/** `InfoPhoto` du stockage convient. */
export interface PhotoPresente { readonly annee: number; readonly mois: number; readonly face: Face }
export const facesManquantes = (photos: readonly PhotoPresente[], annee: number, mois: number): Face[] =>
  (["recto", "verso"] as const).filter((f) => !photos.some((p) => p.annee === annee && p.mois === mois && p.face === f));

export interface MoisAFinir {
  readonly annee: number;
  readonly mois: number;
  /** Mois oublié : rien n'y est saisi. */
  readonly vide: boolean;
  readonly presencesValidees: boolean;
  readonly joursACompleter: number;
  readonly semainesRelues: number;
  readonly semaines: number;
  readonly netImposableSaisi: boolean;
  /** Vrai aussi quand l'employeur les a déjà comprises dans le net imposable : rien à demander. */
  readonly indemnitesSaisies: boolean;
  readonly facesManquantes: readonly Face[];
}
export type PointATraiter =
  | { readonly type: "mois-a-finir"; readonly annee: number; readonly mois: number }
  | { readonly type: "fiche-manquante"; readonly annee: number; readonly mois: number; readonly faces: readonly Face[] };
export interface Accueil {
  /** Mois passés commencés et pas clôturés, mois en cours qui peut déjà avancer (`aFinirEnAvance`), et mois oubliés (`moisOublies`), du plus ancien au plus récent. Le premier est la tâche principale. */
  readonly moisAFinir: readonly MoisAFinir[];
  /** Plus ancienne année passée prête à déclarer (`estPrete`). Proposée une fois `moisAFinir` vide. */
  readonly anneeADeclarer: number | null;
  /** Plus ancienne année passée aux 12 mois clôturés, mais où il manque autre chose (SMIC, horaire, montant). */
  readonly anneeAVerifier: number | null;
  /** Les autres mois à finir, puis les fiches de présence absentes des mois clôturés. */
  readonly points: readonly PointATraiter[];
  readonly resume: { readonly annee: number; readonly clotures: readonly number[]; readonly abattement: Centimes; /** L'abattement peut encore changer. */ readonly provisoire: boolean; readonly smicAVerifier: boolean; readonly smicManquant: boolean; readonly repasAVerifier: boolean; readonly heuresSupMinutes: number };
}

/** Années passées aux 12 mois clôturés et pas encore déclarées, de la plus ancienne à la plus récente. */
function anneesCloses(mois: readonly Mois[], ctx: Contexte): number[] {
  const n = new Map<number, number>();
  for (const m of vivants(mois)) if (m.cloture && m.annee < anneeDe(ctx.aujourdhui) && !estDeclaree(ctx.annees, m.annee)) n.set(m.annee, (n.get(m.annee) ?? 0) + 1);
  return [...n].filter(([, clos]) => clos === 12).map(([a]) => a).sort((a, b) => a - b);
}

/**
 * Mois passés sans aucune saisie, à terminer quand même : un enfant y était attendu, ou des mois sont saisis avant et après.
 * Pour ne pas réclamer les années d'avant le logiciel, seules comptent les années où quelque chose est saisi, l'année en cours et la
 * précédente, à partir de la première année saisie. Avant le premier mois saisi, il faut un enfant dont le premier jour est indiqué.
 */
export function moisOublies(mois: readonly Mois[], ctx: Contexte): Mois[] {
  const tous = vivants(mois), saisis = tous.filter((m) => commence(m) || m.cloture).map((m) => cleMois(m.annee, m.mois)).sort(), cette = anneeDe(ctx.aujourdhui), ici = ctx.aujourdhui.slice(0, 7);
  const premier = saisis[0], dernier = saisis[saisis.length - 1], annees = new Set(saisis.map((c) => Number(c.slice(0, 4)))), depart = premier ? Math.min(Number(premier.slice(0, 4)), cette) : cette;
  if (cette - 1 >= depart) annees.add(cette - 1);
  annees.add(cette);
  const dates = vivants(ctx.enfants), datesConnues = dates.filter((e) => e.premierJour !== null), out: Mois[] = [];
  for (const annee of [...annees].sort((a, b) => a - b)) if (!estDeclaree(ctx.annees, annee)) for (let n = 1; n <= 12; n++) {
    const cle = cleMois(annee, n); if (cle >= ici || saisis.includes(cle)) continue;
    const suite = premier !== undefined && premier < cle, entre = suite && dernier !== undefined && cle < dernier;
    if (entre || joursPreremplis(annee, n, suite ? dates : datesConnues, []).length) out.push(tous.find((m) => m.annee === annee && m.mois === n) ?? moisVide(annee, n, ""));
  }
  return out;
}

export function donneesAccueil(mois: readonly Mois[], ctx: Contexte, bareme: Bareme, photos: readonly PhotoPresente[]): Accueil {
  const tries = vivants(mois).filter((m) => !estDeclaree(ctx.annees, m.annee)).sort((a, b) => a.annee - b.annee || a.mois - b.mois);
  const ouverts = tries.filter((m) => !m.cloture && commence(m) && (cleMois(m.annee, m.mois) < ctx.aujourdhui.slice(0, 7) || aFinirEnAvance(m, ctx)));
  const moisAFinir = [...ouverts, ...moisOublies(mois, ctx)].sort((a, b) => a.annee - b.annee || a.mois - b.mois).map((m): MoisAFinir => {
    const semaines = etatSemaines(m, ctx), jours = nombreDeJours(pointsACompleter(m, ctx.enfants, ctx.aujourdhui));
    return { annee: m.annee, mois: m.mois, vide: !commence(m), presencesValidees: m.presencesValidees && !jours, joursACompleter: jours, semainesRelues: semaines.filter((s) => s.relue).length, semaines: semaines.length, netImposableSaisi: m.netImposable !== null, indemnitesSaisies: !indemnitesManquent(m, ctx), facesManquantes: facesManquantes(photos, m.annee, m.mois) };
  });
  const bilan = (annee: number) => bilanAnnee(mois, reglagesAnnee(ctx.annees, annee, ctx.maintenant), ctx, bareme), closes = anneesCloses(mois, ctx), prete = (a: number) => estPrete(bilan(a));
  const aDeclarer = closes.find(prete) ?? null, aVerifier = closes.find((a) => !prete(a)) ?? null, annee = moisAFinir[moisAFinir.length - 1]?.annee ?? aDeclarer ?? aVerifier ?? anneeDe(ctx.aujourdhui), b = bilan(annee);
  return {
    moisAFinir, anneeADeclarer: aDeclarer, anneeAVerifier: aVerifier,
    points: [...moisAFinir.slice(1).map((m): PointATraiter => ({ type: "mois-a-finir", annee: m.annee, mois: m.mois })),
      ...tries.filter((m) => m.cloture).flatMap((m): PointATraiter[] => { const faces = facesManquantes(photos, m.annee, m.mois); return faces.length ? [{ type: "fiche-manquante", annee: m.annee, mois: m.mois, faces }] : []; })],
    resume: { annee, clotures: b.clotures, abattement: b.abattement, provisoire: !estPrete(b), smicAVerifier: b.smicAVerifier, smicManquant: b.smicManquant, repasAVerifier: b.repas.aVerifier, heuresSupMinutes: b.heuresSupMinutes }
  };
}
