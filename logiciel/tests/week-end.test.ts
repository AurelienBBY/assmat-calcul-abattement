/** Semaines de sept jours : ce qui change quand un enfant vient le week-end, et la preuve que rien ne change sinon. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { absencesDeLAnnee, feriesTravailles, poserAbsence, poserAbsenceEnfant, poserRelais, retirerAbsences } from "../src/core/absences.ts";
import { bilanMois } from "../src/core/bilan.ts";
import { datesDuMois, estWeekend } from "../src/core/calendrier.ts";
import { jourDu, type Contexte } from "../src/core/contexte.ts";
import { changerHoraires, reporterEnfant } from "../src/core/horaires.ts";
import { accueilsRestants, aFinirEnAvance, cloturer, etatJour, etatSemaines, joursPreremplis, manquePourCloturer, pointsACompleter, preremplir, relireSemaine, validerPresences } from "../src/core/mois.ts";
import type { Dossier, Enfant, Mois, Semaine } from "../src/core/modele.ts";
import { bareme } from "../src/core/smic.ts";
import { absence, annee, c, contexte, D, enfant, geler, ID, jour, mois, present, semaine } from "./maquette.ts";
import { hasard } from "./ancien.ts";
import { empreinte, GRAINES, regles } from "./sept-jours.ts";

test("sans horaire de week-end, soixante dossiers au hasard donnent exactement ce qu'ils donnaient avant", async () => {
  const K = await regles(new URL("../src/core/", import.meta.url).href), avant = JSON.parse(readFileSync(new URL("jeux/avant-sept-jours.json", import.meta.url), "utf8")) as string[];
  assert.equal(new Set(avant).size, GRAINES.length); assert.deepEqual(GRAINES.map((g) => empreinte(K, g)), avant);
});

const H = c("08:00", "17:00"), avecSamedi: Semaine = [null, null, null, H, H, H, null];
const samedi = enfant("sam", { horaires: [{ du: null, semaine: avecSamedi }] }), lundi = enfant("lun");
const faire = (enfants: Enfant[], jourJ: string, x: Partial<Dossier> = {}): Contexte & Dossier => geler(contexte({ enfants, ...x }, jourJ));
const weekends = (l: readonly { readonly date: string }[]): string[] => l.map((j) => j.date).filter((d) => estWeekend(D(d)));
// Mars 2026 : samedis 7, 14, 21, 28 ; le dimanche 1er.

test("préremplir : le samedi habituel est rempli, le dimanche non ; congés prévus : les samedis travaillés seulement", () => {
  const ctx = faire([samedi], "2026-04-02"), m = preremplir(mois(2026, 3), ctx);
  assert.deepEqual(weekends(m.jours), ["2026-03-07", "2026-03-14", "2026-03-21", "2026-03-28"]);
  assert.equal(bilanMois(m, annee(2026), ctx.enfants, bareme([])).abattement, m.jours.length * 3606);
  const conges = [absence("x", "2026-03-09", "2026-03-22")];
  assert.deepEqual(weekends(joursPreremplis(2026, 3, [samedi], conges).filter((j) => j.sansAccueil === "conges")), ["2026-03-14", "2026-03-21"]);
  assert.deepEqual(weekends(joursPreremplis(2026, 3, [lundi], conges)), [], "personne n'est accueilli le samedi : aucun samedi créé");
  // Le 15 août 2026 est un samedi férié, le 1er novembre 2026 un dimanche férié.
  assert.ok(!weekends(joursPreremplis(2026, 8, [samedi], [])).includes("2026-08-15"));
  assert.deepEqual(weekends(joursPreremplis(2026, 11, [enfant("dim", { horaires: [{ du: null, semaine: [null, null, null, null, null, null, H] }] })], [])), ["2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
});

test("samedi oublié : signalé, visible dans sa semaine, et il empêche de valider", () => {
  const ctx = faire([samedi], "2026-04-02"), plein = preremplir(mois(2026, 3), ctx), trou: Mois = { ...plein, jours: plein.jours.filter((j) => j.date !== "2026-03-14") };
  assert.deepEqual(pointsACompleter(trou, ctx.enfants, null), [{ type: "jour-vide", date: "2026-03-14" }]); assert.deepEqual(etatJour(trou, D("2026-03-14"), ctx), { etat: "rien-note", attendu: true, aVenir: false }); assert.equal(etatJour(plein, D("2026-03-14"), ctx).etat, "habituel");
  const s = etatSemaines(trou, ctx).find((x) => x.lundi === "2026-03-09"); assert.ok(s); assert.ok(s.dates.includes(D("2026-03-14"))); assert.equal(s.points.length, 1); assert.ok(!s.dates.includes(D("2026-03-15")));
  assert.equal(relireSemaine(trou, ctx, D("2026-03-09")).etat, "a-completer"); assert.equal(validerPresences(trou, ctx).etat, "refuse"); assert.equal(validerPresences(plein, ctx).etat, "validees");
  let m = plein; for (const x of etatSemaines(plein, ctx)) { const r = relireSemaine(m, ctx, x.lundi); assert.ok(r.etat === "relue"); m = r.mois; } assert.equal(m.presencesValidees, true);
});

test("dernier accueil un samedi : le mois n'est pas fini avant lui", () => {
  const au = (j: string) => faire([samedi], j), m = preremplir(mois(2026, 2), au("2026-02-01")); // le 28 février 2026 est un samedi
  assert.deepEqual(accueilsRestants(m, au("2026-02-27")), ["2026-02-28"]); assert.equal(aFinirEnAvance(m, au("2026-02-28")), false);
  const conge = poserAbsence([m], au("2026-02-27"), absence("x", "2026-02-28", "2026-02-28")); assert.ok(conge.etat === "posee"); assert.deepEqual(conge.dates, ["2026-02-28"]); assert.equal(aFinirEnAvance(conge.mois[0] as Mois, au("2026-02-28")), true);
});

test("congés du lundi au dimanche : les week-ends travaillés, comptés et rendus ; rien chez qui n'accueille personne", () => {
  for (const [e, attendus] of [[samedi, ["2026-03-14", "2026-03-21"]], [lundi, []]] as const) {
    const ctx = faire([e], "2026-03-01"), m = preremplir(mois(2026, 3), ctx), r = poserAbsence([m], ctx, absence("x", "2026-03-09", "2026-03-22")); assert.ok(r.etat === "posee");
    const apres = r.mois[0] as Mois, ctx2 = { ...ctx, absences: [r.absence] }; assert.deepEqual(weekends(apres.jours.filter((j) => j.sansAccueil !== null)), attendus); assert.equal(r.dates.length, 10 + attendus.length);
    const relues = absencesDeLAnnee([apres], ctx2, 2026); assert.equal(relues.length, 1); assert.equal(relues[0]?.dates.length, 10 + attendus.length);
    const rendu = retirerAbsences([apres], ctx2, relues[0]?.dates ?? [], () => ID("n")); assert.deepEqual(rendu.mois[0]?.jours, m.jours); assert.ok(rendu.absences.every((a) => a.supprimeLe !== null));
  }
});

test("samedi exceptionnel : les congés l'effacent après l'avoir dit, et se retirent sans rien laisser ; une réunion seule n'est pas touchée", () => {
  const ctx = faire([lundi], "2026-03-01"), base = preremplir(mois(2026, 3), ctx), m: Mois = { ...base, jours: [...base.jours, jour("2026-03-14", [present("lun", H)]), jour("2026-03-21", [], { reunions: [c("09:00", "11:00")] })].sort((a, b) => (a.date < b.date ? -1 : 1)) };
  const r = poserAbsence([m], ctx, absence("x", "2026-03-09", "2026-03-22")); assert.ok(r.etat === "posee"); assert.deepEqual(r.saisiesEffacees, ["2026-03-14"]);
  const apres = r.mois[0] as Mois; assert.equal(jourDu(apres, D("2026-03-14"))?.sansAccueil, "conges"); assert.equal(jourDu(apres, D("2026-03-21"))?.reunions.length, 1);
  const ctx2 = { ...ctx, absences: [r.absence] }, rendu = retirerAbsences([apres], ctx2, absencesDeLAnnee([apres], ctx2, 2026).flatMap((a) => a.dates), () => ID("n")); assert.equal(jourDu(rendu.mois[0] as Mois, D("2026-03-14")), null);
  const malade = poserAbsenceEnfant([m], ctx, { enfant: lundi.id, du: D("2026-03-14"), au: D("2026-03-15"), motif: "malade" }); assert.ok(malade.etat === "posee"); assert.equal(malade.jours, 1);
});

test("accueil ponctuel sur une période : le week-end seulement s'il est travaillé", () => {
  const x = { prenom: "Nino", du: D("2026-03-12"), au: D("2026-03-16"), creneau: H };
  for (const [e, n] of [[samedi, 4], [lundi, 3]] as const) { const r = poserRelais([], faire([e], "2026-03-01"), x); assert.ok(r.etat === "pose"); assert.equal(r.jours, n); }
});

test("un samedi ajouté aux horaires : les mois ouverts suivent, un mois clôturé ne bouge pas", () => {
  const ctx = faire([lundi], "2026-05-10"), m = preremplir(mois(2026, 4), ctx), v = validerPresences(m, ctx); assert.ok(v.etat === "validees");
  const clos = cloturer({ ...v.mois, netImposable: 1 as never, indemnites: 0 as never }, ctx); assert.ok(clos.etat === "cloture");
  const s = [...semaine("08:00", "17:00")] as (typeof H | null)[]; s[5] = H; const neuf = changerHoraires(lundi, D("2026-04-10"), s as unknown as Semaine, "t"), ctx2 = { ...ctx, enfants: [neuf] };
  assert.deepEqual(weekends(reporterEnfant([m], ctx2, lundi)[0]?.jours ?? []), ["2026-04-11", "2026-04-18", "2026-04-25"]); assert.deepEqual(reporterEnfant([clos.mois], ctx2, lundi), []);
  const retour = reporterEnfant(reporterEnfant([m], ctx2, lundi), ctx, neuf); assert.deepEqual(retour[0]?.jours, m.jours, "retiré : tout revient");
});

test("sept jours sur sept : tous les jours du mois hors fériés", () => {
  const tous = enfant("t", { horaires: [{ du: null, semaine: [H, H, H, H, H, H, H] }] }), ctx = faire([tous], "2026-06-01"), m = preremplir(mois(2026, 5), ctx);
  assert.equal(m.jours.length, datesDuMois(2026, 5).length - 4, "1er, 8, 14 et 25 mai"); assert.ok(etatSemaines(m, ctx).every((s) => s.dates.length <= 7)); assert.deepEqual(manquePourCloturer(m, ctx).map((x) => x.type), ["presences-a-valider", "net-imposable", "indemnites"]);
});

test("férié travaillé pendant des congés : la présence reste, et elle est signalée", () => {
  // Le 14 juillet 2026 est un mardi, le 15 août 2026 un samedi, le 1er novembre 2026 un dimanche.
  const ctx = faire([samedi, lundi], "2026-12-01"), l = ([[7, 14], [8, 15], [11, 1]] as const).map(([n, j]) => { const m = preremplir(mois(2026, n), ctx), date = D(`2026-${String(n).padStart(2, "0")}-${String(j).padStart(2, "0")}`); return { ...m, jours: [...m.jours.filter((x) => x.date !== date), jour(date, [present("lun", H)])].sort((a, b) => (a.date < b.date ? -1 : 1)) }; });
  assert.deepEqual(feriesTravailles(l, D("2026-07-01"), D("2026-11-30")), ["2026-07-14", "2026-08-15", "2026-11-01"]); assert.deepEqual(feriesTravailles(l, D("2026-07-15"), D("2026-08-14")), []);
  assert.deepEqual(feriesTravailles(l, D("2026-07-01"), D("2026-07-31"), samedi.id), [], "cet enfant-là n'y était pas"); assert.deepEqual(feriesTravailles(l, D("2026-07-01"), D("2026-07-31"), lundi.id), ["2026-07-14"]);
  const r = poserAbsence(l, ctx, absence("x", "2026-07-13", "2026-07-17")); assert.ok(r.etat === "posee"); assert.ok(!r.dates.includes(D("2026-07-14"))); assert.equal(jourDu(r.mois[0] as Mois, D("2026-07-14"))?.presences.length, 1);
});

/** Repris du contrôle des données : mille mois au hasard, tous les jours de la semaine possibles. */
test("sept jours au hasard : relire valide, un congé se retire sans trace, et l'ordre des gestes ne change rien", () => {
  const abat = (m: Mois, e: Enfant[]): number => bilanMois(m, annee(m.annee), e, bareme([])).abattement; let conges = 0;
  for (let g = 1; g <= 1000; g++) {
    const r = hasard(g), entre = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), an = entre(2024, 2028), n = entre(1, 12), P = (x: number) => String(x).padStart(2, "0");
    const enfants = Array.from({ length: entre(1, 3) }, (_, i) => enfant(`c${i}`, { horaires: [{ du: null, semaine: Array.from({ length: 7 }, (_x, j) => (r() < (j > 4 ? .5 : .25) ? null : { arrivee: entre(420, 560), depart: entre(700, 1100) })) as unknown as Semaine }] })), ctx = contexte({ enfants }, `${an + 1}-12-31`), m = preremplir(mois(an, n), ctx); if (!m.jours.length) continue;
    let relu = m; for (const s of etatSemaines(m, ctx)) { const x = relireSemaine(relu, ctx, s.lundi); assert.ok(x.etat === "relue", `graine ${g}`); relu = x.mois; } assert.equal(relu.presencesValidees, true);
    const [du, au] = [`${an}-${P(n)}-${P(entre(1, 28))}`, `${an}-${P(n)}-${P(entre(1, 28))}`].sort() as [string, string], p = poserAbsence([m], ctx, absence("a", du, au)); if (p.etat !== "posee") continue;
    conges++; const q = p.mois[0] ?? m, avec = { ...ctx, absences: [p.absence] }; assert.equal(abat(q, enfants), abat({ ...m, jours: m.jours.filter((j) => j.date < du || j.date > au) }, enfants), `graine ${g}`);
    assert.deepEqual(absencesDeLAnnee([q], avec, an).flatMap((a) => a.dates).sort(), p.dates); assert.deepEqual((retirerAbsences([q], avec, p.dates, () => ID("n")).mois[0] ?? q).jours, m.jours, `graine ${g}`); assert.equal(abat(preremplir(mois(an, n), avec), enfants), abat(q, enfants), "prévue avant ou posée après");
  }
  assert.ok(conges > 700);
});
