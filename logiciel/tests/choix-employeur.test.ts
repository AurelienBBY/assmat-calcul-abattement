import assert from "node:assert/strict";
import { test } from "node:test";
import { anneesAvantChangement, declarerAnnee, effetReglage, employeurAPreciser, preciserAnnee, reportDe, rouvrirAnnee } from "../src/core/annee.ts";
import { bareme } from "../src/core/smic.ts";
import type { Employeur } from "../src/core/modele.ts";
import { AUTRE, avecModules, demandeIndemnites, employeurDe, modulesProposes, motsPaie, reponseDe, SANS_REPONSE } from "../src/employeurs/choix.ts";
import { FICHES } from "../src/employeurs/liste.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { brouillonVide, lireTexte } from "../src/ui/ouverture/brouillon.ts";
import { monterDossier, type DossierVersion1 } from "../src/core/versions.ts";
import { phrasesEmployeur } from "../src/ui/parametres/phrases-employeur.ts";
import { D } from "./maquette.ts";

test("réponses : la fiche décide de ce qu'elle sait ; « Je ne sais pas » est gardé", () => {
  assert.deepEqual(employeurDe(SANS_REPONSE), { fiche: null, type: null, indemnites: "a-part" });
  for (const f of FICHES) { const r = { choix: f.id, type: null, indemnites: "inconnu" } as const; assert.deepEqual(employeurDe(r), { fiche: f.id, type: f.type, indemnites: f.indemnites ?? "inconnu" }); assert.equal(demandeIndemnites(r), f.indemnites === null); }
  assert.deepEqual(employeurDe({ choix: AUTRE, type: "parents", indemnites: "comprises" }), { fiche: null, type: "parents", indemnites: "comprises" });
  assert.equal(employeurDe({ choix: "parents", type: null, indemnites: null }).indemnites, "inconnu"); assert.equal(demandeIndemnites(SANS_REPONSE), false);
});
test("rouvrir la fenêtre sans rien toucher ne change rien", () => {
  const l: Employeur[] = [{ fiche: null, type: null, indemnites: "a-part" }, { fiche: null, type: "parents", indemnites: "comprises" }, { fiche: "ccas-grenoble", type: "collectivite", indemnites: "comprises" }, { fiche: "parents", type: "parents", indemnites: "a-part" }, { fiche: "parents", type: "parents", indemnites: "inconnu" }];
  for (const e of l) assert.deepEqual(employeurDe(reponseDe(e)), e);
});
test("mots de la fiche de paie : ceux de l'employeur, sinon les mots courants", () => {
  assert.equal(motsPaie({ fiche: "ccas-grenoble", type: "collectivite", indemnites: "a-part" }).indemnites.nom, "IRF");
  for (const fiche of [null, "inconnue", "parents"]) assert.equal(motsPaie({ fiche, type: null, indemnites: "a-part" }).indemnites.nom, "Indemnités");
});
test("modules proposés : connus et pas encore actifs ; les réglages déjà faits restent", () => {
  assert.deepEqual(modulesProposes("ccas-grenoble", ["heures-sup", "fiches"], ["fiches"]), ["heures-sup"]); assert.deepEqual(modulesProposes(null, ["fiches"], []), []);
  const depart = () => ({ regle: null }), regle = (l: Parameters<typeof avecModules>[0]) => avecModules(l, ["heures-sup"], "ccas-grenoble", depart).find((m) => m.id === "heures-sup");
  assert.deepEqual(regle([]), { id: "heures-sup", actif: true, reglages: { regle: "ccas-grenoble" } });
  assert.deepEqual(regle([{ id: "heures-sup", actif: false, reglages: { regle: null } }])?.reglages, { regle: "ccas-grenoble" });
  assert.deepEqual(regle([{ id: "heures-sup", actif: false, reglages: { regle: "ma-regle" } }])?.reglages, { regle: "ma-regle" });
  assert.deepEqual(avecModules([{ id: "futur", actif: true, reglages: 3 }], ["fiches"], null, () => null).map((m) => m.id), ["futur", "fiches"], "un module inconnu reste");
});
test("aucun employeur ne touche un montant, clôturé ou déclaré", () => {
  const d = dossierExemple(D("2027-01-05")); assert.ok(d.annees.some((a) => a.declaree));
  for (const f of [...FICHES.map((x) => x.id), AUTRE]) for (const indemnites of ["a-part", "comprises"] as const) assert.deepEqual(effetReglage(d, { ...d, ficheEmployeur: employeurDe({ choix: f, type: "parents", indemnites }) }, "2027-01-05T10:00:00.000Z"), { etat: "libre" });
});
test("brouillon : employeur et modules repris ; celui d'une version d'avant se lit encore ; abîmé, il est refusé", () => {
  const b = { ...brouillonVide(), etape: "situation" as const, prenom: "Zoé", employe: { choix: "ccas-grenoble", type: null, indemnites: "inconnu" as const }, modules: ["fiches"] }; assert.deepEqual(lireTexte(JSON.stringify(b)), b);
  const { employe: _e, modules: _m, ...ancien } = b; assert.deepEqual(lireTexte(JSON.stringify({ ...ancien, etape: "enfants" })), { ...ancien, etape: "enfants", employe: SANS_REPONSE, modules: [] });
  for (const x of [{ ...b, modules: [3] }, { ...b, employe: { ...b.employe, type: "x" } }, { ...b, employe: null }]) assert.equal(lireTexte(JSON.stringify(x)), null);
});
test("année déclarée : la case reste celle du jour de la déclaration, employeur et déclarant", () => {
  const d = dossierExemple(D("2027-01-05")), declaree = d.annees.find((a) => a.declaree); assert.ok(declaree); assert.deepEqual([declaree.employeurDeclare, declaree.declarantDeclare], ["collectivite", 1]);
  const parents: Employeur = { fiche: "parents", type: "parents", indemnites: "a-part" }, apres = { ficheEmployeur: parents, reglages: { ...d.reglages, declarant: 2 as const } }, ctx = { ...d, ...apres, aujourdhui: D("2027-01-05"), maintenant: "2027-01-05T10:00:00.000Z" };
  assert.deepEqual(reportDe(declaree, apres), { employeur: "collectivite", declarant: 1 });
  // Rouverte pour une correction : la case et le déclarant restent ceux de cette année-là, pas ceux d'aujourd'hui.
  const ouverte = rouvrirAnnee(declaree, ctx.maintenant); assert.deepEqual([ouverte.declaree, ouverte.montantsDeclares], [false, null]); assert.deepEqual(reportDe(ouverte, apres), { employeur: "collectivite", declarant: 1 }); assert.equal(employeurAPreciser(ouverte, { ...d, ...apres }), true); assert.equal(employeurAPreciser(ouverte, d), false);
  const refaite = declarerAnnee(d.mois, ouverte, ctx, bareme([])); assert.ok(refaite.etat === "declaree"); assert.deepEqual([refaite.annee.employeurDeclare, refaite.annee.declarantDeclare], ["collectivite", 1]);
  const precisee = declarerAnnee(d.mois, preciserAnnee(ouverte, { employeurDeclare: "parents", declarantDeclare: 2 }, ctx.maintenant), ctx, bareme([])); assert.ok(precisee.etat === "declaree"); assert.deepEqual(reportDe(precisee.annee, d), { employeur: "parents", declarant: 2 }); assert.throws(() => preciserAnnee(declaree, { employeurDeclare: "parents" }, "t"));
});
test("dossier d'avant : une année déclarée l'était pour un organisme ; les autres suivent l'employeur", () => {
  const d = dossierExemple(D("2027-01-05")), v1 = { ...d, version: 1, annees: d.annees.map(({ employeurDeclare: _e, declarantDeclare: _d, ...a }) => a) } as unknown as DossierVersion1;
  assert.deepEqual(monterDossier(v1).annees.map((a) => [a.declaree, a.employeurDeclare, a.declarantDeclare]), [[true, "collectivite", 1], [false, null, null], [false, null, null]]);
});

