/** Le modèle à copier doit toujours marcher : créé pour de vrai, il passe les mêmes contrôles que les autres, puis il est retiré. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = fileURLToPath(new URL("..", import.meta.url)), node = (cwd: string, ...a: string[]): string => execFileSync(process.execPath, ["--experimental-strip-types", ...a], { cwd, encoding: "utf8", stdio: "pipe", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
test("npm run nouveau-module : le module créé est complet et ses essais passent ; mauvais noms refusés", () => {
  const d = mkdtempSync(join(tmpdir(), "modele-"));
  try {
    for (const x of ["src", "docs", "scripts", "package.json"]) cpSync(join(racine, x), join(d, x), { recursive: true });
    symlinkSync(join(racine, "node_modules"), join(d, "node_modules"), "junction");
    node(d, "scripts/nouveau-module.ts", "essai-modele", "Essai du modèle");
    assert.match(node(d, "--test", "src/modules/essai-modele/essais/calcul.test.ts"), /# fail 0/);
    const m = readFileSync(join(d, "src/modules/essai-modele/module.ts"), "utf8"); assert.match(m, /id: "essai-modele"/); assert.doesNotMatch(m, /IDENTIFIANT|"NOM"/);
    for (const [id, nom] of [["Essai", "x"], ["../dehors", "x"], ["heures-sup", "x"], ["bien", 'x"']]) assert.throws(() => node(d, "scripts/nouveau-module.ts", id!, nom!));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
