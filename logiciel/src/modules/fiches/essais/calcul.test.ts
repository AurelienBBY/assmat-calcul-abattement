import assert from "node:assert/strict";
import { test } from "node:test";
import { bornesMois } from "../../../core/calendrier.ts";
import { moisVide, reglagesAnnee } from "../../../core/contexte.ts";
import { facesManquantes, fichesManquantes } from "../calcul.ts";
import module from "../module.ts";

const clos = (annee: number, n: number, cloture = true) => ({ ...moisVide(annee, n, ""), cloture });
test("seuls les mois clôturés d'une année pas déclarée sont rappelés, les plus récents d'abord", () => {
  const l = [clos(2025, 12), clos(2026, 1), clos(2026, 2), clos(2026, 3), clos(2026, 4, false)], annees = [{ ...reglagesAnnee([], 2025, ""), declaree: true }];
  const photos = [{ annee: 2026, mois: 1, face: "recto" }, { annee: 2026, mois: 2, face: "recto" }, { annee: 2026, mois: 2, face: "verso" }] as const;
  assert.deepEqual(fichesManquantes(l, annees, photos), [{ annee: 2026, mois: 3, faces: ["recto", "verso"] }, { annee: 2026, mois: 1, faces: ["verso"] }]);
  assert.deepEqual(facesManquantes(photos, 2026, 2), []);
});
test("l'exemple de la présentation est juste", () => {
  assert.equal(bornesMois(2026, 12).dernier, "2026-12-31"); assert.equal(module.presentation.exemple, "Décembre 2026 : recto du 1er au 15, verso du 16 au 31.");
});
