import assert from "node:assert/strict";
import { test } from "node:test";
import type { Jour, Mois } from "../../../core/modele.ts";
import { lireDate, lireHeure, type DateIso, type Id, type Minutes } from "../../../core/types.ts";
import { DEPART, lireReglages, longuesJournees } from "../calcul.ts";

const h = (t: string): Minutes => lireHeure(t.padStart(5, "0")) as Minutes;
const jour = (date: string, arrivee: string, depart: string | null): Jour => ({
  date: lireDate(date) as DateIso, sansAccueil: null, confirme: false, reunions: [],
  presences: [{ qui: { type: "enfant", enfant: "e1" as Id }, absent: false, creneaux: [{ arrivee: h(arrivee), depart: depart === null ? null : h(depart) }] }]
});
const mois = (jours: readonly Jour[]): Mois => ({ annee: 2026, mois: 12, jours, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, modifieLe: "2026-12-31T10:00:00Z", supprimeLe: null });

test("l'exemple de la page du module est juste", () => {
  assert.equal(longuesJournees(mois([jour("2026-12-01", "8:00", "17:30")]), DEPART).length, 1);
});
test("journée courte ou incomplète : pas comptée", () => {
  assert.equal(longuesJournees(mois([jour("2026-12-01", "8:00", "16:59"), jour("2026-12-02", "8:00", null)]), DEPART).length, 0);
});
test("réglages abîmés : ceux de départ", () => {
  for (const x of [null, "9", [], { heures: "9" }, { heures: 99 }]) assert.deepEqual(lireReglages(x), DEPART);
});