test("employeur changé : les années pas encore déclarées gardent l'ancien, et il est demandé avant de déclarer", () => {
  const d = dossierExemple(D("2027-01-05")), parents: Employeur = { fiche: "parents", type: "parents", indemnites: "a-part" }, l = anneesAvantChangement(d, parents, "2027-01-05T10:00:00.000Z");
  assert.deepEqual(l.map((a) => [a.annee, a.declaree, a.employeurDeclare]), [[2026, false, "collectivite"], [2027, false, "collectivite"]]);
  const apres = { ...d, ficheEmployeur: parents, annees: d.annees.map((a) => l.find((x) => x.annee === a.annee) ?? a) }, an = (n: number) => { const a = apres.annees.find((x) => x.annee === n); assert.ok(a); return a; };
  assert.equal(employeurAPreciser(an(2026), apres), true); assert.equal(employeurAPreciser(an(2025), apres), false, "déclarée : figée");
  assert.equal(employeurAPreciser(preciserAnnee(an(2026), { employeurDeclare: "parents" }, "t"), apres), false);
  assert.equal(employeurAPreciser({ ...an(2026), annee: 2024, employeurDeclare: null }, apres), true, "année plus ancienne, saisie après le changement"); assert.equal(employeurAPreciser({ ...an(2026), annee: 2028, employeurDeclare: null }, apres), false, "année suivante : l'employeur d'aujourd'hui");
  assert.deepEqual(anneesAvantChangement(d, { ...d.ficheEmployeur, indemnites: "comprises" }, "t"), [], "même type : rien à demander"); assert.deepEqual(anneesAvantChangement({ ...d, ficheEmployeur: { fiche: null, type: null, indemnites: "a-part" } }, parents, "t"), [], "première réponse, pas un changement");
  // Un second changement ne remplace pas ce qui était connu de l'année.
  assert.deepEqual(anneesAvantChangement(apres, d.ficheEmployeur, "t").map((a) => a.employeurDeclare), []);
  // Une année sans réglages, mais avec des mois.
  assert.deepEqual(anneesAvantChangement({ ...d, annees: [] }, parents, "t").map((a) => a.annee), [2025, 2026, 2027]);
});
test("de « comprises » à « à part » : les mois clôturés à compléter sont nommés avant d'enregistrer", () => {
  const d = dossierExemple(D("2027-01-05")), comprises: Employeur = { ...d.ficheEmployeur, indemnites: "comprises" }, clos = d.mois.filter((m) => m.annee === 2026 && m.cloture).length; assert.equal(clos, 11);
  const sans = { ...d, ficheEmployeur: comprises, mois: d.mois.map((m) => (m.cloture && (m.annee === 2025 || m.mois < 4 || m.mois === 8) ? { ...m, indemnites: null } : m)) };
  for (const indemnites of ["a-part", "inconnu"] as const) { const l = phrasesEmployeur(sans, { ...comprises, indemnites }).join("\n"); assert.match(l, /4\smois clôturés .*janvier à mars 2026 et août 2026/); assert.doesNotMatch(l, /2025/, "année déclarée : rien à reprendre"); assert.match(l, /rouvrir/); }
  assert.doesNotMatch(phrasesEmployeur(d, comprises).join("\n"), /clôturé/); assert.doesNotMatch(phrasesEmployeur({ ...d, ficheEmployeur: comprises }, d.ficheEmployeur).join("\n"), /clôturé/, "tout est déjà saisi");
});
