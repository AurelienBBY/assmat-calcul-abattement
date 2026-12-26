import { test } from "node:test";
import assert from "node:assert/strict";
import { centimes, type DateIso, type Minutes } from "../src/core/types.ts";
import { dateComplete, dateLongue, de, duree, heure, lireHeureSaisie, lireMontant, majuscule, moisAnnee, montant, montantNu, nomMois, nomMoisCourt, pluriel } from "../src/ui/formats.ts";

const lisible = (t: string) => t.replace(/[\u00a0\u202f]/g, " ");
const lu = <T>(l: { etat: string; valeur?: T }) => (l.etat === "ok" ? l.valeur : l.etat);

test("montants affichés", () => {
  const cas: [number, string][] = [[0, "0,00 €"], [5, "0,05 €"], [100, "1,00 €"], [185040, "1 850,40 €"], [123456789, "1 234 567,89 €"], [-1205, "−12,05 €"], [99999, "999,99 €"], [100000, "1 000,00 €"]];
  for (const [n, t] of cas) assert.equal(lisible(montant(centimes(n))), t);
});
test("montants lus", () => {
  const cas: [string, number | string][] = [
    ["1 850,40", 185040], ["1850,40", 185040], ["1850.40", 185040], ["1850,4", 185040], ["1850", 185000], ["1\u202f850,40\u00a0€", 185040], ["1.850,40", 185040], ["1.234.567,80", 123456780],
    ["0", 0], ["0,05", 5], ["19,99", 1999], ["1 euro", 100], ["  12,5 € ", 1250], ["€ 12,50", 1250], ["1850,", 185000], [",50", 50], ["1 234 567,80", 123456780], ["", "vide"], ["   ", "vide"],
    ["1.850", "incompris"], ["1,850.40", "incompris"], ["12,345", "incompris"], ["-5", "incompris"], ["abc", "incompris"], ["1,2,3", "incompris"], ["12 €50", "incompris"], ["€", "incompris"], ["1e3", "incompris"], ["12,5 0", "incompris"], ["45 50", "incompris"], ["1850 40", "incompris"], ["1 8 5", "incompris"], ["1 8500", "incompris"], ["1234 567", "incompris"], [",", "incompris"], ["€ 5 €", "incompris"], ["1234567890", "incompris"], ["٣", "incompris"],
  ];
  for (const [t, v] of cas) assert.equal(lu(lireMontant(t)), v, `« ${t} »`);
});
test("tout montant affiché se relit au centime", () => {
  for (let n = 0; n < 3_000_000; n += 997) assert.equal(lu(lireMontant(montant(centimes(n)))), n);
});
test("heures lues", () => {
  const cas: [string, number | string][] = [
    ["8h30", 510], ["830", 510], ["0830", 510], ["8:30", 510], ["8.30", 510], ["8,30", 510], ["8 h 30", 510], ["8H30", 510], ["8", 480], ["8h", 480], ["08", 480], ["17", 1020], ["1745", 1065], ["0", 0], ["23h59", 1439], ["8h30min", 510], ["8 h 30 min", 510], ["", "vide"], [" ", "vide"],
    ["24h", "incompris"], ["8h60", "incompris"], ["2400", "incompris"], ["8h5", "incompris"], ["860", "incompris"], ["12345", "incompris"], ["midi", "incompris"], ["-8", "incompris"], ["8h30h", "incompris"], ["8min", "incompris"], ["8hmin", "incompris"], ["830min", "incompris"], ["h30", "incompris"],
  ];
  for (const [t, v] of cas) assert.equal(lu(lireHeureSaisie(t)), v, `« ${t} »`);
  for (let m = 0; m < 1440; m++) assert.equal(lu(lireHeureSaisie(heure(m as Minutes))), m);
});
test("heures et durées affichées", () => {
  assert.equal(heure(510 as Minutes), "8h30"); assert.equal(heure(1020 as Minutes), "17h"); assert.equal(heure(5 as Minutes), "0h05");
  assert.deepEqual([0, 45, 60, 65, 510, -90].map((n) => lisible(duree(n))), ["0 min", "45 min", "1 h", "1 h 05", "8 h 30", "−1 h 30"]);
});
test("dates et mots", () => {
  assert.equal(dateLongue("2026-12-01" as DateIso), "mardi 1er décembre");
  assert.equal(dateLongue("2026-09-29" as DateIso), "mardi 29 septembre");
  assert.equal(dateComplete("2028-02-29" as DateIso), "29 février 2028");
  assert.equal(moisAnnee(2026, 8), "août 2026"); assert.equal(nomMoisCourt(2), "févr.");
  assert.throws(() => nomMois(0)); assert.throws(() => nomMois(13));
  assert.equal(de("avril"), "d'avril"); assert.equal(de("mars"), "de mars"); assert.equal(de("Inès"), "d'Inès"); assert.equal(majuscule("été"), "Été");
  assert.deepEqual([pluriel(0, "jour"), pluriel(1, "jour"), pluriel(2, "jour"), pluriel(3, "mois", "mois")].map(lisible), ["0 jour", "1 jour", "2 jours", "3 mois"]);
  assert.equal(lisible(montantNu(centimes(185040))), "1 850,40");
});
