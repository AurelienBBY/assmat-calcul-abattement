/** Cas limites écrits à la main et propriétés. Toutes les entrées sont gelées : une modification sur place échoue. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { abattementJour } from "../src/core/abattement.ts";
import { absencesDeLAnnee, bilanRtt, poserAbsence, poserAbsenceEnfant, poserRelais, retirerAbsences } from "../src/core/absences.ts";
import { donneesAccueil } from "../src/core/accueil.ts";
import { declarerAnnee, effetReglage, reglerAnnee, rouvrirAnnee } from "../src/core/annee.ts";
import { bilanAnnee, bilanMois, declaration, totaliser, heuresSupMois, smicsDeLAnnee } from "../src/core/bilan.ts";
import { bornesMois, datesDuMois, dateDe, lundiDe, semainesDuMois } from "../src/core/calendrier.ts";
import { jourDu, ModificationRefusee, reglagesAnnee, remettreJour, type CodeRefus, type Contexte } from "../src/core/contexte.ts";
import { alertes, horairesARevoir, presentsEnMemeTemps } from "../src/core/controles.ts";
import { changerDates, changerHoraires, controlerSemaine, horaireHabituel, moisVerrouillesApres, reporterEnfant, supprimerEnfant } from "../src/core/horaires.ts";
import { heuresSup } from "../src/core/heures-sup.ts";
import { ajouterCreneau, ajouterEnfant, ajouterRelais, ajouterReunion, changerHeure, changerReunion, journeeHabituelle, nommerRelais, noterAbsent, noterPresent, noterSansAccueil, retirerCreneau, retirerPresence, retirerReunion, type Cible } from "../src/core/jour.ts";
import { dossierVide, type Dossier, type Mois } from "../src/core/modele.ts";
import { cloturer, etapeMois, etatJour, etatSemaines, manquePourCloturer, preremplir, pointsACompleter, relireSemaine, rouvrir, saisirSalaire, validerPresences } from "../src/core/mois.ts";
import { repasDuMois, tarifRepas } from "../src/core/repas.ts";
import { bareme, smicLe, smicPour } from "../src/core/smic.ts";
import { arrondirEuro, centimes } from "../src/core/types.ts";
import { hasard } from "./ancien.ts";
import { absence, annee, c, contexte, D, dossierHasard, enfant, geler, H, ID, jour, mois, present, relais, semaine } from "./maquette.ts";

const B = geler(bareme([])), lea: Cible = { type: "enfant", enfant: ID("c1") }, tom: Cible = { type: "enfant", enfant: ID("c2") };
const refuse = (code: CodeRefus, f: () => unknown) => assert.throws(f, (e) => e instanceof ModificationRefusee && e.code === code, code);
const deux = (x: Partial<Dossier> = {}, aujourdhui?: string): Contexte & Dossier => geler(contexte({ enfants: [enfant("c1"), enfant("c2")], ...x }, aujourdhui));
const rempli = (a: number, m: number, ctx: Contexte): Mois => geler(preremplir(mois(a, m), ctx));
const pret = (a: number, m: number, ctx: Contexte): Mois => { const v = validerPresences(rempli(a, m, ctx), ctx); assert.ok(v.etat === "validees"); return geler(saisirSalaire(v.mois, ctx, { netImposable: centimes(180000), indemnites: centimes(12000) })); };
const clos = (a: number, m: number, ctx: Contexte): Mois => { const r = cloturer(pret(a, m, ctx), ctx); assert.ok(r.etat === "cloture"); return geler(r.mois); };

// --- Calendrier
test("mois : bissextile, 30 et 31, mois commençant un samedi ou un dimanche", () => {
  assert.equal(bornesMois(2028, 2).dernier, "2028-02-29"); assert.equal(bornesMois(2027, 2).dernier, "2027-02-28"); assert.equal(bornesMois(2100, 2).dernier, "2100-02-28");
  assert.equal(datesDuMois(2026, 1).length, 31); assert.equal(datesDuMois(2026, 4).length, 30); assert.equal(bornesMois(2026, 12).dernier, "2026-12-31");
  assert.throws(() => dateDe(2026, 4, 31), RangeError);
  // Le 1er août 2026 est un samedi : la première semaine commence le 3.
  assert.deepEqual(semainesDuMois(mois(2026, 8)).map((s) => [s.dates[0], s.dates.length]), [["2026-08-03", 5], ["2026-08-10", 5], ["2026-08-17", 5], ["2026-08-24", 5], ["2026-08-31", 1]]);
  // S'il est travaillé, il forme une semaine à lui seul, dont le lundi est en juillet.
  assert.deepEqual(semainesDuMois(mois(2026, 8, { jours: [jour("2026-08-01", [present("c1", c("08:00", "12:00"))])] }))[0], { lundi: "2026-07-27", dates: ["2026-08-01"] });
  assert.equal(lundiDe(D("2026-03-01")), "2026-02-23"); assert.equal(lundiDe(D("2026-01-01")), "2025-12-29");
});

// --- SMIC
test("SMIC : juin et décembre 2026, règle « jour » et règle « janvier », montant imposé", () => {
  const j = annee(2026), v = annee(2026, { regleSmic: "janvier" });
  for (const [d, m] of [["2026-05-31", 1202], ["2026-06-01", 1231], ["2026-11-30", 1231], ["2026-12-01", 1251], ["2026-12-31", 1251]] as const) { assert.equal(smicPour(D(d), j, B), m); assert.equal(smicPour(D(d), v, B), 1202); assert.equal(smicPour(D(d), annee(2026, { smicImpose: centimes(1300) }), B), 1300); }
  const un = (d: string) => abattementJour(jour(d, [present("c1", c("08:00", "16:00"))]), j, [], B);
  assert.deepEqual(["2026-05-29", "2026-06-01", "2026-11-30", "2026-12-01"].map(un), [3606, 3693, 3693, 3753]);
  assert.deepEqual(smicsDeLAnnee(j, B), [{ du: "2026-01-01", smic: 1202 }, { du: "2026-06-01", smic: 1231 }, { du: "2026-12-01", smic: 1251 }]); assert.equal(smicsDeLAnnee(v, B).length, 1);
});
test("SMIC : un montant ajouté remplace celui de même date, dans n'importe quel ordre, et rien n'est inventé", () => {
  const b = bareme(geler([{ du: D("2027-01-01"), montant: centimes(1270) }, { du: D("2026-06-01"), montant: centimes(1240) }, { du: D("2022-01-01"), montant: centimes(1057) }]));
  assert.equal(smicLe(D("2026-07-01"), b), 1240); assert.equal(smicLe(D("2026-12-01"), b), 1251); assert.equal(smicLe(D("2027-03-01"), b), 1270); assert.equal(smicLe(D("2022-06-01"), b), 1057); assert.equal(smicLe(D("2021-12-31"), b), null);
  assert.equal(smicLe(D("2026-07-01"), B), 1231, "le barème fourni n'a pas changé");
  const m = mois(2022, 3, { jours: [jour("2022-03-01", [present("c1", c("08:00", "17:00"))])], cloture: true }), n = bilanAnnee([m], annee(2022), contexte(), B);
  assert.equal(n.smicManquant, true); assert.equal(n.abattement, 0); assert.equal(declaration(n), null); assert.equal(n.horairesIncomplets, 0);
});

// --- Durées
test("durées : exactement 8 h, 7 h 59, minuit, deux créneaux ; 10 h et 10 h 01", () => {
  const ab = (...l: ReturnType<typeof c>[]) => abattementJour(jour("2026-01-05", [present("c1", ...l)]), annee(2026), [], B);
  assert.equal(ab(c("08:00", "16:00")), 3606); assert.equal(ab(c("08:00", "15:59")), 3598); assert.equal(ab(c("00:00", "08:00")), 3606); assert.equal(ab(c("15:59", "23:59")), 3606);
  assert.equal(ab(c("22:00", "00:00")), 0, "un départ à minuit n'est pas compris comme le lendemain"); assert.equal(ab(c("08:00", "12:00"), c("13:00", "17:00")), 3606); assert.equal(ab(c("08:00", "")), 0);
  const hs = (a: string, b: string) => heuresSup(jour("2026-01-05", [present("c1", c(a, b))]));
  assert.deepEqual(hs("07:30", "17:30"), { etat: "ok", totalMinutes: 600, duesMinutes: 0 }); assert.deepEqual(hs("07:30", "17:31"), { etat: "ok", totalMinutes: 601, duesMinutes: 30 }); assert.deepEqual(hs("07:30", "18:01"), { etat: "ok", totalMinutes: 631, duesMinutes: 60 });
});

// --- Horaires habituels
test("départ en cours de mois et changement d'horaire en milieu de mois", () => {
  const e = geler(enfant("c1", { dernierJour: D("2026-03-13") })), l = preremplir(mois(2026, 3), deux({ enfants: [e, enfant("c2")] }));
  assert.equal(jourDu(l, D("2026-03-13"))?.presences.length, 2); assert.equal(jourDu(l, D("2026-03-16"))?.presences.length, 1);
  const avant = geler(enfant("c1")), apres = geler(changerHoraires(avant, D("2026-03-18"), semaine("09:00", "15:00"), "t")), ctx = deux();
  assert.deepEqual([horaireHabituel(apres, D("2026-03-17")), horaireHabituel(apres, D("2026-03-18"))], [c("08:00", "17:00"), c("09:00", "15:00")]);
  let m = rempli(2026, 3, ctx); m = geler(changerHeure(m, ctx, D("2026-03-19"), lea, 0, "depart", H("12:00")));
  m = geler(noterAbsent(m, ctx, D("2026-03-20"), lea, "malade")); m = geler(noterSansAccueil(m, ctx, D("2026-03-23"), "conges")); m = geler(retirerPresence(m, ctx, D("2026-03-24"), lea));
  const ctx2 = deux({ enfants: [apres, enfant("c2")] }), [n] = reporterEnfant([m], ctx2, avant); assert.ok(n);
  const h = (d: string) => { const p = jourDu(n, D(d))?.presences.find((x) => x.qui.type === "enfant" && x.qui.enfant === "c1"); return p && !p.absent ? p.creneaux : p ?? null; };
  assert.deepEqual(h("2026-03-17"), [c("08:00", "17:00")]); assert.deepEqual(h("2026-03-18"), [c("09:00", "15:00")]); assert.deepEqual(h("2026-03-19"), [c("08:00", "12:00")], "modifié à la main"); assert.deepEqual(h("2026-03-20"), { qui: lea, absent: true, motif: "malade" });
  assert.equal(jourDu(n, D("2026-03-23"))?.sansAccueil, "conges"); assert.equal(h("2026-03-24"), null, "retiré à la main"); assert.deepEqual(h("2026-03-25"), [c("09:00", "15:00")]);
  assert.deepEqual(jourDu(n, D("2026-03-25"))?.presences.map((p) => p.qui), [lea, tom], "l'ordre des enfants ne change pas");
});
test("report : jamais un mois clôturé ni une année déclarée ; un nouvel enfant n'arrive pas sur une absence prévue", () => {
  const ctx = deux(), avant = enfant("c1"), apres = changerHoraires(avant, D("2026-01-01"), semaine("09:00", "15:00"), "t"), l = [clos(2026, 1, ctx), rempli(2026, 2, ctx), mois(2026, 3)], x = { enfants: [apres, enfant("c2")] };
  assert.deepEqual(reporterEnfant(l, deux(x), avant).map((m) => m.mois), [2]); assert.deepEqual(reporterEnfant(l, deux({ ...x, annees: [annee(2026, { declaree: true })] }), avant), []);
  const vide = enfant("c2", { horaires: [] }), seul = enfant("c1", { horaires: [{ du: null, semaine: [c("08:00", "17:00"), null, null, null, null] }] }), abs = [absence("a", "2026-03-10", "2026-03-10")], debut = deux({ enfants: [seul, vide], absences: abs });
  const [n] = reporterEnfant([rempli(2026, 3, debut)], deux({ enfants: [seul, enfant("c2")], absences: abs }), vide); assert.ok(n); assert.equal(jourDu(n, D("2026-03-10"))?.sansAccueil, "conges"); assert.equal(jourDu(n, D("2026-03-11"))?.presences.length, 1);
});
test("horaires et dates d'un enfant : contrôles", () => {
  assert.deepEqual(controlerSemaine([null, null, c("", ""), null, null]), [{ jour: null, defaut: "aucun-jour" }]); assert.deepEqual(controlerSemaine([c("08:00", ""), c("17:00", "08:00"), null, null, c("08:00", "09:00")]), [{ jour: 0, defaut: "incomplet" }, { jour: 1, defaut: "depart-avant-arrivee" }]);
  assert.equal(changerHoraires(enfant("c1", { horaires: [] }), D("2026-05-01"), semaine("08:00", "17:00"), "t").horaires[0]?.du, null); refuse("date-manquante", () => changerHoraires(enfant("c1"), null, semaine("08:00", "17:00"), "t")); refuse("dates-inversees", () => changerDates(enfant("c1"), D("2026-05-02"), D("2026-05-01"), "t"));
  assert.equal(horaireHabituel(enfant("c1", { horaires: [{ du: null, semaine: semaine("08:00", "") }] }), D("2026-01-05")), null);
  const ctx = deux(); assert.deepEqual(moisVerrouillesApres([clos(2026, 3, ctx), rempli(2026, 4, ctx)], ctx, ID("c1"), D("2026-03-20")).map((m) => m.mois), [3]); assert.deepEqual(moisVerrouillesApres([clos(2026, 3, ctx)], ctx, ID("c1"), D("2026-03-31")), []);
});

// --- Modifier un jour
test("chaque modification rend un nouveau mois, retire la validation et la relecture de sa seule semaine", () => {
  const ctx = deux({ annees: [annee(2026, { rtt: { actif: true, jours: 5, du: D("2026-01-01"), au: D("2026-12-31") } })] }), base = pret(2026, 3, ctx), j = D("2026-03-10"), avecTout = geler(ajouterReunion(ajouterRelais(ajouterCreneau(base, ctx, j, tom, c("18:00", "19:00")), ctx, j, " Nino ", c("09:00", "12:00")), ctx, j, c("20:00", "21:00")));
  assert.equal(base.semainesRelues.length, 5);
  const essais: [string, (m: Mois, x: Contexte) => Mois][] = [
    ["arrivée", (m, x) => changerHeure(m, x, j, lea, 0, "arrivee", H("08:15"))], ["départ effacé", (m, x) => changerHeure(m, x, j, lea, 0, "depart", null)], ["second créneau", (m, x) => ajouterCreneau(m, x, j, lea)], ["retrait du créneau", (m, x) => retirerCreneau(m, x, j, tom, 1)],
    ["absence", (m, x) => noterAbsent(m, x, j, lea, "conges")], ["retrait", (m, x) => retirerPresence(m, x, j, lea)], ["sans accueil", (m, x) => noterSansAccueil(m, x, j, "arret")], ["RTT", (m, x) => noterSansAccueil(m, x, j, "rtt")],
    ["réunion", (m, x) => ajouterReunion(m, x, j)], ["heure de réunion", (m, x) => changerReunion(m, x, j, 0, "depart", H("22:00"))], ["retrait de réunion", (m, x) => retirerReunion(m, x, j, 0)], ["relais", (m, x) => ajouterRelais(m, x, j, "Zoé")], ["prénom du relais", (m, x) => nommerRelais(m, x, j, 2, "Ana")], ["retrait du relais", (m, x) => retirerPresence(m, x, j, { type: "relais", rang: 2 })], ["journée habituelle", (m, x) => journeeHabituelle(m, x, j)]
  ];
  const depart = geler({ ...avecTout, presencesValidees: true, semainesRelues: base.semainesRelues, modifieLe: "avant" });
  for (const [nom, f] of essais) {
    const n = f(depart, ctx); assert.notEqual(n, depart, nom); assert.equal(n.presencesValidees, false, nom); assert.deepEqual(n.semainesRelues, base.semainesRelues.filter((l) => l !== "2026-03-09"), nom); assert.equal(n.modifieLe, ctx.maintenant, nom);
    assert.deepEqual(n.jours.filter((x) => x.date !== j), depart.jours.filter((x) => x.date !== j), nom); assert.deepEqual(remettreJour(n, ctx, j, jourDu(depart, j)).jours, depart.jours, `${nom} : annuler`);
    for (const v of [{ m: { ...depart, cloture: true }, c: ctx, code: "mois-cloture" as const }, { m: depart, c: deux({ annees: [annee(2026, { declaree: true, rtt: ctx.annees[0]?.rtt ?? null })] }), code: "annee-declaree" as const }]) refuse(v.code, () => f(v.m, v.c));
  }
  assert.deepEqual(jourDu(avecTout, j)?.presences[2]?.qui, { type: "relais", prenom: "Nino", ancienId: null });
  assert.equal(changerHeure(depart, ctx, j, lea, 0, "arrivee", H("08:00")), depart, "même heure : rien ne change, la relecture reste");
  assert.equal(journeeHabituelle(base, ctx, j), base);
});
test("absence d'un enfant puis retour ; relais, limites et cibles inconnues", () => {
  const ctx = deux(), m = rempli(2026, 3, ctx), j = D("2026-03-10"), malade = noterAbsent(m, ctx, j, lea, "malade");
  assert.equal(noterPresent(malade, ctx, j, lea).jours[6]?.presences[0]?.absent, false); assert.deepEqual(noterPresent(malade, ctx, j, lea).jours, m.jours); assert.deepEqual(jourDu(noterPresent(malade, ctx, j, lea, [c("10:00", "11:00")]), j)?.presences[0], present("c1", c("10:00", "11:00")));
  assert.deepEqual(jourDu(changerHeure(malade, ctx, j, lea, 0, "depart", H("12:00")), j)?.presences[0], present("c1", c("08:00", "12:00")));
  const quatre = ajouterCreneau(ajouterCreneau(m, ctx, j, lea), ctx, j, lea); refuse("trop-de-creneaux", () => ajouterCreneau(quatre, ctx, j, lea)); refuse("introuvable", () => noterAbsent(m, ctx, j, { type: "enfant", enfant: ID("zz") }, "autre")); refuse("introuvable", () => retirerPresence(m, ctx, j, { type: "relais", rang: 0 })); refuse("date-hors-du-mois", () => ajouterReunion(m, ctx, D("2026-04-01"))); refuse("rtt-indisponible", () => noterSansAccueil(m, ctx, j, "rtt"));
  // Samedi : réunion seule, puis retirée : le jour disparaît.
  const sam = D("2026-03-14"), r = ajouterReunion(m, ctx, sam, c("09:00", "11:00")); assert.equal(heuresSupMois(r, null).duesMinutes, 120); assert.deepEqual(retirerReunion(r, ctx, sam, 0).jours, m.jours);
});
test("état d'un jour ; accueil un jour férié", () => {
  const ctx = deux({}, "2026-05-20"), m = rempli(2026, 5, ctx), f = D("2026-05-08"), et = (x: Mois, d: string) => etatJour(x, D(d), ctx).etat;
  assert.deepEqual(etatJour(m, f, ctx), { etat: "ferie", nom: "Victoire 1945" }); assert.equal(et(m, "2026-05-11"), "habituel"); assert.deepEqual(etatJour(mois(2026, 5), D("2026-05-21"), ctx), { etat: "rien-note", attendu: true, aVenir: true });
  const ouvre = geler(journeeHabituelle(m, ctx, f, true)); assert.equal(jourDu(ouvre, f)?.presences.length, 2); assert.equal(et(ouvre, "2026-05-08"), "modifie"); assert.equal(jourDu(journeeHabituelle(ouvre, ctx, f), f), null);
  assert.equal(et(retirerPresence(m, ctx, D("2026-05-11"), lea), "2026-05-11"), "modifie"); assert.equal(et(changerHeure(m, ctx, D("2026-05-11"), lea, 0, "depart", null), "2026-05-11"), "a-completer"); assert.equal(et(changerHeure(m, ctx, D("2026-05-21"), lea, 0, "depart", null), "2026-05-21"), "modifie", "à venir : pas encore à compléter");
  assert.equal(et(noterSansAccueil(m, ctx, D("2026-05-11"), "formation"), "2026-05-11"), "sans-accueil");
});

// --- Contrôles
test("contrôles : 5 enfants, départ avant arrivée, chevauchement, relais sans prénom", () => {
  const p = (...l: ReturnType<typeof c>[]) => horairesARevoir(jour("2026-03-10", [present("c1", ...l)])).map((x) => x.defaut);
  assert.deepEqual([p(c("08:00", "12:00"), c("12:00", "14:00")), p(c("08:00", "12:00"), c("11:59", "14:00")), p(c("13:00", "17:00"), c("08:00", "13:01")), p(c("17:00", "08:00")), p(c("08:00", "08:00")), p(c("08:00", "")), p(c("", "08:00")), p(), p(c("", "")), p(c("08:00", "09:00"), c("", ""))],
    [[], ["chevauchement"], ["chevauchement"], ["depart-avant-arrivee"], ["depart-avant-arrivee"], ["depart-manquant"], ["arrivee-manquante"], ["horaire-vide"], ["horaire-vide"], []]);
  assert.deepEqual(horairesARevoir(jour("2026-03-10", [], { reunions: [c("18:00", "")] })), [{ type: "horaire", date: "2026-03-10", ou: "reunion", rang: 0, defaut: "depart-manquant" }]);
  const quatre = [1, 2, 3, 4].map((i) => present(`c${i}`, c("08:00", "12:00"))), cinq = (a: string) => jour("2026-03-10", [...quatre, relais(" ", c(a, "17:00"))]);
  assert.equal(presentsEnMemeTemps(cinq("12:00")), 4); assert.deepEqual(alertes(cinq("12:00")), [{ type: "relais-sans-prenom", date: "2026-03-10", rang: 4 }]); assert.deepEqual(alertes(cinq("11:59"))[0], { type: "trop-d-enfants", date: "2026-03-10", nombre: 5 });
  assert.equal(presentsEnMemeTemps(jour("2026-03-10", [present("c1", c("08:00", "12:00"), c("10:00", "11:00"))])), 1, "un enfant ne compte pas double");
});

// --- Relire, clôturer, rouvrir
test("relecture semaine par semaine jusqu'à la validation, puis salaire, clôture et réouverture", () => {
  const ctx = deux({}, "2026-04-02"); let m = geler(changerHeure(rempli(2026, 3, ctx), ctx, D("2026-03-10"), lea, 0, "depart", null));
  const bloque = relireSemaine(m, ctx, D("2026-03-09")); assert.ok(bloque.etat === "a-completer"); assert.deepEqual(bloque.points.map((p) => p.date), ["2026-03-10"]); assert.deepEqual(manquePourCloturer(m, ctx).map((x) => x.type), ["a-completer", "net-imposable", "indemnites"]);
  m = geler(changerHeure(m, ctx, D("2026-03-10"), lea, 0, "depart", H("17:00"))); assert.equal(etapeMois(m, ctx), "presences");
  for (const s of semainesDuMois(m)) { assert.equal(m.presencesValidees, false); const r = relireSemaine(m, ctx, s.lundi); assert.ok(r.etat === "relue"); m = geler(r.mois); }
  assert.equal(m.presencesValidees, true); assert.ok(etatSemaines(m, ctx).every((s) => s.relue)); assert.equal(etapeMois(m, ctx), "salaire"); assert.deepEqual(manquePourCloturer(m, ctx).map((x) => x.type), ["net-imposable", "indemnites"]);
  m = geler(saisirSalaire(m, ctx, { netImposable: centimes(180000) })); assert.deepEqual(manquePourCloturer(m, ctx).map((x) => x.type), ["indemnites"]); m = geler(saisirSalaire(m, ctx, { indemnites: centimes(0) })); assert.equal(m.presencesValidees, true, "le salaire ne défait pas la relecture"); assert.equal(etapeMois(m, ctx), "a-cloturer");
  const r = cloturer(m, ctx); assert.ok(r.etat === "cloture"); assert.equal(etapeMois(r.mois, ctx), "cloture"); refuse("mois-cloture", () => saisirSalaire(r.mois, ctx, { indemnites: centimes(1) })); refuse("montant-negatif", () => saisirSalaire(m, ctx, { indemnites: centimes(-1) }));
  const o = rouvrir(geler(r.mois), ctx); assert.ok(o.etat === "rouvert"); assert.deepEqual(o.mois, { ...m, modifieLe: ctx.maintenant }); assert.deepEqual(rouvrir(r.mois, deux({ annees: [annee(2026, { declaree: true })] })), { etat: "refuse", raison: "annee-declaree" });
});
test("clôture : trois jours avant la fin, y compris pour un horaire incomplet encore à venir ; mois vide", () => {
  const au = (d: string) => deux({}, d), m = pret(2026, 3, au("2026-04-01")); assert.deepEqual(manquePourCloturer(m, au("2026-03-27")).map((x) => x.type), ["mois-en-cours"]); assert.deepEqual(manquePourCloturer(m, au("2026-03-28")), []);
  const trou = { ...changerHeure(m, au("2026-03-28"), D("2026-03-31"), lea, 0, "depart", null), presencesValidees: true }; assert.equal(pointsACompleter(trou, au("2026-03-28").enfants, D("2026-03-28")).length, 0); assert.deepEqual(manquePourCloturer(trou, au("2026-03-28")).map((x) => x.type), ["a-completer"]);
  assert.deepEqual(relireSemaine(rempli(2026, 3, au("2026-03-12")), au("2026-03-12"), D("2026-03-09")), { etat: "refuse", raison: "semaine-a-venir" });
  assert.deepEqual(manquePourCloturer(mois(2026, 3), au("2026-05-01")).map((x) => x.type), ["aucune-saisie", "net-imposable", "indemnites"]);
  const seul = geler(contexte({}, "2026-05-01")), v = validerPresences(mois(2026, 3), seul); assert.ok(v.etat === "validees", "aucun enfant attendu : le mois peut rester vide"); assert.equal(cloturer(saisirSalaire(v.mois, seul, { netImposable: centimes(0), indemnites: centimes(0) }), seul).etat, "cloture");
  assert.deepEqual(pointsACompleter({ ...m, jours: m.jours.slice(1) }, au("2026-05-01").enfants, null), [{ type: "jour-vide", date: "2026-03-02" }]);
});

// --- Absences et RTT
test("absence : refus, jours fériés exclus, coupée en deux au retrait", () => {
  const ctx = deux(), l = [rempli(2026, 5, ctx)], poser = (a: ReturnType<typeof absence>, x: Contexte = ctx, m = l) => poserAbsence(m, x, a);
  const p = poser(absence("a", "2026-05-11", "2026-05-22")); assert.ok(p.etat === "posee"); assert.equal(p.dates.length, 9, "sans l'Ascension"); assert.equal(jourDu(p.mois[0]!, D("2026-05-14")), null);
  assert.deepEqual(poser(absence("a", "2026-05-01", "2026-05-03")), { etat: "refuse", raison: "aucun-jour-ouvre" }); assert.deepEqual(poser(absence("a", "2026-05-05", "2026-05-04")), { etat: "refuse", raison: "dates-inversees" }); assert.deepEqual(poser(absence("a", "2026-05-04", "2026-05-04", "rtt")), { etat: "refuse", raison: "rtt-indisponible" });
  assert.deepEqual(poser(absence("a", "2026-04-30", "2026-05-04"), ctx, [clos(2026, 4, ctx), ...l]), { etat: "refuse", raison: "verrouille", date: "2026-04-30", verrou: "mois-cloture" }); assert.deepEqual(poser(absence("a", "2025-04-30", "2025-04-30"), deux({ annees: [annee(2025, { declaree: true })] })), { etat: "refuse", raison: "verrouille", date: "2025-04-30", verrou: "annee-declaree" });
  const ctx2 = deux({ absences: [p.absence] }), r = retirerAbsences(geler(p.mois), ctx2, [D("2026-05-13")], () => ID("b")); assert.deepEqual(r.absences.map((a) => [a.id, a.du, a.au, a.supprimeLe]), [["a", "2026-05-11", "2026-05-12", null], ["b", "2026-05-15", "2026-05-22", null]]);
  assert.deepEqual(absencesDeLAnnee(r.mois, deux({ absences: r.absences }), 2026).map((x) => [x.du, x.au]), [["2026-05-15", "2026-05-22"], ["2026-05-11", "2026-05-12"]]);
  assert.deepEqual(poser(absence("c", "2026-05-22", "2026-05-26"), ctx2, geler([...p.mois])), { etat: "refuse", raison: "deja-absente" });
});
test("propriété : poser puis retirer une absence rend les mois d'origine ; préremplir deux fois = pareil", () => {
  for (let g = 1; g <= 40; g++) {
    const r = hasard(700 + g), d = dossierHasard(r, 2025 + (g % 4)), an = 2025 + (g % 4), ctx = geler(contexte({ enfants: d.enfants }, "2035-01-01")), l = geler([1, 2, 3, 4, 5, 6].map((m) => preremplir(mois(an, m), ctx)));
    for (const m of l) assert.equal(preremplir(m, ctx), m); assert.deepEqual([1, 2, 3, 4, 5, 6].map((m) => preremplir(mois(an, m), ctx)), l);
    const n = 1 + Math.floor(r() * 5), a = absence("a", `${an}-0${n}-${10 + Math.floor(r() * 18)}`, `${an}-0${n + 1}-${10 + Math.floor(r() * 18)}`), p = poserAbsence(l, ctx, a); assert.ok(p.etat === "posee");
    const pose = l.map((m) => p.mois.find((x) => x.mois === m.mois) ?? m), x = retirerAbsences(geler(pose), geler({ ...ctx, absences: [p.absence] }), p.dates, () => ID("x")); assert.equal(x.absences.length, 1); assert.equal(x.absences[0]?.supprimeLe, ctx.maintenant);
    assert.deepEqual(pose.map((m) => (x.mois.find((y) => y.mois === m.mois) ?? m).jours), l.map((m) => m.jours), `graine ${g}`);
    // Une absence prévue avant le préremplissage donne le même mois que posée après.
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((m) => preremplir(mois(an, m), { ...ctx, absences: [p.absence] }).jours), pose.map((m) => m.jours));
  }
});
test("RTT : une année sans réglage reprend la précédente, 29 février compris", () => {
  const l = [annee(2027, { rtt: { actif: true, jours: 5, du: D("2027-01-01"), au: D("2027-12-31") } }), annee(2028, { rtt: { actif: true, jours: 7.5, du: D("2028-02-29"), au: D("2028-12-31") } })];
  assert.deepEqual(reglagesAnnee(l, 2029, "t").rtt, { actif: true, jours: 7.5, du: "2029-02-28", au: "2029-12-31" }); assert.equal(reglagesAnnee(l, 2026, "t").rtt, null); assert.equal(reglagesAnnee([...l, annee(2029)], 2030, "t").rtt?.du, "2030-02-28", "2029 jamais réglée : 2028 sert encore"); assert.equal(reglagesAnnee([...l, annee(2029)], 2029, "t").rtt?.jours, 7.5);
  const sans = [...l, annee(2029, { rtt: { actif: false, jours: null, du: D("2029-01-01"), au: D("2029-12-31") } })]; assert.equal(reglagesAnnee(sans, 2030, "t").rtt?.actif, false, "« pas de RTT » se reprend aussi"); assert.equal(bilanRtt([], deux({ annees: sans }), 2030), null); refuse("rtt-indisponible", () => noterSansAccueil(rempli(2030, 3, deux()), deux({ annees: sans }), D("2030-03-05"), "rtt"));
  const ctx = deux({ annees: l, absences: [absence("a", "2029-03-01", "2029-03-02", "rtt")] }); assert.deepEqual(bilanRtt([], ctx, 2029), { droit: { actif: true, jours: 7.5, du: "2029-02-28", au: "2029-12-31" }, poses: 2, restants: 5.5 }); assert.equal(bilanRtt([], ctx, 2026), null);
  refuse("rtt-hors-annee", () => reglerAnnee(annee(2026), { rtt: { actif: true, jours: 1, du: D("2026-01-01"), au: D("2027-01-01") } }, "t"));
});
test("périodes : enfant malade, accueil relais", () => {
  const ctx = deux(), l = [rempli(2026, 5, ctx), mois(2026, 6)], e = poserAbsenceEnfant(l, ctx, { enfant: ID("c1"), du: D("2026-05-07"), au: D("2026-05-12"), motif: "malade" }); assert.ok(e.etat === "posee"); assert.equal(e.jours, 3);
  const off = geler([noterSansAccueil(l[0]!, ctx, D("2026-05-28"), "conges"), l[1]!]), r = poserRelais(off, ctx, { prenom: "Nino", du: D("2026-05-27"), au: D("2026-06-02"), creneau: c("09:00", "17:00") }); assert.ok(r.etat === "pose"); assert.deepEqual([r.jours, r.exclus, r.dejaNotes], [4, 1, 0]); assert.equal(jourDu(r.mois[1]!, D("2026-06-02"))?.presences.length, 3, "juin a été prérempli"); assert.deepEqual(jourDu(r.mois[0]!, D("2026-05-27"))?.presences[2], relais("Nino", c("09:00", "17:00")));
  const bon = { prenom: "Nino", du: D("2026-05-27"), au: D("2026-06-02"), creneau: c("09:00", "17:00") };
  for (const [x, raison] of [[{ prenom: " " }, "prenom-manquant"], [{ creneau: c("09:00", "") }, "horaire-invalide"], [{ au: D("2027-06-02") }, "periode-trop-longue"], [{ du: D("2026-05-25"), au: D("2026-05-25") }, "aucun-jour-ouvre"]] as const) assert.deepEqual(poserRelais(l, ctx, { ...bon, ...x }), { etat: "refuse", raison });
});

// --- Repas, bilan, année
test("forfait repas saisi : gagne sur la table, lève « à vérifier », se reprend de lui-même nulle part", () => {
  const e = [enfant("c1", { repasFournis: [{ du: D("2026-01-01"), au: null }] })], jours = (a: number) => mois(a, 3, { cloture: true, netImposable: centimes(100000), indemnites: centimes(0), jours: [10, 11].map((n) => jour(`${a}-03-${n}`, [present("c1", c("08:00", "17:00"))])) });
  const saisi = annee(2027, { forfaitRepas: centimes(560) }); assert.deepEqual(tarifRepas(saisi), { montant: 560, aVerifier: false }); assert.deepEqual(repasDuMois(jours(2027), saisi, e), { nombre: 2, montant: 1120, aVerifier: false }); assert.equal(bilanMois(jours(2027), saisi, e, B).recu, 101120);
  assert.deepEqual(tarifRepas(annee(2026, { forfaitRepas: centimes(700) })), { montant: 700, aVerifier: false }, "aussi pour une année connue");
  assert.equal(reglagesAnnee([saisi], 2028, "t").forfaitRepas, null); assert.equal(reglagesAnnee([saisi], 2027, "t").forfaitRepas, 560);
  // Même montant que celui qui servait : rien ne change, mais le doute est levé.
  const d = { ...dossierVide(), enfants: e, mois: [jours(2027)] }, avec = (f: number | null) => ({ ...d, annees: [reglerAnnee(annee(2027), { forfaitRepas: f === null ? null : centimes(f) }, "t")] });
  assert.deepEqual(effetReglage(d, avec(550), "t"), { etat: "libre" }); const x = effetReglage(d, avec(560), "t"); assert.ok(x.etat === "a-confirmer"); assert.deepEqual([x.avant.repas, x.apres.repas], [1100, 1120]);
  const declaree = { ...d, annees: [annee(2027, { declaree: true })] }; assert.deepEqual(effetReglage(declaree, { ...declaree, annees: [annee(2027, { declaree: true, forfaitRepas: centimes(560) })] }, "t"), { etat: "refuse", annees: [2027] }); refuse("annee-declaree", () => reglerAnnee(annee(2027, { declaree: true }), { forfaitRepas: centimes(560) }, "t"));
});
test("repas fournis par les parents : ajoutés au reçu ; forfait le plus proche, à vérifier, pour une année inconnue", () => {
  const e = [enfant("c1", { repasFournis: [{ du: D("2026-03-10"), au: D("2026-03-12") }] })], m = mois(2026, 3, { netImposable: centimes(100000), indemnites: centimes(0), jours: [jour("2026-03-09", [present("c1", c("08:00", "17:00"))]), jour("2026-03-10", [present("c1", c("08:00", "17:00")), relais("Nino", c("08:00", "17:00"))]), jour("2026-03-11", [present("c1", c("08:00", ""))]), jour("2026-03-12", [present("c1", c("08:00", "09:00"))])] });
  assert.deepEqual(repasDuMois(m, annee(2026), e), { nombre: 2, montant: 1100, aVerifier: false }); assert.equal(bilanMois(m, annee(2026), e, B).recu, 101100); assert.deepEqual([2024, 2027, 2025, 2019].map((a) => tarifRepas(annee(a))).map((t) => [t.montant, t.aVerifier]), [[535, false], [550, true], [545, false], [495, true]]);
  assert.deepEqual(repasDuMois(mois(2027, 3, { jours: [jour("2027-03-10", [present("c1", c("08:00", "17:00"))])] }), annee(2027), [enfant("c1", { repasFournis: [{ du: D("2026-01-01"), au: null }] })]), { nombre: 1, montant: 550, aVerifier: true }); assert.deepEqual(repasDuMois(mois(2027, 3), annee(2027), []), { nombre: 0, montant: 0, aVerifier: false });
});
test("bilan : mois négatif déduit des autres, plancher sur l'année, détail par enfant, arrondi à l'euro, cases", () => {
  const e = [enfant("c1", { salaireMajore: [{ du: D("2026-01-06"), au: D("2026-01-06") }] })], a = annee(2026), un = mois(2026, 1, { cloture: true, netImposable: centimes(5000), indemnites: centimes(1000), jours: [jour("2026-01-05", [present("c1", c("08:00", "17:00")), relais("Nino", c("08:00", "12:00"))]), jour("2026-01-06", [present("c1", c("08:00", "16:00")), relais("Nino ", c("08:00", "12:00"))]), jour("2026-01-07", [present("c1", c("08:00", ""))])] });
  const b = bilanMois(un, a, e, B); assert.equal(b.abattement, 3606 + 4808 + 1803 * 2); assert.equal(b.resteImposable, 6000 - 12020); assert.equal(b.horairesIncomplets, 1); assert.equal(b.joursAccueil, 3);
  assert.deepEqual(b.parEnfant, [{ qui: { type: "enfant", enfant: "c1" }, joursPleins: 2, joursPartiels: 0, minutesPartielles: 0, majore: true, montant: 8414 }, { qui: { type: "relais", prenom: "Nino" }, joursPleins: 0, joursPartiels: 2, minutesPartielles: 480, majore: false, montant: 3606 }]);
  const fev = mois(2026, 2, { netImposable: centimes(20050), indemnites: null }), ctx = contexte({ enfants: e }), n = bilanAnnee([fev, un, mois(2026, 3), mois(2026, 4, { supprimeLe: "x", netImposable: centimes(1) })], a, ctx, B);
  assert.equal(n.mois.length, 2); assert.equal(n.resteImposable, 26050 - 12020); assert.deepEqual(n.clotures, [1]); assert.equal(n.mois[1]?.bilan.salaireSaisi, false);
  assert.deepEqual(declaration(n, 2), { provisoire: true, choix: "avec", avec: { recu: 261, abattement: 120, resteImposable: 141 }, sans: { resteImposable: 251 }, cases: { revenu: { case: "1BJ", montant: 261 }, abattement: { case: "1HA", montant: 120 } }, papier: { revenu: 141, abattement: 120 } });
  const seul = bilanAnnee([fev, un], a, ctx, B, true), dec = declaration(seul); assert.equal(seul.resteImposable, 0); assert.deepEqual(dec?.avec, { recu: 60, abattement: 60, resteImposable: 0 });
  const cher = declaration(bilanAnnee([mois(2026, 1, { cloture: true, netImposable: centimes(100049), indemnites: centimes(50000) })], a, contexte(), B)); assert.equal(cher?.choix, "sans"); assert.deepEqual(cher?.cases, { revenu: { case: "1AJ", montant: 1000 }, abattement: { case: "1GA", montant: null } });
  assert.deepEqual([49, 50, 150, 0].map((x) => arrondirEuro(centimes(x))), [0, 1, 2, 0]);
});
test("année : déclarer exige 12 mois clôturés, puis plus rien ne change jusqu'à la réouverture", () => {
  const ctx = deux({}, "2027-01-31"), l = Array.from({ length: 12 }, (_, i) => clos(2026, i + 1, ctx)), a = geler(annee(2026));
  assert.deepEqual(declarerAnnee(l.slice(0, 11), a, ctx, B), { etat: "refuse", manque: [{ type: "mois-a-cloturer", mois: [12] }] });
  const r = declarerAnnee(l, a, ctx, B); assert.ok(r.etat === "declaree"); refuse("annee-declaree", () => reglerAnnee(r.annee, { regleSmic: "janvier" }, "t"));
  const d = geler({ ...ctx, mois: l, annees: [r.annee] }), o = geler({ ...d, annees: [a] }), plus: Partial<Dossier> = { smicAjoutes: [{ du: D("2026-12-01"), montant: centimes(1300) }] }, sept: Partial<Dossier> = { smicAjoutes: [{ du: D("2027-01-01"), montant: centimes(1300) }] };
  assert.deepEqual(effetReglage(d, { ...d, ...plus }, "t"), { etat: "refuse", annees: [2026] }); assert.deepEqual(effetReglage(d, { ...d, ...sept }, "t"), { etat: "libre" });
  const f = effetReglage(o, { ...o, ...plus }, "t"); assert.ok(f.etat === "a-confirmer"); assert.deepEqual(f.mois, [{ annee: 2026, mois: 12 }]); assert.ok(f.apres.abattement > f.avant.abattement); assert.equal(reglerAnnee(rouvrirAnnee(r.annee, "t"), { regleSmic: "janvier" }, "t").regleSmic, "janvier");
  assert.deepEqual(effetReglage(geler({ ...o, mois: [rempli(2026, 12, ctx)] }), geler({ ...o, ...plus, mois: [rempli(2026, 12, ctx)] }), "t"), { etat: "libre" }, "un mois ouvert change sans confirmation");
  const accueil = (x: Contexte, m = l) => donneesAccueil(m, x, B, [{ annee: 2026, mois: 1, face: "recto" }]), ici = accueil(ctx); assert.equal(ici.anneeADeclarer, 2026); assert.deepEqual(ici.points[0], { type: "fiche-manquante", annee: 2026, mois: 1, faces: ["verso"] }); assert.equal(ici.points.length, 12); assert.equal(ici.resume.provisoire, false);
  const fini = accueil(d); assert.equal(fini.anneeADeclarer, null); assert.deepEqual(fini.points, []); assert.equal(fini.resume.annee, 2027);
  const reste = accueil(ctx, [...l.slice(0, 10), rempli(2026, 11, ctx), rempli(2026, 12, ctx)]); assert.deepEqual(reste.moisAFinir.map((m) => m.mois), [11, 12]); assert.deepEqual(reste.points[0], { type: "mois-a-finir", annee: 2026, mois: 12 }); assert.equal(reste.resume.clotures.length, 10); assert.equal(accueil(ctx, l.slice(0, 11)).anneeADeclarer, null, "11 mois ne suffisent pas"); assert.equal(accueil(deux({}, "2026-12-31")).anneeADeclarer, null, "année pas encore finie");
  assert.equal(pointsACompleter({ ...rempli(2026, 3, ctx), jours: [jour("2026-03-31", [present("c1", c("08:00", ""))])] }, [], D("2026-03-31")).length, 0, "le jour même n'est pas en retard");
});

// --- Défauts trouvés au contrôle
const douze = (x: (m: number) => Partial<Mois> = () => ({}), an = 2026): Mois[] => Array.from({ length: 12 }, (_, i) => mois(an, i + 1, { cloture: true, presencesValidees: true, netImposable: centimes(150000), indemnites: centimes(0), jours: [jour(`${an}-${String(i + 1).padStart(2, "0")}-09`, [present("c1", c("08:00", "17:00"))])], ...x(i + 1) }));
test("déclarer : horaires à revoir, salaire non saisi et SMIC douteux bloquent, avec les mois concernés", () => {
  const ctx = deux(), manque = (l: Mois[], a = annee(2026), b = B) => { const r = declarerAnnee(l, a, ctx, b); return r.etat === "refuse" ? r.manque : []; };
  assert.deepEqual(manque(douze()), []);
  const trou = douze((m) => (m === 2 ? { jours: [jour("2026-02-09", [present("c1", c("08:00", ""))])] } : m === 3 ? { jours: [jour("2026-03-09", [present("c1", c("08:00", "12:00"), c("11:00", "17:00"))])] } : m === 5 ? { netImposable: null } : m === 6 ? { indemnites: null } : {}));
  assert.deepEqual(manque(trou), [{ type: "horaires-incomplets", mois: [2, 3] }, { type: "salaire-a-saisir", mois: [5, 6] }]); assert.equal(declaration(bilanAnnee(trou, annee(2026), ctx, B))?.provisoire, true);
  const l28 = douze(() => ({}), 2028); assert.deepEqual(manque(l28, annee(2028)), [{ type: "smic-a-verifier" }]); const b28 = bilanAnnee(l28, annee(2028), ctx, B); assert.equal(b28.smicAVerifier, true); assert.equal(b28.abattement, 12 * 3753, "le dernier SMIC connu sert encore");
  assert.deepEqual(manque(l28, annee(2028), bareme([{ du: D("2028-01-01"), montant: centimes(1251) }])), []); assert.deepEqual(manque(l28, annee(2028, { smicImpose: centimes(1300) })), []); assert.equal(bilanAnnee([], annee(2025), ctx, B).smicAVerifier, false, "2025 : inchangé mais connu");
  assert.deepEqual(manque(douze(() => ({}), 2022), annee(2022)), [{ type: "smic-manquant" }]);
});
test("année déclarée : ses montants font foi, un recalcul différent est signalé", () => {
  const ctx = deux(), l = geler(douze()), r = declarerAnnee(l, annee(2026), ctx, B); assert.ok(r.etat === "declaree"); const b = bilanAnnee(l, annee(2026), ctx, B), m = { recu: b.recu, abattement: b.abattement, resteImposable: b.resteImposable };
  assert.deepEqual(r.annee.montantsDeclares, m); assert.equal(bilanAnnee(l, r.annee, ctx, B).recalcul, null);
  const plus = bareme([{ du: D("2026-01-01"), montant: centimes(1300) }]), n = bilanAnnee(l, r.annee, ctx, plus); assert.deepEqual({ recu: n.recu, abattement: n.abattement, resteImposable: n.resteImposable }, m); assert.deepEqual(n.recalcul, totaliser(n.mois.map((x) => x.bilan))); assert.ok((n.recalcul?.abattement ?? 0) > m.abattement);
  assert.equal(declaration(n)?.avec.abattement, Math.round(m.abattement / 100)); assert.equal(declaration(bilanAnnee(l.slice(1), r.annee, ctx, B))?.provisoire, false); assert.equal(rouvrirAnnee(r.annee, "t").montantsDeclares, null);
});
test("jour confirmé : un report d'horaires n'y touche pas, une journée habituelle remise ne l'est plus", () => {
  const e = enfant("c1"), ctx = deux(), m = rempli(2026, 3, ctx); assert.ok(m.jours.every((j) => !j.confirme));
  const pointe = geler({ ...m, jours: m.jours.map((j) => (j.date === "2026-03-10" ? { ...j, confirme: true } : j)) }), apres = changerHoraires(e, D("2026-03-01"), semaine("09:00", "12:00"), "t"), [n] = reporterEnfant([pointe], deux({ enfants: [apres, enfant("c2")] }), e); assert.ok(n);
  assert.deepEqual(jourDu(n, D("2026-03-10")), jourDu(pointe, D("2026-03-10"))); assert.deepEqual(jourDu(n, D("2026-03-11"))?.presences[0], present("c1", c("09:00", "12:00")));
  assert.equal(jourDu(changerHeure(pointe, ctx, D("2026-03-10"), lea, 0, "depart", H("16:00")), D("2026-03-10"))?.confirme, true); assert.equal(jourDu(journeeHabituelle(pointe, ctx, D("2026-03-10")), D("2026-03-10"))?.confirme, false);
});
test("absence d'enfant ou relais sur un mois pas encore prérempli : le mois est prérempli, rien n'est oublié ; relais jamais en double", () => {
  const ctx = deux(), mai = rempli(2026, 5, ctx), e = poserAbsenceEnfant([mai], ctx, { enfant: ID("c1"), du: D("2026-05-28"), au: D("2026-06-05"), motif: "malade" }); assert.ok(e.etat === "posee"); assert.equal(e.jours, 7); assert.deepEqual(e.mois.map((m) => m.mois), [5, 6]);
  assert.deepEqual(jourDu(e.mois[1]!, D("2026-06-05"))?.presences[0], { qui: lea, absent: true, motif: "malade" }); assert.equal(etatJour(e.mois[1]!, D("2026-06-08"), ctx).etat, "habituel");
  assert.deepEqual(poserAbsenceEnfant([mai], ctx, { enfant: ID("zz"), du: D("2026-05-28"), au: D("2026-06-05"), motif: "malade" }), { etat: "refuse", raison: "aucun-jour-concerne" });
  const x = { prenom: "Nino", du: D("2026-05-11"), au: D("2026-05-12"), creneau: c("09:00", "17:00") }, un = poserRelais([mai], ctx, x); assert.ok(un.etat === "pose"); assert.deepEqual(poserRelais(un.mois, ctx, { ...x, prenom: " nino" }), { etat: "refuse", raison: "deja-note" });
  const suite = poserRelais(un.mois, ctx, { ...x, au: D("2026-05-13") }); assert.ok(suite.etat === "pose"); assert.deepEqual([suite.jours, suite.dejaNotes, suite.exclus], [1, 2, 0]); assert.equal(jourDu(suite.mois[0]!, D("2026-05-11"))?.presences.length, 3);
  const vide = poserRelais([], contexte(), x); assert.ok(vide.etat === "pose", "même sans autre enfant"); assert.equal(vide.mois[0]?.jours.length, 2);
  const reunion = ajouterReunion(mai, ctx, D("2026-05-11"), c("18:00", "19:00")), garde = poserRelais([reunion], ctx, x); assert.ok(garde.etat === "pose"); assert.equal(jourDu(garde.mois[0]!, D("2026-05-11"))?.reunions.length, 1);
});
test("enfant supprimé : refusé s'il a des présences ; ses présences passées ne disparaissent jamais", () => {
  const e = enfant("c1"), ctx = deux(), mai = rempli(2026, 5, ctx); refuse("enfant-avec-presences", () => supprimerEnfant(e, [mai], "t"));
  const s = supprimerEnfant(e, [mois(2026, 5)], "t"); assert.equal(s.supprimeLe, "t"); const apres = deux({ enfants: [s, enfant("c2")] }); assert.deepEqual(reporterEnfant([mai], apres, e), []); assert.deepEqual(reporterEnfant([mai], deux({ enfants: [{ ...s, dernierJour: D("2026-05-05") }, enfant("c2")] }), e), []); assert.equal(bilanMois(mai, annee(2026), apres.enfants, B).abattement, bilanMois(mai, annee(2026), ctx.enfants, B).abattement);
  assert.equal(jourDu(preremplir(mois(2026, 6), apres), D("2026-06-02"))?.presences.length, 1, "n'est plus prérempli");
  // Enfant ajouté par erreur : ses dates retirent les jours préremplis, puis il peut être supprimé.
  const jamais = changerDates(e, null, D("2026-04-30"), "t"), [n] = reporterEnfant([mai], deux({ enfants: [jamais, enfant("c2")] }), e); assert.ok(n); assert.equal(supprimerEnfant(jamais, [n], "t").supprimeLe, "t");
});
test("jour sans accueil : heure, réunion, enfant ou relais refusés ; un jour férié travaillé est possible", () => {
  const ctx = deux(), j = D("2026-05-12"), m = geler(noterSansAccueil(rempli(2026, 5, ctx), ctx, j, "conges")), f = D("2026-05-14");
  for (const g of [() => ajouterReunion(m, ctx, j, c("18:00", "20:00")), () => changerHeure(m, ctx, j, lea, 0, "arrivee", H("09:00")), () => ajouterRelais(m, ctx, j, "Nino"), () => ajouterEnfant(m, ctx, j, ID("c1")), () => noterAbsent(m, ctx, j, lea, "malade")]) refuse("jour-sans-accueil", g);
  assert.equal(jourDu(journeeHabituelle(m, ctx, j), j)?.presences.length, 2); assert.equal(jourDu(ajouterReunion(m, ctx, f, c("18:00", "20:00")), f)?.reunions.length, 1); assert.deepEqual(jourDu(ajouterEnfant(m, ctx, f, ID("c1")), f)?.presences, [present("c1", c("08:00", "17:00"))]);
});
test("ajouter un enfant : explicite, à sa place, une seule fois", () => {
  const ctx = deux(), j = D("2026-05-12"), m = rempli(2026, 5, ctx), sans = geler(retirerPresence(m, ctx, j, lea)); refuse("introuvable", () => changerHeure(sans, ctx, j, lea, 0, "arrivee", H("09:00"))); refuse("introuvable", () => noterAbsent(sans, ctx, j, lea, "autre")); refuse("deja-note", () => ajouterEnfant(m, ctx, j, ID("c1")));
  assert.deepEqual(ajouterEnfant(sans, ctx, j, ID("c1")).jours, m.jours); assert.deepEqual(jourDu(ajouterEnfant(sans, ctx, j, ID("c1"), [c("10:00", "")]), j)?.presences[0], present("c1", c("10:00", ""))); assert.deepEqual(jourDu(ajouterEnfant(m, ctx, D("2026-05-16"), ID("c1")), D("2026-05-16"))?.presences, [present("c1", c("", ""))]);
});
test("poser une absence annonce les saisies à la main qu'elle efface", () => {
  const ctx = deux(), dates = (m: Mois) => { const p = poserAbsence([m], ctx, absence("a", "2026-05-11", "2026-05-15")); assert.ok(p.etat === "posee"); return p.saisiesEffacees; }, m = rempli(2026, 5, ctx); assert.deepEqual(dates(m), []);
  let x = changerHeure(m, ctx, D("2026-05-11"), lea, 0, "depart", H("12:34")); x = ajouterReunion(x, ctx, D("2026-05-12"), c("18:00", "19:00")); x = { ...x, jours: x.jours.map((j) => (j.date === "2026-05-13" ? { ...j, confirme: true } : j)) }; assert.deepEqual(dates(geler(x)), ["2026-05-11", "2026-05-12", "2026-05-13"]);
});
test("retirer le seul enfant attendu : « personne ce jour-là » est noté et ne bloque pas la clôture", () => {
  const ctx = deux({ enfants: [enfant("c1")] }), j = D("2026-05-12"), m = geler(retirerPresence(pret(2026, 5, ctx), ctx, j, lea)); assert.deepEqual(jourDu(m, j), jour("2026-05-12")); assert.deepEqual(pointsACompleter(m, ctx.enfants, null), []); assert.equal(etatJour(m, j, ctx).etat, "modifie");
  const v = validerPresences(m, ctx); assert.ok(v.etat === "validees"); assert.equal(cloturer(v.mois, ctx).etat, "cloture"); assert.equal(bilanMois(m, annee(2026), ctx.enfants, B).joursAccueil, 16); assert.deepEqual(ajouterEnfant(m, ctx, j, ID("c1")).jours, pret(2026, 5, ctx).jours);
});
test("heures sup. d'un mois clôturé avant sa fin : les derniers jours comptent", () => {
  const ctx = deux({}, "2026-05-28"), m = { ...changerHeure(rempli(2026, 5, ctx), ctx, D("2026-05-29"), lea, 0, "depart", H("20:00")) }; assert.equal(bilanAnnee([{ ...m, cloture: true }], annee(2026), ctx, B).heuresSupMinutes, 120); assert.equal(bilanAnnee([m], annee(2026), ctx, B).heuresSupMinutes, 0);
});
test("verrous : chaque action refuse un mois clôturé ou une année déclarée", () => {
  const ctx = deux(), decl = deux({ annees: [annee(2026, { declaree: true })] }), c3 = clos(2026, 3, ctx), m3 = pret(2026, 3, ctx), lundi = D("2026-03-09");
  for (const [m, x, code] of [[c3, ctx, "mois-cloture"], [m3, decl, "annee-declaree"]] as const) {
    assert.deepEqual(relireSemaine(m, x, lundi), { etat: "refuse", raison: code }); assert.deepEqual(manquePourCloturer(m, x), [{ type: code }]); assert.deepEqual(cloturer(m, x), { etat: "refuse", manque: [{ type: code }] }); assert.deepEqual(validerPresences(m, x), { etat: "refuse", manque: [{ type: code }] });
    refuse(code, () => preremplir({ ...m, jours: [] }, x)); refuse(code, () => saisirSalaire(m, x, { indemnites: centimes(1) }));
  }
  const p = poserAbsence([rempli(2026, 3, ctx), rempli(2026, 4, ctx)], ctx, absence("a", "2026-03-30", "2026-04-02")); assert.ok(p.etat === "posee"); const l = [{ ...p.mois[0]!, cloture: true }, p.mois[1]!], ctx2 = deux({ absences: [p.absence] });
  const r = retirerAbsences(l, ctx2, p.dates, () => ID("x")); assert.deepEqual(r.gardees, ["2026-03-30", "2026-03-31"]); assert.deepEqual(r.mois.map((m) => m.mois), [4]); assert.deepEqual(r.absences.map((a) => [a.du, a.au]), [["2026-03-30", "2026-03-31"]]);
  assert.deepEqual(absencesDeLAnnee(l, ctx2, 2026).map((a) => [a.dates.length, a.verrouillee]), [[4, false]], "à cheval : encore modifiable en partie");
});
test("relecture : une semaine déjà relue mais redevenue incomplète empêche la validation", () => {
  const ctx = deux(), m = rempli(2026, 3, ctx), lundis = semainesDuMois(m).map((s) => s.lundi), presque = geler({ ...m, jours: m.jours.slice(1), semainesRelues: lundis.slice(0, -1) }), r = relireSemaine(presque, ctx, lundis[lundis.length - 1]!); assert.ok(r.etat === "relue"); assert.equal(r.prochaine, null); assert.equal(r.mois.presencesValidees, false);
});
test("éléments supprimés ignorés ; absences qui se recouvrent ; jour sans accueil contenant des restes", () => {
  const ctx = deux({ absences: [absence("a", "2026-03-02", "2026-03-06"), absence("b", "2026-03-04", "2026-03-04", "formation"), { ...absence("c", "2026-03-10", "2026-03-10"), supprimeLe: "t" }] }), m = rempli(2026, 3, ctx); assert.deepEqual(["2026-03-03", "2026-03-04", "2026-03-10"].map((d) => jourDu(m, D(d))?.sansAccueil), ["conges", "formation", null]);
  assert.equal(jourDu(rempli(2026, 3, deux({ absences: [...ctx.absences].reverse() })), D("2026-03-04"))?.sansAccueil, "formation"); assert.equal(reglagesAnnee([annee(2026, { declaree: true, smicImpose: centimes(1), supprimeLe: "t" })], 2026, "t").smicImpose, null);
  const reste = jour("2026-03-04", [present("c1", c("08:00", "17:00"))], { sansAccueil: "conges" }), b = bilanMois(mois(2026, 3, { jours: [reste] }), annee(2026), ctx.enfants, B); assert.equal(abattementJour(reste, annee(2026), ctx.enfants, B), 0); assert.equal(b.abattement, 0); assert.equal(b.joursAccueil, 0);
});
test("comparaison à égalité : avec l'abattement ; un changement de repas seul demande aussi confirmation", () => {
  // 36,06 € d'indemnités et 36,06 € d'abattement : le même reste imposable des deux façons.
  const l = [mois(2026, 1, { cloture: true, netImposable: centimes(100000), indemnites: centimes(3606), jours: [jour("2026-01-05", [present("c1", c("08:00", "17:00"))])] })], ctx = deux(), d = declaration(bilanAnnee(l, annee(2026), ctx, B)); assert.equal(d?.choix, "avec"); assert.equal(bilanAnnee(l, annee(2026), ctx, B).resteImposable, 100000);
  const avant = { ...ctx, mois: l }, apres = { ...avant, enfants: [enfant("c1", { repasFournis: [{ du: D("2026-01-01"), au: null }] })] }; assert.deepEqual(effetReglage(avant, apres, "t"), { etat: "a-confirmer", mois: [{ annee: 2026, mois: 1 }], avant: { abattement: 3606, repas: 0 }, apres: { abattement: 3606, repas: 550 } });
});

test("une réunion ne fait pas passer un jour oublié pour complet ; une absence d'enfant signale les horaires saisis à la main", async () => {
  const { dossierExemple } = await import("../src/exemple/exemple.ts"), { ajouterReunion, changerHeure } = await import("../src/core/jour.ts"), { poserAbsenceEnfant } = await import("../src/core/absences.ts"), { ModificationRefusee } = await import("../src/core/contexte.ts"), { joursOuvres } = await import("../src/core/calendrier.ts");
  const jour = "2027-01-05" as import("../src/core/types.ts").DateIso, d = dossierExemple(jour), ctx = { ...d, aujourdhui: jour, maintenant: "2027-01-05T10:00:00.000Z" }, m = d.mois.find((x) => x.annee === 2026 && x.mois === 12)!;
  const oublie = joursOuvres("2026-12-01" as typeof jour, "2026-12-24" as typeof jour).find((x) => !m.jours.some((j) => j.date === x))!, c = { arrivee: 1140, depart: 1200 } as never;
  assert.throws(() => ajouterReunion(m, ctx, oublie, c), (e) => e instanceof ModificationRefusee && e.code === "jour-a-noter");
  assert.equal(ajouterReunion(m, ctx, "2026-12-05" as typeof jour, c).jours.some((j) => j.date === "2026-12-05"), true, "un samedi reste possible");
  const tom = d.enfants[1]!, libre = m.jours.find((j) => j.date > "2026-12-20" && j.presences.length)!.date, n = changerHeure(m, ctx, libre, { type: "enfant", enfant: tom.id }, 0, "arrivee", 500 as never);
  const poser = (x: typeof m) => { const r = poserAbsenceEnfant([x], ctx, { enfant: tom.id, du: libre, au: libre, motif: "malade" }); assert.equal(r.etat, "posee"); return r.etat === "posee" ? r.saisiesEffacees : []; };
  assert.deepEqual(poser(m), []); assert.deepEqual(poser(n), [libre]);
});

test("congés : le nombre de jours annoncé, relu et prérempli est le même, un jour sans enfant attendu compris", async () => {
  const { dossierExemple } = await import("../src/exemple/exemple.ts"), { poserAbsence, absencesDeLAnnee } = await import("../src/core/absences.ts"), { preremplir } = await import("../src/core/mois.ts"), { moisVide } = await import("../src/core/contexte.ts");
  type Date_ = import("../src/core/types.ts").DateIso; const jour = "2027-01-05" as Date_, d = dossierExemple(jour), enfants = [d.enfants[0]!], ctx = { ...d, enfants, absences: [], aujourdhui: jour, maintenant: "2027-01-05T10:00:00.000Z" }; // Léa, jamais le mercredi
  const m = preremplir(moisVide(2027, 3, ctx.maintenant), ctx), a = { id: "a" as never, du: "2027-03-08" as Date_, au: "2027-03-19" as Date_, motif: "conges" as const, modifieLe: "", supprimeLe: null };
  for (const mois of [[], [m]]) { const p = poserAbsence(mois, ctx, a); assert.ok(p.etat === "posee"); assert.equal(p.dates.length, 10); const l = absencesDeLAnnee(p.mois.length ? p.mois : mois, { ...ctx, absences: [p.absence] }, 2027); assert.deepEqual(l.map((x) => x.dates.length), [10]); }
  assert.equal(preremplir(moisVide(2027, 3, ctx.maintenant), { ...ctx, absences: [a] }).jours.filter((j) => j.sansAccueil === "conges").length, 10);
});
