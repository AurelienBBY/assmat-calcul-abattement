/** Mois oubliés, année prête, déclaration sans abattement. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { donneesAccueil } from "../src/core/accueil.ts";
import { declarerAnnee } from "../src/core/annee.ts";
import { bilanAnnee, declaration } from "../src/core/bilan.ts";
import { bareme } from "../src/core/smic.ts";
import { dossierVide, type Dossier, type Enfant, type Mois } from "../src/core/modele.ts";
import { centimes, type DateIso, type Id, type Minutes } from "../src/core/types.ts";
import { moisVide, reglagesAnnee } from "../src/core/contexte.ts";
import { cloturer, preremplir, saisirSalaire, validerPresences } from "../src/core/mois.ts";

const D = (t: string) => t as DateIso, suivi = { modifieLe: "t", supprimeLe: null };
const c = { arrivee: 480 as Minutes, depart: 1020 as Minutes };
const enfant = (du: string | null, au: string | null = null, plus: Partial<Enfant> = {}): Enfant => ({ id: "e" as Id, prenom: "Zoé", premierJour: du ? D(du) : null, dernierJour: au ? D(au) : null, horaires: [{ du: null, semaine: [c, c, c, c, c, null, null] }], salaireMajore: [], repasFournis: [], ancienId: null, ...suivi, ...plus });
const ctx = (d: Dossier, jour: string) => ({ ...d, aujourdhui: D(jour), maintenant: "t2" });
function clos(d: Dossier, jour: string, a: number, m: number, net = 150000, ind = 15000): Dossier {
  const x = ctx(d, jour), v = validerPresences(preremplir(moisVide(a, m, "t"), x), x); assert.ok(v.etat === "validees");
  const f = cloturer(saisirSalaire(v.mois, x, { netImposable: centimes(net), indemnites: centimes(ind) }), x); assert.ok(f.etat === "cloture"); return { ...d, mois: [...d.mois, f.mois] };
}
const avec = (jour: string, enfants: Enfant[], l: readonly (readonly [number, number])[]): Dossier => l.reduce<Dossier>((d, [a, m]) => clos(d, jour, a, m), { ...dossierVide(), enfants });
const accueil = (d: Dossier, jour: string, b = bareme([{ du: D("2027-01-01"), montant: centimes(1260) }])) => donneesAccueil(d.mois, ctx(d, jour), b, []);
const aFinir = (d: Dossier, jour: string) => accueil(d, jour).moisAFinir.map((m) => `${m.annee}-${m.mois}${m.vide ? " vide" : ""}`);
const DOUZE = Array.from({ length: 12 }, (_, i) => i + 1);

test("mois oublié : à terminer s'il était attendu, ou entre deux mois saisis", () => {
  const J = "2027-04-05";
  assert.deepEqual(aFinir(avec(J, [enfant("2027-01-04")], [[2027, 1], [2027, 2]]), J), ["2027-3 vide"]);
  assert.deepEqual(aFinir(avec(J, [enfant(null)], [[2027, 1], [2027, 2]]), J), ["2027-3 vide"]);
  assert.deepEqual(aFinir(avec(J, [enfant("2027-01-04")], [[2027, 1], [2027, 3]]), J), ["2027-2 vide"]);
  // Personne n'était attendu en février, mais la saisie a repris en mars.
  assert.deepEqual(aFinir(avec(J, [enfant(null, "2027-01-29"), enfant("2027-03-01", null, { id: "f" as Id })], [[2027, 1], [2027, 3]]), J), ["2027-2 vide"]);
  // Décembre oublié au changement d'année, puis janvier à mars jamais ouverts.
  assert.deepEqual(aFinir(avec(J, [enfant(null)], DOUZE.slice(0, 11).map((m) => [2026, m] as const)), J), ["2026-12 vide", "2027-1 vide", "2027-2 vide", "2027-3 vide"]);
  assert.deepEqual(aFinir({ ...dossierVide(), enfants: [enfant("2027-02-01")] }, J), ["2027-2 vide", "2027-3 vide"]);
  assert.deepEqual(aFinir(avec(J, [enfant("2027-01-04")], [[2027, 2]]), J), ["2027-1 vide", "2027-3 vide"], "le premier jour est indiqué : janvier était attendu");
});
test("mois oublié : pas de fausse alerte", () => {
  const J = "2027-04-05";
  assert.deepEqual(aFinir(avec(J, [enfant(null)], [[2027, 2], [2027, 3]]), J), [], "avant le premier mois saisi, sans premier jour indiqué");
  assert.deepEqual(aFinir(avec(J, [enfant("2027-02-15")], [[2027, 2], [2027, 3]]), J), [], "avant le début d'activité");
  assert.deepEqual(aFinir(avec(J, [enfant("2023-09-01")], [[2027, 1], [2027, 2], [2027, 3]]), J), [], "enfant accueilli bien avant le logiciel");
  assert.deepEqual(aFinir(avec(J, [enfant(null, "2027-01-29")], [[2027, 1]]), J), [], "plus personne, et pas de suite");
  assert.deepEqual(aFinir({ ...dossierVide(), enfants: [enfant("2027-04-01")] }, J), [], "mois en cours");
  assert.deepEqual(aFinir(avec(J, [enfant("2021-01-04")], [[2021, 12], [2027, 1], [2027, 2], [2027, 3]]), J).filter((x) => /^202[2-5]/.test(x)), [], "années entières jamais saisies, plus vieilles que l'année dernière");
  const d = avec(J, [enfant(null)], [[2026, 1]]), a = reglagesAnnee([], 2026, "t"); assert.deepEqual(aFinir({ ...d, annees: [{ ...a, declaree: true, montantsDeclares: null }] }, J).filter((x) => x.startsWith("2026")), [], "année déclarée");
});
test("année prête : une seule réponse, celle de la déclaration", () => {
  const J = "2028-01-05", d = avec(J, [enfant(null)], DOUZE.map((m) => [2027, m] as const)), b0 = bareme([]), sans = accueil(d, J, b0), oui = accueil(d, J);
  assert.equal(sans.anneeADeclarer, null); assert.equal(sans.anneeAVerifier, 2027); assert.equal(sans.resume.annee, 2027); assert.equal(sans.resume.provisoire, true);
  assert.equal(oui.anneeADeclarer, 2027); assert.equal(oui.anneeAVerifier, null); assert.equal(oui.resume.provisoire, false);
  const trou = { ...d, mois: d.mois.map((m, i): Mois => (i !== 3 ? m : { ...m, jours: m.jours.map((j, k) => (k ? j : { ...j, presences: j.presences.map((p) => (p.absent ? p : { ...p, creneaux: [{ arrivee: 480 as Minutes, depart: null }] })) })) })) };
  const h = accueil(trou, J); assert.equal(h.anneeADeclarer, null); assert.equal(h.anneeAVerifier, 2027); assert.equal(h.resume.provisoire, true);
  // Forfait repas inconnu : signalé, provisoire, jamais bloquant.
  const r = { ...d, enfants: [enfant(null, null, { repasFournis: [{ du: D("2027-01-01"), au: null }] })] }, x = accueil(r, J); assert.equal(x.anneeADeclarer, 2027); assert.equal(x.resume.repasAVerifier, true); assert.equal(x.resume.provisoire, false, "l'abattement n'en dépend pas");
  assert.equal(oui.resume.repasAVerifier, false);
});
test("déclarer sans abattement garde ce qui est vraiment reporté", () => {
  const J = "2027-01-05", B = bareme([]); let d: Dossier = { ...dossierVide(), enfants: [enfant(null, null, { horaires: [{ du: null, semaine: [0, 1, 2, 3, 4].map(() => ({ arrivee: 480 as Minutes, depart: 510 as Minutes })) as unknown as Enfant["horaires"][number]["semaine"] }] })] };
  for (const m of DOUZE) d = clos(d, J, 2026, m, 100000, 60000);
  const x = ctx(d, J), a = reglagesAnnee([], 2026, "t"), avant = bilanAnnee(d.mois, a, x, B), r = declarerAnnee(d.mois, a, x, B); assert.ok(r.etat === "declaree");
  assert.deepEqual(r.annee.montantsDeclares, { recu: 1200000, abattement: 0, resteImposable: 1200000 });
  const b = bilanAnnee(d.mois, r.annee, x, B); assert.equal(b.recalcul, null); assert.equal(b.choix, "sans"); assert.deepEqual([b.recu, b.abattement, b.resteImposable], [1200000, 0, 1200000]); assert.deepEqual(b.calcul, { recu: avant.recu, abattement: avant.abattement, resteImposable: avant.resteImposable });
  assert.deepEqual({ ...declaration(b), provisoire: null }, { ...declaration(avant), provisoire: null }, "mêmes cases et même comparaison avant et après");
  // Déclarée avant cette règle, avec les montants de l'abattement : mêmes cases, pas d'écart inventé.
  const vieux = bilanAnnee(d.mois, { ...r.annee, montantsDeclares: avant.calcul }, x, B); assert.equal(vieux.recalcul, null); assert.equal(declaration(vieux)?.cases.revenu.montant, 12000); assert.equal(declaration(vieux)?.cases.abattement.montant, null);
  // Un SMIC bien plus haut rendrait l'abattement avantageux : écart dit, cases inchangées.
  const haut = bilanAnnee(d.mois, r.annee, x, bareme([{ du: D("2026-01-01"), montant: centimes(20000) }, { du: D("2026-06-01"), montant: centimes(20000) }, { du: D("2026-12-01"), montant: centimes(20000) }])); assert.equal(haut.recalcul?.abattement, haut.calcul.abattement); assert.equal(declaration(haut)?.cases.revenu.montant, 12000); assert.equal(declaration(haut)?.choix, "sans");
});
