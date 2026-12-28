import assert from "node:assert/strict";
import { test } from "node:test";
import { bilanAnnee, declaration } from "../../../core/bilan.ts";
import { jourDu, ModificationRefusee } from "../../../core/contexte.ts";
import type { Creneau, Jour, Json, Mois } from "../../../core/modele.ts";
import { bareme } from "../../../core/smic.ts";
import { lireHeure, type DateIso, type Id, type Minutes } from "../../../core/types.ts";
import { ancien, hasard } from "../../../../tests/ancien.ts";
import { D, dossierHasard, geler } from "../../../../tests/maquette.ts";
import { heuresDeLAnnee, heuresDuMois, journee, semaineCoupee, type Regle } from "../calcul.ts";
import module from "../module.ts";
import { enPhrases, lireReglages, lireSeuil, MA_REGLE, regleDe, REGLES } from "../regles.ts";
import { ajouterReunion, changerReunion, retirerReunion } from "../reunions.ts";

const prete = (id: string): Regle => { const r = REGLES.find((x) => x.id === id); assert.ok(r); return r.regle; };
const CCAS = prete("ccas-grenoble"), S45 = prete("semaine-45");
const c = (a: string, b: string): Creneau => ({ arrivee: a ? lireHeure(a) : null, depart: b ? lireHeure(b) : null });
const jour = (date: string, enfants: readonly (readonly Creneau[])[], reunions: readonly Creneau[] = []): Jour => ({ date: D(date), sansAccueil: null, confirme: false, reunions, presences: enfants.map((creneaux, i) => ({ qui: { type: "enfant", enfant: `c${i}` as Id }, absent: false, creneaux })) });
const mois = (annee: number, n: number, jours: readonly Jour[], cloture = false): Mois => ({ annee, mois: n, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture, jours, modifieLe: "", supprimeLe: null });
const dues = (l: readonly Mois[], a: number, n: number, r: Regle, avant: DateIso | null = null): number => heuresDuMois(l, a, n, r, avant).duesMinutes;
const mille = (n: number): Minutes => n as Minutes;

test("CCAS de Grenoble : identique à l'ancien outil sur 20 000 journées tirées au hasard", () => {
  const { ABMAT } = ancien(), r = hasard(7), h = () => Math.floor(300 + r() * 1000), hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; let incomplets = 0, seules = 0;
  for (let i = 0; i < 20000; i++) {
    const slot = () => { const a = h(), b = r() < .04 ? a - 5 : a + 1 + Math.floor(r() * 500); return [a, r() < .03 ? null : Math.min(1439, b)] as const; };
    const kids = Array.from({ length: Math.floor(r() * 5) }, () => (r() < .1 ? null : Array.from({ length: r() < .15 ? 2 : 1 }, slot))), meets = Array.from({ length: r() < .25 ? 1 + Math.floor(r() * 2) : 0 }, slot);
    const t = (x: readonly [number, number | null]) => ({ in: hm(x[0]), out: x[1] === null ? "" : hm(x[1]) }), k = (x: readonly [number, number | null]): Creneau => ({ arrivee: mille(x[0]), depart: x[1] === null ? null : mille(x[1]) });
    const v = ABMAT.overtime.computeDay({ off: false, children: Object.fromEntries(kids.map((x, j) => [`c${j + 1}`, x ? { absent: false, slots: x.map(t) } : { absent: true, slots: [] }])), meetings: meets.map(t) });
    const j: Jour = { ...jour("2026-01-05", [], meets.map(k)), presences: kids.map((x, n) => { const qui = { type: "relais", prenom: String(n), ancienId: null } as const; return x ? { qui, absent: false, creneaux: x.map(k) } : { qui, absent: true, motif: "inconnu" }; }) };
    const lu = journee(j, CCAS), n = heuresDuMois([mois(2026, 1, [j])], 2026, 1, CCAS, null);
    if (v.status === "ok") { assert.ok(lu.etat === "ok"); assert.deepEqual([lu.comptes.get("")?.minutes, lu.comptes.get("")?.reunionSeule, n.duesMinutes], [v.totalMin, v.meetingOnly, v.dueMin], JSON.stringify(j)); if (v.meetingOnly) seules++; }
    else { assert.equal(lu.etat, v.status === "invalid" ? "incomplet" : "aucune"); assert.equal(n.duesMinutes, 0); assert.equal(n.incomplets.length, v.status === "invalid" ? 1 : 0); if (v.status === "invalid") incomplets++; }
  }
  assert.ok(incomplets > 500 && seules > 100, `${incomplets} incomplètes, ${seules} réunions seules`);
});

