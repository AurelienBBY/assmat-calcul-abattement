/** Avec les modules, la déclaration de la personne déjà équipée est celle d'avant, au centime. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { reglagesDe } from "../src/modules/contrat.ts";
import { MODULES_ANCIENS } from "../src/modules/anciens.ts";
import { heuresDuMois } from "../src/modules/heures-sup/calcul.ts";
import heuresSup from "../src/modules/heures-sup/module.ts";
import { regleDe } from "../src/modules/heures-sup/regles.ts";
import { CAS, lire } from "./avant-modules.ts";

test("l'exemple à quatre dates et quarante dossiers au hasard : montants, cases, manques et heures supplémentaires d'avant les modules", async () => {
  const avant = JSON.parse(readFileSync(new URL("jeux/avant-modules.json", import.meta.url), "utf8")) as { cas: string | number; montants: unknown; heures: number[] }[], l = await lire(new URL("../src/", import.meta.url).href);
  assert.deepEqual(avant.map((x) => x.cas), CAS);
  for (const a of avant) {
    const { dossier, montants } = l(a.cas), equipe = { ...dossier, modules: MODULES_ANCIENS }, r = regleDe(reglagesDe(heuresSup, equipe)); assert.ok(r);
    assert.deepEqual(JSON.parse(JSON.stringify(montants)), a.montants, String(a.cas));
    assert.deepEqual(dossier.mois.map((m) => heuresDuMois(dossier.mois, m.annee, m.mois, r, null).duesMinutes), a.heures, String(a.cas));
  }
  assert.ok(avant.some((x) => x.heures.some((n) => n > 0)));
});
