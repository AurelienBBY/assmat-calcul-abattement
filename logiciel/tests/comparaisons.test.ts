/** Mêmes données inventées dans l'ancien outil, dans la maquette et dans le nouveau code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { absencesDeLAnnee, poserAbsence, retirerAbsences, totauxAbsences } from "../src/core/absences.ts";
import { donneesAccueil } from "../src/core/accueil.ts";
import { abattementPresence, duree } from "../src/core/abattement.ts";
import { bilanAnnee, declaration } from "../src/core/bilan.ts";
import { estWeekend, joursFeries, lundiDe, semainesDuMois } from "../src/core/calendrier.ts";
import { presentsEnMemeTemps } from "../src/core/controles.ts";
import { presencesHabituelles, changerHoraires, jourOuRien, reporterEnfant } from "../src/core/horaires.ts";
import { journeeHabituelle } from "../src/core/jour.ts";
import type { Annee, Dossier, Jour, Mois } from "../src/core/modele.ts";
import { cleMois } from "../src/core/modele.ts";
import { etatJour, joursPreremplis, montantInhabituel, pointsACompleter } from "../src/core/mois.ts";
import { bareme, smicPour } from "../src/core/smic.ts";
import type { Centimes } from "../src/core/types.ts";
import { heuresDeLAnnee, heuresDuMois } from "../src/modules/heures-sup/calcul.ts";
import { regleDe } from "../src/modules/heures-sup/regles.ts";
import { ancien, hasard } from "./ancien.ts";
import { absence, D, dossierHasard, geler, jourAncien, maquette, moisAncien, motifNouveau, profilAncien, semaine, verser } from "./maquette.ts";
/** Personne n'est attendu le week-end. */
const PERSONNE = (): boolean => false;

const CCAS = regleDe({ regle: "ccas-grenoble", mienne: null })!;
const q = maquette(), juge = ancien(), B = bareme([]), cents = (x: number) => Math.round(x * 100);
// Les objets de la maquette viennent d'un autre contexte : la copie JSON permet de les comparer.
const nu = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
const jours = (l: readonly Jour[]) => nu(Object.fromEntries(l.map((j) => [j.date, jourAncien(j)])));
const ctxDe = (d: Dossier, aujourdhui = "2030-01-01") => ({ ...d, aujourdhui: D(aujourdhui), maintenant: "2030-01-01T00:00:00.000Z" });

/**
 * Seul écart de montant admis. Quand la valeur exacte tombe juste sur un demi-centime, les nombres à virgule de l'ancien
 * calcul (deux créneaux additionnés en heures, 4/3 du forfait) arrondissent parfois vers le bas : 1 centime de moins.
 */
const demiCentimes = (m: Mois, a: Annee, d: Dossier): number => m.jours.flatMap((j) => (j.sansAccueil ? [] : j.presences.filter((p) => {
  const x = abattementPresence(p, j.date, a, d.enfants, B), t = p.absent ? null : duree(p.creneaux); if (x.etat !== "ok" || t?.etat !== "ok" || t.minutes >= 480) return false;
  return (smicPour(j.date, a, B) ?? 0) * (x.majore ? 4 : 3) * t.minutes % 480 === 240;
}))).length;
function memeMontant(neuf: number, vieux: number, demis: number, ou: string): number {
  const e = neuf - vieux; assert.ok(e >= 0 && e <= demis, `${ou} : ${neuf} au lieu de ${vieux}, ${demis} demi-centimes`); return e;
}

test("jours fériés : identiques à l'ancien outil de 1950 à 2150", () => {
  for (let a = 1950; a <= 2150; a++) assert.deepEqual(Object.fromEntries([...joursFeries(a)].sort()), Object.fromEntries(Object.entries(juge.ABMAT.utils.getFrenchHolidays(a)).sort()), String(a));
});

