import { test } from "node:test";
import assert from "node:assert/strict";
import { abattementEnfant, duree } from "../src/core/abattement.ts";
import { heuresSup } from "../src/core/heures-sup.ts";
import { bareme, SMIC, smicLe } from "../src/core/smic.ts";
import { centimes, lireDate, lireHeure, type DateIso, type Minutes } from "../src/core/types.ts";
import type { Creneau, Jour } from "../src/core/modele.ts";
import { ancien, hasard } from "./ancien.ts";

const { ABMAT, CONFIG } = ancien();
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const c = (a: number | null, b: number | null): Creneau => ({ arrivee: a as Minutes | null, depart: b as Minutes | null });

test("abattement : chaque durée et chaque SMIC comparés à l'ancien outil", () => {
  const ecarts: string[] = []; let n = 0;
  for (const s of SMIC) for (let min = 1; min <= 900; min++) {
    const forfait = CONFIG.computeForfaitJourFromSmic(s.montant / 100, 3), vieux = Math.round(ABMAT.calc.computeChildDay({ slots: [{ in: "06:00", out: hm(360 + min) }] }, forfait).abatt * 100), neuf = abattementEnfant(min, s.montant);
    n++; if (vieux !== neuf) ecarts.push(`${s.montant} c, ${min} min : ancien ${vieux}, nouveau ${neuf}`);
  }
  assert.equal(n, SMIC.length * 900);
  // Seul écart : 3693 c × 80 / 480 = 615,5 c exactement. L'ancien calcul à virgule donne 615, le bon arrondi est 616.
  // Sans effet sur la reprise : l'ancien outil n'utilise que le SMIC de janvier, jamais celui de juin 2026.
  assert.deepEqual(ecarts, ["1231 c, 80 min : ancien 615, nouveau 616"]);
});

test("heures supplémentaires : identiques sur 20 000 journées tirées au hasard", () => {
  const r = hasard(7), h = () => Math.floor(300 + r() * 1000);
  for (let i = 0; i < 20000; i++) {
    const slot = () => { const a = h(), b = r() < .04 ? a - 5 : a + 1 + Math.floor(r() * 500); return [a, r() < .03 ? null : Math.min(1439, b)] as const; };
    const kids = Array.from({ length: Math.floor(r() * 5) }, () => (r() < .1 ? null : Array.from({ length: r() < .15 ? 2 : 1 }, slot))), meets = Array.from({ length: r() < .25 ? 1 + Math.floor(r() * 2) : 0 }, slot);
    const t = (x: readonly [number, number | null]) => ({ in: hm(x[0]), out: x[1] === null ? "" : hm(x[1]) });
    const v = ABMAT.overtime.computeDay({ off: false, children: Object.fromEntries(kids.map((k, j) => [`c${j + 1}`, k ? { absent: false, slots: k.map(t) } : { absent: true, slots: [] }])), meetings: meets.map(t) });
    const jour: Jour = { date: "2026-01-05" as DateIso, sansAccueil: null, confirme: false, reunions: meets.map((x) => c(x[0], x[1])), presences: kids.map((k, j) => { const qui = { type: "relais", prenom: String(j), ancienId: null } as const; return k ? { qui, absent: false, creneaux: k.map((x) => c(x[0], x[1])) } : { qui, absent: true, motif: "inconnu" }; }) };
    const n = heuresSup(jour);
    if (v.status === "ok") assert.deepEqual(n, { etat: "ok", totalMinutes: v.totalMin, duesMinutes: v.dueMin }, JSON.stringify(jour));
    else assert.equal(n.etat, v.status === "invalid" ? "incomplet" : "aucune");
  }
});

test("un horaire incomplet n'est jamais calculé en silence", () => {
  assert.equal(duree([c(480, null)]).etat, "incomplet"); assert.equal(duree([c(480, 1020), c(1100, 1090)]).etat, "incomplet"); assert.equal(duree([]).etat, "vide");
});
test("salaire majoré : 4 fois le SMIC", () => { assert.equal(abattementEnfant(480, centimes(1251), 4), 5004); assert.equal(abattementEnfant(420, centimes(1251), 4), 4379); });
test("SMIC : la bonne valeur la veille et le jour du changement, rien avant 2023", () => {
  assert.equal(smicLe("2026-05-31" as DateIso, bareme([])), 1202); assert.equal(smicLe("2026-06-01" as DateIso, bareme([])), 1231); assert.equal(smicLe("2026-12-01" as DateIso, bareme([])), 1251); assert.equal(smicLe("2022-12-31" as DateIso, bareme([])), null);
});
test("dates et heures impossibles refusées", () => { assert.equal(lireDate("2026-02-30"), null); assert.equal(lireDate("2028-02-29"), "2028-02-29"); assert.equal(lireHeure("24:00"), null); assert.equal(lireHeure("8h30"), null); });
test("un montant à virgule n'entre pas dans les calculs", () => { assert.throws(() => centimes(12.5)); });