test("CCAS de Grenoble : 480 mois au hasard, identiques à l'ancien outil, mois et année", () => {
  const { ABMAT } = ancien(); let total = 0;
  const hm = (m: number | null) => (m === null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`), t = (x: Creneau) => ({ in: hm(x.arrivee), out: hm(x.depart) });
  for (let g = 1; g <= 40; g++) {
    const an = 2024 + (g % 4), d = geler(dossierHasard(hasard(900 + g), an, { oublis: g % 2 === 0 })); let annee = 0;
    for (const m of d.mois) {
      const vieux = ABMAT.overtime.computeMonth(Object.fromEntries(m.jours.map((j) => [j.date, { off: j.sansAccueil !== null, meetings: j.reunions.map(t), children: Object.fromEntries(j.presences.map((p, i) => [`c${i}`, p.absent ? { absent: true, slots: [] } : { absent: false, slots: p.creneaux.map(t) }])) }])));
      const n = heuresDuMois(d.mois, an, m.mois, CCAS, null); assert.equal(n.duesMinutes, vieux.dueMin); assert.equal(n.lignes.length, vieux.hsDays); assert.deepEqual([...n.incomplets], [...vieux.invalidDays]); annee += n.duesMinutes;
    }
    assert.equal(heuresDeLAnnee(d.mois, an, CCAS, null, false), annee); total += annee;
  }
  assert.ok(total > 10_000);
});

test("bornes de la règle du CCAS : 10 h, 10 h 01, 10 h 31 ; réunion un samedi", () => {
  const x = (a: string, b: string) => dues([mois(2026, 1, [jour("2026-01-05", [[c(a, b)]])])], 2026, 1, CCAS);
  assert.deepEqual([x("07:30", "17:30"), x("07:30", "17:31"), x("07:30", "18:00"), x("07:30", "18:01")], [0, 30, 30, 60]);
  assert.equal(dues([mois(2026, 3, [jour("2026-03-14", [], [c("09:00", "11:00")])])], 2026, 3, CCAS), 120);
});

test("l'exemple de la présentation est juste", () => {
  const h = heuresDuMois([mois(2026, 12, [jour("2026-12-08", [[c("07:30", "18:10")]])])], 2026, 12, CCAS, null);
  assert.equal(h.lignes[0]?.totalMinutes, 640); assert.equal(h.duesMinutes, 60);
  assert.match(module.presentation.exemple ?? "", /7h30 à 18h10, soit 10 h 40\..* 10 h, chaque demi-heure commencée compte : 1 h due/);
});

test("jours à venir : pas comptés, sauf dans un mois clôturé", () => {
  const j = [jour("2026-05-29", [[c("08:00", "20:00")]])], avant = D("2026-05-28");
  assert.equal(dues([mois(2026, 5, j)], 2026, 5, CCAS, avant), 0); assert.equal(dues([mois(2026, 5, j, true)], 2026, 5, CCAS, avant), 120);
});

const semaine = (lundi: number, m: string, h: readonly Creneau[], n = 5): Jour[] => Array.from({ length: n }, (_, i) => jour(`2026-${m}-${String(lundi + i).padStart(2, "0")}`, [h]));
test("45 h par semaine : enfant par enfant, sans arrondi", () => {
  // 5 × 9 h 30 = 47 h 30.
  assert.equal(dues([mois(2026, 3, semaine(9, "03", [c("08:00", "17:30")]))], 2026, 3, S45), 150);
  assert.equal(dues([mois(2026, 3, semaine(9, "03", [c("08:00", "17:00")]))], 2026, 3, S45), 0, "45 h juste : rien");
  // Deux enfants décalés, 8 h chacun mais 10 h de présence : deux contrats de 40 h, rien à compter ; ensemble, 50 h.
  const deux = semaine(9, "03", [c("08:00", "16:00")]).map((j) => ({ ...j, presences: [...j.presences, { qui: { type: "enfant", enfant: "c9" as Id }, absent: false, creneaux: [c("10:00", "18:00")] } as const] }));
  assert.equal(dues([mois(2026, 3, deux)], 2026, 3, S45), 0); assert.equal(dues([mois(2026, 3, deux)], 2026, 3, { ...S45, par: "ensemble" }), 300);
});
test("semaine à cheval sur deux mois : comptée une seule fois, dans le mois où elle finit", () => {
  // Lundi 30 mars au vendredi 3 avril 2026 : 5 × 10 h.
  const l = [mois(2026, 3, [jour("2026-03-30", [[c("08:00", "18:00")]]), jour("2026-03-31", [[c("08:00", "18:00")]])]), mois(2026, 4, [1, 2, 3].map((n) => jour(`2026-04-0${n}`, [[c("08:00", "18:00")]])))];
  assert.equal(dues(l, 2026, 3, S45), 0); assert.equal(dues(l, 2026, 4, S45), 300); assert.equal(heuresDeLAnnee(l, 2026, S45, null, false), 300);
  assert.equal(heuresDuMois(l, 2026, 4, S45, null).lignes[0]?.semaine, "2026-03-30");
  // Un mois qui finit un dimanche garde sa dernière semaine.
  assert.equal(dues([mois(2026, 5, semaine(25, "05", [c("08:00", "18:00")]))], 2026, 5, S45), 300);
});
test("semaine à cheval, mois suivant sans aucune saisie : comptée dans le dernier mois, jamais perdue ni comptée deux fois", () => {
  // Lundi 28 au mercredi 30 septembre 2026 : 3 × 16 h, au-delà de 45 h dès le mercredi.
  const h = [c("06:00", "22:00")], sept = mois(2026, 9, [28, 29, 30].map((n) => jour(`2026-09-${n}`, [h]))), vide = mois(2026, 10, []), oct = mois(2026, 10, [jour("2026-10-01", [h])]);
  assert.equal(dues([sept], 2026, 9, S45), 180); assert.equal(dues([sept, vide], 2026, 9, S45), 180, "un mois ouvert mais vide ne compte pas"); assert.equal(heuresDeLAnnee([sept, vide], 2026, S45, null, false), 180); assert.equal(dues([sept, { ...oct, supprimeLe: "x" }], 2026, 9, S45), 180);
  assert.deepEqual(semaineCoupee([sept], 2026, 9), { lundi: "2026-09-28", ici: true }); assert.deepEqual(semaineCoupee([sept, oct], 2026, 9), { lundi: "2026-09-28", ici: false }); assert.equal(semaineCoupee([], 2026, 5), null, "mai 2026 finit un dimanche");
  assert.equal(dues([sept, oct], 2026, 9, S45), 0); assert.equal(dues([sept, oct], 2026, 10, S45), 19 * 60); assert.equal(heuresDeLAnnee([sept, oct], 2026, S45, null, false), 19 * 60);
  const dec = mois(2026, 12, [28, 29, 30].map((n) => jour(`2026-12-${n}`, [h]))); assert.equal(dues([dec], 2026, 12, S45), 180); assert.equal(dues([dec, mois(2027, 1, [jour("2027-01-01", [h])])], 2026, 12, S45), 0);
  for (const l of [[sept], [sept, oct]]) assert.equal(dues(l, 2026, 9, CCAS), 3 * 360, "sans seuil par semaine, rien ne bouge");
});
test("les deux seuils ensemble : une heure n'est jamais comptée deux fois", () => {
  const r: Regle = { ...CCAS, seuilSemaine: 2700, arrondi: { minutes: 1, sens: "plein" } }, l = [mois(2026, 3, semaine(9, "03", [c("07:00", "18:00")]))]; // 5 × 11 h
  const h = heuresDuMois(l, 2026, 3, r, null); assert.equal(h.duesMinutes, 600, "55 h − 45 h"); assert.deepEqual(h.lignes.map((x) => x.duesMinutes).sort((a, b) => a - b), [60, 60, 60, 60, 60, 300]);
});
test("durée de présence ou amplitude ; tranches entières ou commencées ; réunions comptées ou non", () => {
  const l = [mois(2026, 1, [jour("2026-01-05", [[c("07:00", "12:00"), c("14:00", "20:10")]], [c("20:10", "21:00")])])], sans: Regle = { ...CCAS, reunions: false };
  assert.equal(dues(l, 2026, 1, sans), 210); assert.equal(dues(l, 2026, 1, { ...sans, duree: "presence" }), 90); assert.equal(dues(l, 2026, 1, { ...sans, arrondi: { minutes: 30, sens: "plein" } }), 180); assert.equal(dues(l, 2026, 1, CCAS), 240);
  assert.equal(heuresDuMois([mois(2026, 1, [jour("2026-01-05", [[c("08:00", "19:00")]], [c("20:00", "")])])], 2026, 1, sans, null).incomplets.length, 0, "réunion incomplète, mais pas comptée");
});

test("réglages : ce qui n'est pas compris ne donne jamais un calcul", () => {
  assert.deepEqual(lireReglages({ regle: "ccas-grenoble" }), { regle: "ccas-grenoble", mienne: null }); assert.equal(regleDe(lireReglages({ regle: "ccas-grenoble" })), CCAS);
  for (const x of [null, "x", 4, [], { regle: "future-regle" }, { regle: MA_REGLE }, { regle: MA_REGLE, mienne: {} }, { regle: MA_REGLE, mienne: { seuilJour: -5, seuilSemaine: "45" } }] as Json[]) assert.equal(regleDe(lireReglages(x)), null, JSON.stringify(x));
  const r = lireReglages({ regle: MA_REGLE, mienne: { seuilJour: 540, seuilSemaine: null, arrondi: { minutes: 7, sens: "?" }, reunions: true, duree: "presence", par: "enfant" } });
  assert.deepEqual(r.mienne, { seuilJour: 540, seuilSemaine: null, arrondi: { minutes: 1, sens: "plein" }, reunions: false, duree: "presence", par: "enfant" });
  assert.deepEqual(["10", "7h30", "45 h", "0", "9h75", "200", "abc"].map((t) => lireSeuil(t, 10_080)), [600, 450, 2700, null, null, null, null]);
  assert.match(enPhrases(CCAS, (n) => `${n / 60} h`), /^Au-delà de 10 h dans la journée, toute demi-heure commencée compte\. .*Les réunions s'ajoutent ; un jour sans enfant, elles comptent en entier\.$/);
});

test("réunions : rien d'autre ne change, ni les présences, ni la validation, ni la déclaration", () => {
  let faits = 0;
  for (let g = 1; g <= 20; g++) {
    const r = hasard(1200 + g), d = dossierHasard(r, 2026, { clos: g % 6 }), ctx = geler({ ...d, aujourdhui: D("2027-02-01"), maintenant: "2027-02-01T08:00:00.000Z" }), B = bareme([]), annee = d.annees[0]!;
    for (const m0 of d.mois.filter((m) => !m.cloture)) {
      const m = geler({ ...m0, presencesValidees: true, semainesRelues: ["2026-01-05" as DateIso] }), j = m.jours.filter((x) => x.sansAccueil === null)[Math.floor(r() * 10)]; if (!j) continue;
      const n = j.reunions.length, a = ajouterReunion(m, ctx, j.date), b = changerReunion(a, ctx, j.date, n, "arrivee", mille(1080)), fin = retirerReunion(b, ctx, j.date, n); faits++;
      for (const x of [a, b]) {
        assert.deepEqual({ ...x, modifieLe: "", jours: x.jours.map((y) => ({ ...y, reunions: [] })) }, { ...m, modifieLe: "", jours: m.jours.map((y) => ({ ...y, reunions: [] })) });
        const bilan = (l: Mois) => bilanAnnee(d.mois.map((y) => (y.mois === l.mois ? l : y)), annee, ctx, B); assert.deepEqual(bilan(x), bilan(m)); assert.deepEqual(declaration(bilan(x)), declaration(bilan(m)));
      }
      assert.deepEqual(fin.jours, m.jours);
      assert.throws(() => ajouterReunion({ ...m, cloture: true }, ctx, j.date), (e) => e instanceof ModificationRefusee && e.code === "mois-cloture");
    }
  }
  assert.ok(faits > 80);
});
test("réunion un samedi : le jour existe, puis disparaît avec elle", () => {
  const d = dossierHasard(hasard(3), 2026, { clos: 0 }), ctx = { ...d, aujourdhui: D("2026-12-31"), maintenant: "" }, m = d.mois[2]!, sam = D("2026-03-14"), r = ajouterReunion(m, ctx, sam, c("09:00", "11:00"));
  assert.equal(jourDu(r, sam)?.reunions.length, 1); assert.equal(jourDu(retirerReunion(r, ctx, sam, 0), sam), null);
});