test("prérempli, 60 années : identique à l'ancien outil, et à la maquette avec des absences prévues", () => {
  for (let g = 1; g <= 60; g++) {
    const r = hasard(g), an = 2023 + (g % 7), d = geler({ ...dossierHasard(r, an), mois: [], absences: [absence("a", `${an}-02-10`, `${an}-02-21`), absence("b", `${an}-07-28`, `${an}-08-22`, "arret")] });
    verser(q, d, D("2030-01-01"));
    for (let m = 1; m <= 12; m++) {
      assert.deepEqual(jours(joursPreremplis(an, m, d.enfants, [])), nu(juge.ABMAT.compute.buildMonthDaysFromProfile(an, m - 1, profilAncien(d.enfants))), `graine ${g}, ${m}/${an}`);
      assert.deepEqual(jours(joursPreremplis(an, m, d.enfants, d.absences).filter((j) => j.sansAccueil === null || presencesHabituelles(j.date, d.enfants).length)) /* écart voulu : ici, une absence compte aussi les jours où personne n'était attendu */, nu(q.ABMAT.compute.buildMonthDaysFromProfile(an, m - 1, q.A.profile())), `graine ${g}, ${m}/${an}, absences`);
    }
  }
});

test("bilan, 60 années, règle « janvier » : identique à l'ancien outil au centime", () => {
  const { ABMAT, store } = juge; let moisDifferents = 0;
  for (let g = 1; g <= 60; g++) {
    const an = 2023 + (g % 4), d = geler(dossierHasard(hasard(100 + g), an, { oublis: g % 2 === 0 })), regle = { ...d.annees[0]!, regleSmic: "janvier" as const };
    for (const k of Object.keys(store)) delete store[k];
    for (const m of d.mois) ABMAT.storage.saveMonth(ABMAT.storage.monthKey(an, m.mois - 1), moisAncien(m));
    const v = ABMAT.compute.computeYearRecap(an), n = bilanAnnee(d.mois, regle, ctxDe(d), B);
    assert.equal(n.mois.length, 12); let ecart = 0;
    for (const [i, x] of n.mois.entries()) {
      const o = v.months[i]; const e = memeMontant(x.bilan.abattement, cents(o.abatt), demiCentimes(d.mois[i]!, regle, d), `graine ${g}, mois ${i + 1}`); ecart += e; if (e) moisDifferents++;
      assert.equal(x.bilan.recu, cents(o.percu)); assert.equal(x.bilan.resteImposable + e, cents(o.apres));
      assert.equal(x.bilan.parEnfant.reduce((t, e) => t + e.joursPleins, 0), o.j_ge8); assert.equal(x.bilan.parEnfant.reduce((t, e) => t + e.joursPartiels, 0), o.j_lt8);
      assert.equal(x.bilan.parEnfant.reduce((t, e) => t + e.montant, 0), x.bilan.abattement);
      assert.equal(heuresDuMois(d.mois, an, i + 1, CCAS, null).duesMinutes, ABMAT.overtime.computeMonth(ABMAT.storage.loadMonth(an, i).data.days).dueMin);
    }
    assert.equal(n.abattement - ecart, cents(v.totals.abatt)); assert.equal(n.recu, cents(v.totals.percu)); assert.ok(Math.abs(n.resteImposable - cents(v.totals.imposable)) <= ecart);
  }
  assert.ok(moisDifferents < 15, `${moisDifferents} mois sur 720`);
});

