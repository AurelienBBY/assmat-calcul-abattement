/** Les quatre situations de base : quand elles sont actives, ce qu'elles disent, et aucun effet de l'interrupteur sur les montants. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bilanAnnee, declaration } from "../src/core/bilan.ts";
import { dossierVide, type Dossier, type Enfant } from "../src/core/modele.ts";
import { bareme, SMIC } from "../src/core/smic.ts";
import { abattementEnfant, COEFFICIENT, COEFFICIENT_MAJORE } from "../src/core/abattement.ts";
import { TARIFS_REPAS } from "../src/core/repas.ts";
import { FICHE_ANCIENNE, MODULES_ANCIENS } from "../src/modules/anciens.ts";
import { estActif, type Module } from "../src/modules/contrat.ts";
import accueilPonctuel from "../src/modules/accueil-ponctuel/module.ts";
import repasFournis from "../src/modules/repas-fournis/module.ts";
import salaireMajore from "../src/modules/salaire-majore/module.ts";
import weekEnd from "../src/modules/week-end/module.ts";
import { motsPonctuel } from "../src/ui/situations.ts";
import { monterDossier, type DossierVersion1 } from "../src/core/versions.ts";
import { fusionner } from "../src/bascule/fusion.ts";
import { hasard } from "./ancien.ts";
import { annee, c, contexte, D, dossierHasard, enfant, jour, mois, present, relais } from "./maquette.ts";

const SITUATIONS: readonly Module[] = [weekEnd, salaireMajore, repasFournis, accueilPonctuel], H = c("09:00", "14:00"), periode = [{ du: D("2026-01-01"), au: null }];
const avec = (...jours: Parameters<typeof jour>[]): Dossier => ({ ...dossierVide(), enfants: [enfant("Léa")], mois: [mois(2026, 3, { jours: jours.map((x) => jour(...x)) })] });
const dit = (m: Module, d: Dossier): string | null => m.utilise?.(d) ?? null;

test("présentations complètes, sources officielles datées, identifiants des anciens modules", () => {
  assert.deepEqual(SITUATIONS.map((m) => m.id), ["week-end", "salaire-majore", "repas-fournis", "accueil-ponctuel"]); assert.ok(MODULES_ANCIENS.some((m) => m.id === accueilPonctuel.id));
  for (const m of SITUATIONS) {
    const p = m.presentation; assert.equal(m.famille, "situation"); assert.ok(m.utilise); for (const t of [m.nom, p.resume, p.pour, p.inutile, p.exemple, ...p.etapes, ...p.ou, ...p.captures.map((x) => x.legende)]) assert.ok(t && t.length > 5);
    assert.ok(p.etapes.length >= 3 && p.etapes.length <= 4 && p.captures.length > 0); for (const s of p.sources) { assert.match(s.adresse ?? "", /^https:\/\/www\.impots\.gouv\.fr\//); assert.match(s.verifieLe ?? "", /^\d{4}-\d\d-\d\d$/); }
  }
});

test("exemples chiffrés : ce sont ceux du calcul", () => {
  const smic = SMIC.find((s) => s.du === "2026-12-01")?.montant; assert.ok(smic); const jourPlein = abattementEnfant(480, smic);
  assert.deepEqual([jourPlein, abattementEnfant(480, smic, COEFFICIENT_MAJORE)], [3753, 5004]); assert.match(salaireMajore.presentation.exemple ?? "", /50,04 € au lieu de 37,53 €/);
  assert.equal(abattementEnfant(300, smic), Math.round(smic * COEFFICIENT * 5 / 8)); assert.match(weekEnd.presentation.exemple ?? "", /5\/8/);
  assert.equal((TARIFS_REPAS.find((t) => t.annee === 2026)?.montant ?? 0) * 18, 9900); assert.match(repasFournis.presentation.exemple ?? "", /18 jours .* 2026 .*99,00 € \(18 × 5,50 €\)/);
});

test("utilisée : dit où ; sinon seul l'interrupteur compte, et un module éteint garde ses réglages", () => {
  for (const m of SITUATIONS) { const vide = dossierVide(); assert.equal(dit(m, vide), null); assert.equal(estActif(m, vide), false); assert.equal(estActif(m, { ...vide, modules: [{ id: m.id, actif: true, reglages: null }] }), true); assert.equal(estActif(m, { ...vide, modules: [{ id: m.id, actif: false, reglages: null }] }), false); }
  assert.equal(dit(weekEnd, avec(["2026-03-07", [present("Léa", H)]], ["2026-03-14", [present("Léa", H)]], ["2026-03-15", [present("Léa", H)]], ["2026-03-16", [present("Léa", H)]])), "2 samedis et 1 dimanche saisis en 2026");
  assert.equal(dit(weekEnd, avec(["2026-03-07", [present("Léa", H)]])), "1 samedi saisi en 2026");
  assert.equal(dit(weekEnd, avec(["2026-03-07", [], { reunions: [H] }], ["2026-03-14", [], { sansAccueil: "conges" }])), null, "une réunion ou une absence n'est pas un accueil");
  const samedi: Enfant = enfant("Tom", { horaires: [{ du: null, semaine: [null, null, null, null, null, H, null] }] }), vide: Enfant = enfant("Zoé", { horaires: [{ du: null, semaine: [H, null, null, null, null, { arrivee: null, depart: null }, null] }] });
  assert.equal(dit(weekEnd, { ...dossierVide(), enfants: [samedi, vide] }), "Tom : horaires habituels le week-end"); assert.equal(dit(weekEnd, { ...dossierVide(), enfants: [vide, { ...samedi, supprimeLe: "x" }] }), null);
  assert.equal(dit(salaireMajore, { ...dossierVide(), enfants: [enfant("Léa", { salaireMajore: periode }), enfant("Tom", { salaireMajore: periode }), enfant("Zoé")] }), "Léa et Tom : période de salaire majoré");
  const parti = enfant("Léa", { repasFournis: periode, supprimeLe: "x" }); assert.equal(dit(repasFournis, { ...dossierVide(), enfants: [parti] }), null); assert.equal(dit(repasFournis, { ...avec(["2026-03-02", [present("Léa", H)]]), enfants: [parti] }), "Léa : repas fournis par les parents", "ses présences comptent encore");
  assert.equal(dit(accueilPonctuel, avec(["2026-03-02", [relais("Nino", H), relais("Zoé", H)]], ["2026-03-03", [present("Léa", H)]])), "1 jour noté en 2026"); assert.equal(estActif(accueilPonctuel, { ...avec(["2026-03-02", [relais("Nino", H)]]), modules: [{ id: "accueil-ponctuel", actif: false, reglages: null }] }), true, "utilisée : elle reste active");
});

test("allumer ou éteindre une situation ne change aucun montant", () => {
  for (let g = 1; g <= 12; g++) {
    const d = dossierHasard(hasard(800 + g), 2026, { majore: true, repas: true }), calcul = (x: Dossier) => { const b = bilanAnnee(x.mois, annee(2026), contexte(x), bareme([])); return [b, declaration(b)]; }, base = calcul(d);
    for (const actif of [true, false]) assert.deepEqual(calcul({ ...d, modules: SITUATIONS.map((m) => ({ id: m.id, actif, reglages: null })) }), base);
  }
});

test("le mot de l'employeur : relais au CCAS de Grenoble, ponctuel ailleurs", () => {
  assert.equal(motsPonctuel({ ...dossierVide(), ficheEmployeur: FICHE_ANCIENNE }).titre, "Accueil relais"); for (const fiche of [null, "parents", "inconnue"]) assert.equal(motsPonctuel({ ...dossierVide(), ficheEmployeur: { ...FICHE_ANCIENNE, fiche } }).titre, "Accueil ponctuel");
});

test("dossier de version 1 : rempli, il garde tout ; vide, il commence avec la base seule ; autre version refusée", () => {
  const { ficheEmployeur: _f, modules: _m, donneesModules: _d, ...reste } = { ...dossierVide(), enfants: [] }, r = reste.reglages, v1 = (enfants: DossierVersion1["enfants"]): DossierVersion1 => ({ ...reste, version: 1, enfants, reglages: { tailleTexte: "grande", animations: false, vueSaisie: "semaine", chercherMisesAJour: r.chercherMisesAJour } });
  assert.deepEqual(monterDossier(v1([])), { ...dossierVide(), reglages: { ...r, tailleTexte: "grande", animations: false } });
  const e = enfant("Léa"), n = monterDossier(v1([{ ...e, horaires: [{ du: null, semaine: [H, null, H, null, H] }] }]));
  assert.deepEqual([n.modules, n.ficheEmployeur, n.reglages.vueSaisie, n.reglages.declarant, n.reglages.enfantsMax], [MODULES_ANCIENS, FICHE_ANCIENNE, "semaine", 1, 4]); assert.deepEqual(n.enfants[0]?.horaires[0]?.semaine, [H, null, H, null, H, null, null]);
  assert.equal(monterDossier(n), n); assert.throws(() => monterDossier({ ...n, version: 3 }), RangeError);
});

test("reprise de l'ancien outil : la première rend les modules d'avant à un logiciel vide ; les suivantes n'y touchent jamais", () => {
  const repris: Dossier = { ...dossierVide(), enfants: [enfant("c1")], ficheEmployeur: FICHE_ANCIENNE, modules: MODULES_ANCIENS, reglages: { ...dossierVide().reglages, vueSaisie: "semaine" } };
  const un = fusionner({ ...dossierVide(), reglages: { ...dossierVide().reglages, tailleTexte: "grande", declarant: 2 } }, repris, null).dossier;
  assert.deepEqual([un.modules, un.ficheEmployeur, un.reglages], [MODULES_ANCIENS, FICHE_ANCIENNE, { ...dossierVide().reglages, tailleTexte: "grande", declarant: 2, vueSaisie: "semaine" }]);
  const change: Dossier = { ...un, modules: [], ficheEmployeur: { fiche: null, type: "parents", indemnites: "comprises" }, donneesModules: [{ module: "x", cle: "y", valeur: 1, modifieLe: "t" }], reglages: { ...un.reglages, vueSaisie: "tableau", enfantsMax: null } };
  for (const base of [repris, null]) { const deux = fusionner(change, { ...repris, enfants: [enfant("c1"), enfant("c2")] }, base).dossier; assert.deepEqual([deux.modules, deux.ficheEmployeur, deux.reglages, deux.donneesModules], [change.modules, change.ficheEmployeur, change.reglages, change.donneesModules]); assert.equal(deux.enfants.length, 2); }
  const choisi: Dossier = { ...dossierVide(), ficheEmployeur: { fiche: null, type: "parents", indemnites: "a-part" } }; assert.deepEqual(fusionner(choisi, repris, null).dossier.ficheEmployeur, choisi.ficheEmployeur, "un employeur déjà choisi reste");
});
