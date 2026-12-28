/**
 * Tout ce que les règles répondent pour des dossiers au hasard sans horaires de week-end. `K` : les règles à interroger, celles d'aujourd'hui
 * ou celles d'avant les semaines de sept jours. Empreintes d'avant : tests/jeux/avant-sept-jours.json, faites sur la version 2af2ecb.
 * Les réunions, les heures supplémentaires et les photos ont quitté les règles depuis : elles sont mises de côté des deux côtés.
 */
import { createHash } from "node:crypto";
import type { Dossier, Mois } from "../src/core/modele.ts";
import { hasard } from "./ancien.ts";
import { absence, annee, c, D, dossierHasard, enfant, ID, semaine } from "./maquette.ts";

export async function regles(dossier: string) {
  const u = (f: string): string => new URL(`${f}.ts`, dossier).href;
  return {
    ...(await import(u("mois")) as typeof import("../src/core/mois.ts")), ...(await import(u("absences")) as typeof import("../src/core/absences.ts")), ...(await import(u("bilan")) as typeof import("../src/core/bilan.ts")),
    ...(await import(u("accueil")) as typeof import("../src/core/accueil.ts")), ...(await import(u("horaires")) as typeof import("../src/core/horaires.ts")), ...(await import(u("jour")) as typeof import("../src/core/jour.ts")),
    ...(await import(u("controles")) as typeof import("../src/core/controles.ts")), ...(await import(u("smic")) as typeof import("../src/core/smic.ts")), ...(await import(u("annee")) as typeof import("../src/core/annee.ts")), ...(await import(u("contexte")) as typeof import("../src/core/contexte.ts"))
  };
}
type Regles = Awaited<ReturnType<typeof regles>>;

export const GRAINES = Array.from({ length: 60 }, (_, i) => i + 1);
/** Champs qui n'existent plus dans les règles : ils appartiennent à un module. */
const PARTIS = new Set(["heuresSup", "heuresSupMinutes", "facesManquantes", "ou"]);
const TOUTES = [2025, 2026].flatMap((annee) => Array.from({ length: 12 }, (_, i) => (["recto", "verso"] as const).map((face) => ({ annee, mois: i + 1, face }))).flat());
export function empreinte(K: Regles, graine: number): string {
  const r = hasard(9000 + graine), an = 2025 + (graine % 2), P = (n: number) => String(n).padStart(2, "0"), entre = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), jourDe = () => `${an}-${P(entre(1, 12))}-${P(entre(1, 28))}`;
  // Graines impaires : des samedis avec présences, sans horaire habituel ; les absences y ont changé exprès, elles ne sont pas comparées.
  const samedis = graine % 2 === 1, brut = dossierHasard(r, an, { majore: true, repas: true, oublis: true, clos: graine % 5 }), weekend = (d: string): boolean => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
  const mois = brut.mois.map((m, i): Mois => (graine % 3 === 0 && i > 8 ? { ...m, jours: [], presencesValidees: false, cloture: false } : { ...m, presencesValidees: m.cloture, jours: m.jours.flatMap((j) => { const x = samedis || !weekend(j.date) ? K.jourOuRien({ ...j, reunions: [] }, brut.enfants) : null; return x ? [x] : []; }) }));
  const d: Dossier = { ...brut, mois, absences: samedis ? [] : [absence("a", ...(([x, y]) => [x ?? "", y ?? ""] as const)([jourDe(), jourDe()].sort()))], annees: [annee(an)] }, B = K.bareme([]), sortie: unknown[] = [];
  const noter = (f: () => unknown): void => { try { sortie.push(f() ?? null); } catch (e) { sortie.push(`refus ${String((e as { code?: string }).code ?? e)}`); } };
  for (const aujourdhui of [jourDe(), `${an}-12-29`, `${an + 1}-02-03`].map(D)) {
    const ctx = { ...d, aujourdhui, maintenant: "t" };
    noter(() => (K.donneesAccueil as (...x: unknown[]) => unknown)(d.mois, ctx, B, TOUTES)); // les photos : seulement avant noter(() => K.moisOublies(d.mois, ctx)); noter(() => { const b = K.bilanAnnee(d.mois, annee(an), ctx, B); return [b, K.declaration(b), K.declaration(b, 2), K.manqueAuBilan(b)]; });
    for (const m of d.mois) {
      noter(() => K.joursPreremplis(an, m.mois, d.enfants, d.absences)); noter(() => K.preremplir({ ...m, jours: [], cloture: false }, ctx)); noter(() => K.etatSemaines(m, ctx)); noter(() => K.accueilsRestants(m, ctx)); noter(() => K.aFinirEnAvance(m, ctx));
      noter(() => K.manquePourCloturer(m, ctx)); noter(() => K.validerPresences(m, ctx)); noter(() => K.cloturer(m, ctx)); noter(() => K.etapeMois(m, ctx)); for (const s of K.etatSemaines(m, ctx)) noter(() => K.relireSemaine(m, ctx, s.lundi));
      for (let n = 1; n <= 28; n++) { const date = D(`${an}-${P(m.mois)}-${P(n)}`), j = K.jourDu(m, date); noter(() => K.etatJour(m, date, ctx)); if (j) noter(() => K.alertes(j, 4)); }
      const date = D(`${an}-${P(m.mois)}-${P(entre(1, 28))}`); noter(() => K.journeeHabituelle(m, ctx, date));
    }
    const e = d.enfants[0]; if (e) {
      const change = K.changerHoraires(e, D(jourDe()), semaine("07:45", "16:45"), "t"), parti = K.changerDates(e, null, D(jourDe()), "t"), neuf = enfant("neuf", { premierJour: D(jourDe()) });
      for (const x of [change, parti]) noter(() => K.reporterEnfant(d.mois, { ...ctx, enfants: d.enfants.map((y) => (y.id === e.id ? x : y)) }, e));
      noter(() => K.reporterEnfant(d.mois, { ...ctx, enfants: [...d.enfants, neuf] }, { ...neuf, horaires: [] }));
      if (!samedis) for (let k = 0; k < 4; k++) {
        const du = D(jourDe()), au = K.absenceLe(d.absences, du)?.au ?? D(new Date(Date.parse(du) + entre(0, 25) * 864e5).toISOString().slice(0, 10));
        noter(() => K.poserAbsence(d.mois, ctx, absence("n", du, au))); noter(() => K.poserAbsenceEnfant(d.mois, ctx, { enfant: e.id, du, au, motif: "malade" })); noter(() => K.poserRelais(d.mois, ctx, { prenom: "Nino", du, au, creneau: c("09:00", "17:00") }));
      }
    }
    if (!samedis) { noter(() => K.absencesDeLAnnee(d.mois, ctx, an)); noter(() => K.totauxAbsences(d.mois, ctx, an)); noter(() => { let i = 0; return K.retirerAbsences(d.mois, ctx, K.absencesDeLAnnee(d.mois, ctx, an).filter((_, k) => k % 2 === 0).flatMap((a) => a.dates), () => ID(`x${++i}`)); }); }
  }
  return createHash("sha256").update(JSON.stringify(sortie, (k, v: unknown) => (PARTIS.has(k) ? undefined : v))).digest("hex").slice(0, 20);
}
