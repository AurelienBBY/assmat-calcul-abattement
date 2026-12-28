/** Ce que la fiche employeur, le déclarant et l'agrément changent, et ce qu'ils ne changent jamais. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { donneesAccueil } from "../src/core/accueil.ts";
import { declarerAnnee } from "../src/core/annee.ts";
import { bilanAnnee, bilanMois, declaration, manqueAuBilan } from "../src/core/bilan.ts";
import { alertes } from "../src/core/controles.ts";
import { cloturer, etapeMois, manquePourCloturer, preremplir, saisirSalaire, validerPresences } from "../src/core/mois.ts";
import type { Employeur, Mois } from "../src/core/modele.ts";
import { bareme } from "../src/core/smic.ts";
import { centimes } from "../src/core/types.ts";
import { hasard } from "./ancien.ts";
import { annee, c, contexte, dossierHasard, enfant, geler, jour, mois, present, relais } from "./maquette.ts";

const B = bareme([]), FICHE: Employeur = { fiche: null, type: "parents", indemnites: "comprises" };

test("cases : 1AA ou 1BA chez des parents, 1AJ ou 1BJ sinon ; l'abattement garde sa case et les montants ne bougent pas", () => {
  for (let g = 1; g <= 10; g++) {
    const d = dossierHasard(hasard(700 + g), 2026), b = bilanAnnee(d.mois, annee(2026), contexte(d), B);
    for (const [qui, collectif, parents, abattement] of [[1, "1AJ", "1AA", "1GA"], [2, "1BJ", "1BA", "1HA"]] as const) {
      const reference = declaration(b, qui); assert.ok(reference); assert.deepEqual([reference.cases.revenu.case, reference.cases.abattement.case], [collectif, abattement]);
      assert.deepEqual(declaration(b, qui, null), reference); assert.deepEqual(declaration(b, qui, "collectivite"), reference);
      assert.deepEqual(declaration(b, qui, "parents"), { ...reference, cases: { ...reference.cases, revenu: { ...reference.cases.revenu, case: parents } } });
    }
  }
});

test("indemnités comprises : ni demandées ni exigées ; un montant saisi compte toujours", () => {
  const comprises = geler(contexte({ enfants: [enfant("c1")], ficheEmployeur: FICHE })), aPart = { ...comprises, ficheEmployeur: { ...FICHE, indemnites: "a-part" as const } };
  const v = validerPresences(preremplir(mois(2026, 3), comprises), comprises); assert.ok(v.etat === "validees");
  const m = saisirSalaire(v.mois, comprises, { netImposable: centimes(180000) });
  assert.deepEqual(manquePourCloturer(m, comprises), []); assert.deepEqual(manquePourCloturer(m, aPart).map((x) => x.type), ["indemnites"]); assert.deepEqual([etapeMois(m, comprises), etapeMois(m, aPart)], ["a-cloturer", "salaire"]);
  assert.equal(cloturer(m, aPart).etat, "refuse"); const clos = cloturer(m, comprises); assert.ok(clos.etat === "cloture"); assert.equal(clos.mois.indemnites, null, "rien n'est écrit à la place de la personne");
  assert.deepEqual([bilanMois(m, annee(2026), comprises.enfants, B, comprises.ficheEmployeur).salaireSaisi, bilanMois(m, annee(2026), comprises.enfants, B).salaireSaisi], [true, false]);
  const ici = (x: typeof comprises | typeof aPart) => donneesAccueil([m], x, B).moisAFinir.find((y) => y.annee === 2026 && y.mois === 3)?.indemnitesSaisies; assert.deepEqual([ici(comprises), ici(aPart)], [true, false]);
  const avec = saisirSalaire(m, comprises, { indemnites: centimes(5000) }); assert.equal(bilanMois(avec, annee(2026), comprises.enfants, B, FICHE).recu, 185000);
});

test("indemnités comprises toute l'année : elle peut être déclarée ; à part, il manque un montant", () => {
  const douze = Array.from({ length: 12 }, (_, i): Mois => mois(2026, i + 1, { cloture: true, presencesValidees: true, netImposable: centimes(100000) })), ctx = contexte({ ficheEmployeur: FICHE });
  assert.equal(declarerAnnee(douze, annee(2026), ctx, B).etat, "declaree"); assert.deepEqual(manqueAuBilan(bilanAnnee(douze, annee(2026), { ...ctx, ficheEmployeur: { ...FICHE, indemnites: "a-part" } }, B)).map((x) => x.type), ["salaire-a-saisir"]);
});

test("trop d'enfants : le nombre de l'agrément ; sans nombre, aucune alerte", () => {
  const h = c("08:00", "17:00"), j = jour("2026-03-10", [present("a", h), present("b", h), relais("Nino", h)]), types = (n: number | null) => alertes(j, n).map((a) => a.type);
  assert.deepEqual([types(3), types(2), types(1), types(null)], [[], ["trop-d-enfants"], ["trop-d-enfants"], []]);
});

test("indemnités comprises : « sans abattement » n'est jamais chiffré ni conseillé, l'année déclarée garde cette règle", () => {
  const douze = (indemnites: Mois["indemnites"]): Mois[] => Array.from({ length: 12 }, (_, i) => mois(2026, i + 1, { cloture: true, presencesValidees: true, netImposable: centimes(30000), indemnites })), ctx = contexte({ ficheEmployeur: FICHE });
  // Des repas fournis font dépasser le net imposable : l'ancienne comparaison conseillait « sans ».
  const nourri = enfant("c1", { repasFournis: [{ du: "2026-01-01" as never, au: null }] }), x = { ...ctx, enfants: [nourri] }, l = douze(null).map((m, i) => (i ? m : { ...m, jours: Array.from({ length: 5 }, (_, k) => jour(`2026-01-0${k + 5}`, [present("c1", c("08:00", "08:10"))])) }));
  const b = bilanAnnee(l, annee(2026), x, B); assert.ok(b.resteImposable > b.netImposable, "le cas piège"); assert.equal(b.choix, "avec"); assert.equal(b.sansInconnu, true); const d = declaration(b); assert.equal(d?.sans, null); assert.equal(d?.choix, "avec");
  assert.equal(d?.avec.resteImposable, Math.round(b.recu / 100) - Math.round(b.abattement / 100), "le calcul avec abattement ne change pas");
  const r = declarerAnnee(l, annee(2026), x, B); assert.ok(r.etat === "declaree"); const plusTard = bilanAnnee(l, r.annee, { ...x, ficheEmployeur: { ...FICHE, indemnites: "a-part" } }, B); assert.deepEqual([plusTard.choix, plusTard.sansInconnu, plusTard.recalcul, declaration(plusTard)?.sans], ["avec", true, null, null]);
  const connues = bilanAnnee(douze(centimes(5000)), annee(2026), ctx, B); assert.equal(connues.sansInconnu, false); assert.equal(declaration(connues)?.sans?.resteImposable, 3600); assert.equal(connues.choix, "sans");
  assert.equal(bilanAnnee(douze(centimes(5000)).map((m, i) => (i ? m : { ...m, netImposable: centimes(0), indemnites: null })), annee(2026), ctx, B).sansInconnu, false, "un mois à 0 € n'en contient pas");
});
test("indemnités inconnues : demandées comme à part, sans effet sur les montants", () => {
  const inconnu = contexte({ enfants: [enfant("c1")], ficheEmployeur: { ...FICHE, indemnites: "inconnu" } }), m = mois(2026, 3, { presencesValidees: true, netImposable: centimes(180000) });
  assert.ok(manquePourCloturer(m, inconnu).some((x) => x.type === "indemnites")); assert.equal(bilanAnnee([m], annee(2026), inconnu, B).sansInconnu, false);
});
