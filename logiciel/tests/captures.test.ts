/** Chaque module est livré avec ses captures : ni plus, ni moins, et légères. En cas d'échec : `npm run captures`. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Module } from "../src/modules/contrat.ts";

const DOSSIER = fileURLToPath(new URL("../src/modules/", import.meta.url)), images = (d: string): string[] => (existsSync(d) ? readdirSync(d).sort() : []);
const ids = readdirSync(DOSSIER).filter((d) => existsSync(join(DOSSIER, d, "module.ts")));
const PAR_IMAGE = 150 * 1024, EN_TOUT = 2 * 1024 * 1024;
const controler = (f: string): number => { const o = readFileSync(f), n = statSync(f).size; assert.equal(o.toString("latin1", 0, 4) + o.toString("latin1", 8, 12), "RIFFWEBP", `${f} n'est pas une image WebP`); assert.ok(n > 1024 && n <= PAR_IMAGE, `${f} : ${Math.round(n / 1024)} Ko`); return n; };
for (const id of ids) test(`${id} : une image par capture décrite, au même nom`, async () => {
  const m = ((await import(pathToFileURL(join(DOSSIER, id, "module.ts")).href)) as { default: Module }).default, d = join(DOSSIER, id, "captures");
  assert.deepEqual(images(d), m.presentation.captures.map((c) => `${c.nom}.webp`).sort(), "lancer : npm run captures"); for (const f of images(d)) controler(join(d, f));
});
test("toutes ensemble, tableau compris : un poids raisonnable", () => {
  const base = fileURLToPath(new URL("../src/ui/bibliotheque/captures/", import.meta.url)); assert.deepEqual(images(base), ["tableau.webp"]);
  const total = [base, ...ids.map((id) => join(DOSSIER, id, "captures"))].flatMap((d) => images(d).map((f) => controler(join(d, f)))).reduce((a, b) => a + b, 0); assert.ok(total <= EN_TOUT, `${Math.round(total / 1024)} Ko`);
});