test("bilan et déclaration, 60 années, SMIC du jour et salaire majoré : identiques à la maquette", () => {
  let sans = 0;
  for (let g = 1; g <= 60; g++) {
    const an = 2025 + (g % 2), brut = dossierHasard(hasard(200 + g), an, { majore: true, repas: true }), pauvre = g % 3 === 0;
    const d = geler({ ...brut, mois: brut.mois.map((m) => (pauvre ? { ...m, netImposable: 1000 as Centimes, indemnites: 390000 as Centimes } : m)) });
    verser(q, d, D("2030-01-01"));
    const n = bilanAnnee(d.mois, d.annees[0]!, ctxDe(d), B), C = q.ABMAT.compute;
    let repas = 0, ecart = 0;
    for (const x of n.mois) { const o = C.computeMonthRecap(an, x.bilan.mois - 1), mm = C.monthMeals(q.A.loadMonth(an, x.bilan.mois - 1)); ecart += memeMontant(x.bilan.abattement, cents(o.abatt), demiCentimes(d.mois[x.bilan.mois - 1]!, d.annees[0]!, d), `graine ${g}, mois ${x.bilan.mois}`); assert.deepEqual(x.bilan.repas, { nombre: mm.count, montant: cents(mm.amount), aVerifier: false }); repas += mm.count; }
    assert.equal(n.repas.nombre, repas);
    assert.equal(heuresDeLAnnee(d.mois, an, CCAS, null, true), C.hsCompare(an).calc);
    const t = C.computeYearRecap(an).totals, dec = declaration(n); assert.ok(dec);
    assert.equal(n.abattement - ecart, cents(t.abatt)); if (ecart && Math.round(n.abattement / 100) !== Math.round(t.abatt)) continue; // le centime fait changer d'euro
    // Repas compris dans le reçu ; la maquette les arrondissait à part, d'où parfois 1 € d'écart sur la somme.
    assert.equal(n.recu, cents(t.percu)); assert.deepEqual(dec.avec, { recu: Math.round(t.percu), abattement: t.declare.abatt, resteImposable: Math.max(0, Math.round(t.percu) - t.declare.abatt) });
    assert.equal(dec.sans?.resteImposable, Math.round(t.net)); assert.equal(dec.choix, t.imposable <= t.net ? "avec" : "sans"); assert.equal(dec.provisoire, false);
    if (dec.choix === "sans") sans++;
  }
  assert.ok(sans > 3, "les deux choix doivent être essayés");
});

test("semaines, états des jours, points à compléter, accueil : identiques à la maquette", () => {
  const etats: Record<string, string> = { habituel: "same", modifie: "diff", "a-completer": "todo", "sans-accueil": "off", ferie: "off" }, vus = new Set<string>();
  for (let g = 1; g <= 25; g++) {
    const an = 2025 + (g % 2), aujourdhui = D(`${an}-${["05-14", "09-30", "12-31"][g % 3]}`), d = geler(dossierHasard(hasard(300 + g), an, { oublis: true, clos: g % 5 })), ctx = ctxDe(d, aujourdhui);
    // Écart voulu : pour la base, une réunion n'existe pas. La maquette reçoit donc les mêmes mois sans elles, et rien ne doit changer.
    const sans = { ...d, mois: d.mois.map((m) => ({ ...m, jours: m.jours.flatMap((j) => { const x = jourOuRien({ ...j, reunions: [] }, d.enfants); return x ? [x] : []; }) })) };
    verser(q, sans, aujourdhui);
    for (const m of d.mois) {
      const i = m.mois - 1, data = q.A.loadMonth(an, i), feries = joursFeries(an);
      assert.deepEqual(semainesDuMois(m, PERSONNE).map((s) => s.dates), nu(q.semaine.weeks(an, i)));
      for (const s of semainesDuMois(m, PERSONNE)) for (const date of s.dates) {
        assert.equal(lundiDe(date), q.semaine.monday(date));
        const n = etatJour(m, date, ctx), j = m.jours.find((x) => x.date === date), vieux = q.semaine.dayState(data, q.A.profile(), date).k;
        // Écarts voulus : enfant habituel non noté ce jour-là, et accueil un jour férié, sont « modifiés ».
        const manque = q.ABMAT.compute.dayDiffers(date, data.days[date] ?? { children: {} }, q.A.profile(), feries.has(date) ? { [date]: "x" } : {});
        const attendu = vieux === "same" && manque || (vieux === "todo" && j && date === aujourdhui) /* la journée en cours n'est pas un oubli */ ? "diff" : vieux; vus.add(n.etat);
        assert.equal(n.etat === "rien-note" ? (n.aVenir ? "none" : "todo") : etats[n.etat], attendu, `graine ${g}, ${date}, ${JSON.stringify(j)}`);
      }
      assert.deepEqual(pointsACompleter(m, d.enfants, aujourdhui).map((p) => [p.date, p.type === "jour-vide" ? "empty" : "slot"]), nu(q.ABMAT.compute.monthIssues(data, q.A.profile(), aujourdhui).map((x: { iso: string; kind: string }) => [x.iso, x.kind])));
      for (const j of m.jours) assert.equal(presentsEnMemeTemps(j), q.ABMAT.calc.maxSimultaneous(jourAncien(j)));
    }
    const ac = donneesAccueil(d.mois, ctx, B);
    // La maquette ne proposait jamais le mois en cours, même quand il peut déjà être terminé.
    assert.deepEqual(ac.moisAFinir.filter((x) => cleMois(x.annee, x.mois) !== aujourdhui.slice(0, 7)).map((x) => [x.annee, x.mois - 1]), nu(q.A.toFinish().map((x: { year: number; monthIndex: number }) => [x.year, x.monthIndex])));
    for (const x of ac.moisAFinir) assert.equal(x.joursACompleter, new Set(q.ABMAT.compute.monthIssues(q.A.loadMonth(an, x.mois - 1), q.A.profile(), aujourdhui).map((y: { iso: string }) => y.iso)).size);
    verser(q, sans, D(`${an + 1}-02-01`)); assert.equal(donneesAccueil(d.mois, ctxDe(d, `${an + 1}-02-01`), B).anneeADeclarer, q.A.yearToDeclare());
  }
  assert.deepEqual([...vus].sort(), ["a-completer", "ferie", "habituel", "modifie", "rien-note", "sans-accueil"]);
});

