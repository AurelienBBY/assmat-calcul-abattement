/** Valider un mois avant sa fin : possible dès qu'il ne reste plus d'accueil. */
import { test } from "node:test";
import assert from "node:assert/strict";

import { donneesAccueil } from "../src/core/accueil.ts";
import { bilanMois } from "../src/core/bilan.ts";
import { reglagesAnnee, type Contexte } from "../src/core/contexte.ts";
import { noterAbsent, noterSansAccueil } from "../src/core/jour.ts";
import type { Mois } from "../src/core/modele.ts";
import { accueilsRestants, cloturer, etatSemaines, manquePourCloturer, preremplir, relireSemaine, saisirSalaire, aFinirEnAvance, validerPresences } from "../src/core/mois.ts";
import { bareme } from "../src/core/smic.ts";
import { centimes } from "../src/core/types.ts";
import { contexte, D, enfant, ID, mois } from "./maquette.ts";

const au = (d: string): Contexte => contexte({ enfants: [enfant("c1"), enfant("c2")] }, d);
const conges = (m: Mois, ctx: Contexte, jours: readonly string[]): Mois => jours.reduce((x, d) => noterSansAccueil(x, ctx, D(d), "conges"), m);
const FIN = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"];
const types = (m: Mois, ctx: Contexte): string[] => manquePourCloturer(m, ctx).map((x) => x.type);

test("congés jusqu'au 31 : validé et clôturé le 26, même abattement que le 31", () => {
  const ctx = au("2026-12-26"), plein = preremplir(mois(2026, 12), ctx);
  assert.deepEqual(accueilsRestants(plein, ctx), FIN); assert.ok(types(plein, ctx).includes("mois-en-cours")); assert.equal(validerPresences(plein, ctx).etat, "refuse");
  const m = conges(plein, ctx, FIN), v = validerPresences(m, ctx); assert.ok(v.etat === "validees");
  const s = saisirSalaire(v.mois, ctx, { netImposable: centimes(120000), indemnites: centimes(5000) }), clos = cloturer(s, ctx); assert.ok(clos.etat === "cloture");
  const apres = au("2027-01-04"), b = (x: Mois, k: Contexte) => bilanMois(x, reglagesAnnee(k.annees, 2026, k.maintenant), k.enfants, bareme([])).abattement;
  assert.equal(b(clos.mois, ctx), b(clos.mois, apres)); assert.deepEqual(types({ ...clos.mois, cloture: false }, apres), []);
});
test("un seul accueil encore prévu : pas encore", () => {
  const ctx = au("2026-12-22"), m = conges(preremplir(mois(2026, 12), ctx), ctx, ["2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-31"]);
  assert.deepEqual(accueilsRestants(m, ctx), ["2026-12-30"]); assert.ok(types(m, ctx).includes("mois-en-cours")); assert.equal(aFinirEnAvance(m, ctx), false);
  // Le jour du dernier accueil : validable, mais pas encore proposé à l'accueil.
  const le30 = { ...ctx, aujourdhui: D("2026-12-30") }; assert.equal(aFinirEnAvance(m, le30), false); assert.equal(validerPresences(m, le30).etat, "validees");
  const libre = conges(m, ctx, ["2026-12-30"]); assert.equal(aFinirEnAvance(libre, { ...ctx, aujourdhui: D("2026-12-23") }), true); assert.equal(validerPresences(libre, ctx).etat, "validees");
});
test("tous les enfants notés absents compte comme fini, un seul ne suffit pas", () => {
  const ctx = au("2026-12-22"); let m = conges(preremplir(mois(2026, 12), ctx), ctx, ["2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-31"]);
  m = noterAbsent(m, ctx, D("2026-12-30"), { type: "enfant", enfant: ID("c1") }, "malade"); assert.deepEqual(accueilsRestants(m, ctx), ["2026-12-30"]);
  m = noterAbsent(m, ctx, D("2026-12-30"), { type: "enfant", enfant: ID("c2") }, "conges"); assert.deepEqual(accueilsRestants(m, ctx), []); assert.equal(validerPresences(m, ctx).etat, "validees");
});
test("un mois pas commencé n'est jamais validable, même tout en congés", () => {
  const ctx = au("2026-11-20"), plein = preremplir(mois(2026, 12), ctx), m = conges(plein, ctx, plein.jours.map((j) => j.date));
  assert.deepEqual(accueilsRestants(m, ctx), []); assert.ok(types(m, ctx).includes("mois-en-cours")); assert.equal(aFinirEnAvance(m, ctx), false); assert.ok(etatSemaines(m, ctx).every((s) => s.aVenir));
});
test("semaine par semaine, jusqu'au bout ; l'accueil le propose, puis se tait une fois validé", () => {
  const ctx = au("2026-12-26"); let m = conges(preremplir(mois(2026, 12), ctx), ctx, FIN);
  const taches = (x: Mois) => donneesAccueil([x], ctx, bareme([]), []).moisAFinir.filter((t) => t.mois === 12 && t.annee === 2026).length;
  assert.equal(taches(m), 1);
  for (const s of etatSemaines(m, ctx)) { const r = relireSemaine(m, ctx, s.lundi); assert.ok(r.etat === "relue", s.lundi); m = r.mois; }
  assert.equal(m.presencesValidees, true); assert.equal(taches(m), 0);
});
test("changer un jour de congés validé retire la validation", () => {
  const ctx = au("2026-12-26"), v = validerPresences(conges(preremplir(mois(2026, 12), ctx), ctx, FIN), ctx); assert.ok(v.etat === "validees");
  assert.equal(noterSansAccueil(v.mois, ctx, D("2026-12-30"), "arret").presencesValidees, false);
});
test("enfant sans horaires habituels, ou relais seul : le 10 décembre, rien n'est proposé ; en fin de mois, oui", () => {
  const libre = (d: string): Contexte => contexte({ enfants: [enfant("c1", { horaires: [] })] }, d), jour9 = (m: Mois): Mois => ({ ...m, jours: [{ date: D("2026-12-09"), sansAccueil: null, confirme: false, presences: [{ qui: { type: "enfant", enfant: ID("c1") }, absent: false, creneaux: [] }], reunions: [] }] });
  const m = jour9(mois(2026, 12)); assert.equal(aFinirEnAvance(m, libre("2026-12-10")), false); assert.equal(aFinirEnAvance(m, contexte({ enfants: [] }, "2026-12-10")), false);
  assert.equal(aFinirEnAvance(mois(2026, 1, { jours: m.jours }), libre("2026-01-31")), true);
});
test("validé et salaire saisi avant la fin du mois : l'accueil propose de clôturer", () => {
  const ctx = au("2026-12-26"), v = validerPresences(conges(preremplir(mois(2026, 12), ctx), ctx, FIN), ctx); assert.ok(v.etat === "validees"); assert.equal(aFinirEnAvance(v.mois, ctx), false);
  const s = saisirSalaire(v.mois, ctx, { netImposable: centimes(120000), indemnites: centimes(0) }); assert.equal(aFinirEnAvance(s, ctx), true);
  const c = cloturer(s, ctx); assert.ok(c.etat === "cloture"); assert.equal(aFinirEnAvance(c.mois, ctx), false);
});
