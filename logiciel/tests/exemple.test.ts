import { test } from "node:test";
import assert from "node:assert/strict";
import { donneesAccueil } from "../src/core/accueil.ts";
import { nombreDeJours, pointsACompleter, validableEnAvance } from "../src/core/mois.ts";
import { bareme } from "../src/core/smic.ts";
import { ajouterJours } from "../src/core/calendrier.ts";
import { dossierExemple } from "../src/exemple/exemple.ts";
import { stockageMemoire } from "../src/stockage/memoire.ts";
import type { DateIso } from "../src/core/types.ts";

test("l'exemple est valable quel que soit le jour où on le charge", async () => {
  for (let d = "2026-01-03" as DateIso; d < "2028-02-01"; d = ajouterJours(d, 9)) {
    const x = dossierExemple(d), ctx = { ...x, aujourdhui: d, maintenant: `${d}T10:00:00.000Z` }, a = donneesAccueil(x.mois, ctx, bareme([]), []);
    const enPlus = x.mois.some((y) => `${y.annee}-${String(y.mois).padStart(2, "0")}` === d.slice(0, 7) && validableEnAvance(y, ctx)) ? 1 : 0; // mois en cours dont les accueils sont finis
    assert.equal(a.moisAFinir.length, 1 + enPlus, d);
    const m = x.mois.find((y) => y.annee === a.moisAFinir[0]!.annee && y.mois === a.moisAFinir[0]!.mois)!;
    assert.equal(nombreDeJours(pointsACompleter(m, x.enfants, d)), 2, `deux oublis le ${d}`);
    const s = stockageMemoire(); await s.remplacerDossier(x); assert.deepEqual(await s.lireDossier(), x);
  }
});