test("changement d'horaires reporté, 60 années : identique à l'ancien outil, jours modifiés conservés", () => {
  let total = 0;
  for (let g = 1; g <= 60; g++) {
    const r = hasard(400 + g), an = 2025 + (g % 3), d = dossierHasard(r, an, { clos: g % 6 }), avant = d.enfants[0]!, du = D(`${an}-${String(1 + Math.floor(r() * 12)).padStart(2, "0")}-15`);
    const change = changerHoraires(avant, du, semaine("07:30", "16:45"), "2030-01-01T00:00:00.000Z"), apres = g % 4 ? change : { ...change, dernierJour: D(`${an}-10-14`), premierJour: null };
    const neufs = reporterEnfant(geler(d.mois), geler(ctxDe({ ...d, enfants: d.enfants.map((e) => (e.id === avant.id ? apres : e)) })), geler(avant));
    for (const m of d.mois) {
      const data = moisAncien(m), n = juge.ABMAT.compute.rescheduleMonth(data, profilAncien([avant]).children[0], profilAncien([apres]).children[0], "0000-01-01"), neuf = neufs.find((x) => x.mois === m.mois);
      total += n; assert.equal(Boolean(neuf), n > 0, `graine ${g}, mois ${m.mois}`);
      if (neuf) { assert.deepEqual(jours(neuf.jours), nu(data.days)); assert.equal(neuf.presencesValidees, false); }
    }
  }
  assert.ok(total > 500);
});

test("journée habituelle : identique à l'ancien outil", () => {
  for (let g = 1; g <= 10; g++) {
    const d = geler(dossierHasard(hasard(500 + g), 2026, { clos: 0 })), ctx = ctxDe(d);
    for (const m of d.mois) for (const date of semainesDuMois(m, PERSONNE).flatMap((s) => s.dates)) {
      const data = moisAncien(m); juge.ABMAT.compute.setDayUsual(data, date, profilAncien(d.enfants));
      assert.deepEqual(jours(journeeHabituelle(m, ctx, date).jours), nu(data.days), date);
    }
  }
});

