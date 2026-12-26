import { anneeDe } from "./calendrier.ts";
import { estDeclaree, reglagesAnnee, vivants, type Contexte } from "./contexte.ts";
import { bilanAnnee } from "./bilan.ts";
import { cleMois, type Mois } from "./modele.ts";
import { commence, etatSemaines, nombreDeJours, pointsACompleter } from "./mois.ts";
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
  readonly presencesValidees: boolean;
  readonly joursACompleter: number;
  readonly semainesRelues: number;
  readonly semaines: number;
  readonly netImposableSaisi: boolean;
  readonly indemnitesSaisies: boolean;
  readonly facesManquantes: readonly Face[];
}
export type PointATraiter =
  | { readonly type: "mois-a-finir"; readonly annee: number; readonly mois: number }
  | { readonly type: "fiche-manquante"; readonly annee: number; readonly mois: number; readonly faces: readonly Face[] };
export interface Accueil {
  /** Mois passés commencés et pas clôturés, du plus ancien au plus récent. Le premier est la tâche principale. */
  readonly moisAFinir: readonly MoisAFinir[];
  /** Plus ancienne année passée aux 12 mois clôturés et pas encore déclarée. Proposée une fois `moisAFinir` vide. */
  readonly anneeADeclarer: number | null;
  /** Les autres mois à finir, puis les fiches de présence absentes des mois clôturés. */
  readonly points: readonly PointATraiter[];
  readonly resume: { readonly annee: number; readonly clotures: readonly number[]; readonly abattement: Centimes; readonly provisoire: boolean; readonly smicAVerifier: boolean; readonly smicManquant: boolean; readonly heuresSupMinutes: number };
}

export function anneeADeclarer(mois: readonly Mois[], ctx: Contexte): number | null {
  const n = new Map<number, number>();
  for (const m of vivants(mois)) if (m.cloture && m.annee < anneeDe(ctx.aujourdhui) && !estDeclaree(ctx.annees, m.annee)) n.set(m.annee, (n.get(m.annee) ?? 0) + 1);
  return [...n].filter(([, clos]) => clos === 12).map(([a]) => a).sort((a, b) => a - b)[0] ?? null;
}

export function donneesAccueil(mois: readonly Mois[], ctx: Contexte, bareme: Bareme, photos: readonly PhotoPresente[]): Accueil {
  const tries = vivants(mois).filter((m) => !estDeclaree(ctx.annees, m.annee)).sort((a, b) => a.annee - b.annee || a.mois - b.mois);
  const moisAFinir = tries.filter((m) => !m.cloture && commence(m) && cleMois(m.annee, m.mois) < ctx.aujourdhui.slice(0, 7)).map((m): MoisAFinir => {
    const semaines = etatSemaines(m, ctx), jours = nombreDeJours(pointsACompleter(m, ctx.enfants, ctx.aujourdhui));
    return { annee: m.annee, mois: m.mois, presencesValidees: m.presencesValidees && !jours, joursACompleter: jours, semainesRelues: semaines.filter((s) => s.relue).length, semaines: semaines.length, netImposableSaisi: m.netImposable !== null, indemnitesSaisies: m.indemnites !== null, facesManquantes: facesManquantes(photos, m.annee, m.mois) };
  });
  const aDeclarer = anneeADeclarer(mois, ctx), annee = moisAFinir[moisAFinir.length - 1]?.annee ?? aDeclarer ?? anneeDe(ctx.aujourdhui), b = bilanAnnee(mois, reglagesAnnee(ctx.annees, annee, ctx.maintenant), ctx, bareme);
  return {
    moisAFinir, anneeADeclarer: aDeclarer,
    points: [...moisAFinir.slice(1).map((m): PointATraiter => ({ type: "mois-a-finir", annee: m.annee, mois: m.mois })),
      ...tries.filter((m) => m.cloture).flatMap((m): PointATraiter[] => { const faces = facesManquantes(photos, m.annee, m.mois); return faces.length ? [{ type: "fiche-manquante", annee: m.annee, mois: m.mois, faces }] : []; })],
    resume: { annee, clotures: b.clotures, abattement: b.abattement, provisoire: b.clotures.length < 12, smicAVerifier: b.smicAVerifier, smicManquant: b.smicManquant, heuresSupMinutes: b.heuresSupMinutes }
  };
}