test("absences posées, relues, comptées, retirées : identiques à la maquette", () => {
  let poses = 0, refus = 0;
  for (let g = 1; g <= 40; g++) {
    // Écart voulu, essayé dans week-end.test.ts : un samedi où un enfant est venu fait partie de l'absence. Ici, sans samedis.
    const an = 2026, r = hasard(600 + g), tout = dossierHasard(r, an, { clos: 2 }), brut = { ...tout, mois: tout.mois.map((m) => ({ ...m, jours: m.jours.filter((j) => !estWeekend(j.date)) })) }, garde = 9;
    // Mois 10 à 12 pas encore remplis : seules les absences prévues comptent.
    let d: Dossier = geler({ ...brut, mois: brut.mois.filter((m) => m.mois <= garde), annees: [{ ...brut.annees[0]!, /* la maquette, elle, exige un droit */ rtt: { actif: true, jours: 12, du: D(`${an}-01-01`), au: D(`${an}-12-31`) } }] });
    const ctx = () => ctxDe(d); verser(q, d, D("2030-01-01"));
    const vue = () => {
      // Écart voulu : une absence compte tous les jours ouvrés, même ceux où personne n'était attendu. Le reste est identique.
      const attendus = (x: string) => presencesHabituelles(D(x), d.enfants).length > 0, ici = absencesDeLAnnee(d.mois, ctx(), an), trier = (l: string[]) => l.sort();
      const plat = trier(ici.flatMap((x) => x.dates.map((y) => `${y} ${x.motif}`))), vieux = trier((nu(q.A.absences.view(String(an))) as { type: string; isos: string[] }[]).flatMap((x) => x.isos.map((y) => `${y} ${motifNouveau(x.type)}`)));
      assert.deepEqual(plat.filter((x) => attendus(x.slice(0, 10)) || vieux.includes(x)), vieux, `graine ${g}`);
      const t = totauxAbsences(d.mois, ctx(), an), v = q.A.absences.totals(String(an)); assert.equal(Object.values(t).reduce((x, y) => x + y, 0), plat.length); assert.ok(t.conges >= (v.conges ?? 0) && t.arret >= (v.maladie ?? 0));
      for (const m of d.mois) assert.deepEqual(jours(m.jours.filter((x) => x.sansAccueil === null || attendus(x.date))), nu(Object.fromEntries(Object.entries(q.A.loadMonth(an, m.mois - 1).days as Record<string, { off: boolean }>).filter(([k, x]) => !x.off || attendus(k)))), `graine ${g}, mois ${m.mois}`);
    };
    vue();
    for (let k = 0; k < 6; k++) {
      const m = 3 + Math.floor(r() * 10), n = 1 + Math.floor(r() * 20), a = absence(`a${k}`, `${an}-${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`, `${an}-${String(m).padStart(2, "0")}-${n + 4 > 9 ? n + 4 : `0${n + 4}`}`, k % 2 ? "arret" : "conges");
      const p = poserAbsence(d.mois, geler(ctx()), a);
      if (p.etat === "refuse") { refus++; assert.ok(p.raison === "deja-absente" || p.raison === "aucun-jour-ouvre", p.raison); continue; }
      poses++; q.A.absences.add({ type: k % 2 ? "maladie" : "conges", from: a.du, to: a.au });
      d = geler({ ...d, absences: [...d.absences, p.absence], mois: d.mois.map((x) => p.mois.find((y) => y.mois === x.mois) ?? x) }); vue();
    }
    const l = absencesDeLAnnee(d.mois, ctx(), an), vise = l[Math.floor(r() * l.length)];
    if (vise) {
      const dates = vise.dates.slice(1), x = retirerAbsences(d.mois, geler(ctx()), dates, () => "neuf" as never); q.A.absences.removeDays(dates);
      const vieux = new Set(x.absences.map((a) => a.id)); d = { ...d, absences: [...d.absences.filter((a) => !vieux.has(a.id)), ...x.absences], mois: d.mois.map((y) => x.mois.find((z) => z.mois === y.mois) ?? y) }; vue();
    }
  }
  assert.ok(poses > 60 && refus > 10, `${poses} posées, ${refus} refusées`);
});

test("montant inhabituel : même avertissement que la maquette", () => {
  const d = geler(dossierHasard(hasard(9), 2026)); verser(q, d, D("2030-01-01"));
  for (let v = 5000; v <= 900000; v += 4999) for (const [k, o] of [["netImposable", "netImposable"], ["indemnites", "irf"]] as const) {
    const n = montantInhabituel(d.mois, { annee: 2026, mois: 5 }, k, v as Centimes), a = q.A.unusual(2026, 4, o, v / 100);
    assert.equal(n, a === null ? null : cents(a), `${k} ${v}`);
  }
});
