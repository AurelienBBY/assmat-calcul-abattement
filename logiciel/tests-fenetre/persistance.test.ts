/**
 * Ouvre le vrai logiciel compilé (Linux, WebKitWebDriver), saisit, tue le programme, le rouvre.
 * Préparer : npx tauri build --debug --no-bundle. Lancer : xvfb-run npm run test:fenetre
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const binaire = fileURLToPath(new URL("../src-tauri/target/debug/abassmat", import.meta.url)), PORT = 4457, base = `http://127.0.0.1:${PORT}`;
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pilote(methode: string, chemin: string, corps?: unknown): Promise<unknown> {
  const r = await fetch(base + chemin, { method: methode, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }), j = (await r.json()) as { value: unknown };
  if (!r.ok) throw new Error(JSON.stringify(j.value));
  return j.value;
}
async function avecFenetre<T>(donnees: string, faire: (js: (code: string) => Promise<unknown>, photo: (f: string) => Promise<void>) => Promise<T>): Promise<T> {
  const p: ChildProcess = spawn("WebKitWebDriver", [`--port=${PORT}`], { env: { ...process.env, XDG_DATA_HOME: donnees, WEBKIT_DISABLE_COMPOSITING_MODE: "1", TAURI_AUTOMATION: "true", TAURI_WEBVIEW_AUTOMATION: "true" }, stdio: "ignore" });
  try {
    await attendre(700);
    const s = (await pilote("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: binaire, args: [] } } } })) as { sessionId: string };
    const js = (code: string) => pilote("POST", `/session/${s.sessionId}/execute/sync`, { script: code, args: [] });
    try { return await faire(js, async (f) => writeFileSync(f, Buffer.from((await pilote("GET", `/session/${s.sessionId}/screenshot`)) as string, "base64"))); }
    finally { await pilote("DELETE", `/session/${s.sessionId}`).catch(() => undefined); }
  } finally { p.kill(); await attendre(400); }
}
async function jusqua(js: (c: string) => Promise<unknown>, condition: string): Promise<void> {
  for (let i = 0; i < 60; i++) { if (await js(`return Boolean(${condition})`)) return; await attendre(150); }
  throw new Error(`Jamais vrai : ${condition}. Page : ${String(await js("return document.body.innerText"))}`);
}
const CHAMP = "document.querySelectorAll('main input')";

test("ce qui est saisi est retrouvé après fermeture", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-é ")), photos = process.env["PHOTOS"];
  try {
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, "document.querySelector('nav button')");
      if (photos) await photo(join(photos, "fenetre-1.png"));
      await js("[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Paramètres')).click()");
      await jusqua(js, `${CHAMP}.length===3`);
      await js(`const c=${CHAMP}[0]; c.focus(); c.value='Sylvie-Zoé'; c.dispatchEvent(new Event('input',{bubbles:true})); c.dispatchEvent(new Event('change',{bubbles:true})); c.blur();`);
      await jusqua(js, "document.body.innerText.includes('Enregistré.')");
      if (photos) await photo(join(photos, "fenetre-2.png"));
    });
    await avecFenetre(donnees, async (js, photo) => {
      await jusqua(js, "document.querySelector('nav button')");
      assert.match(String(await js("return document.querySelector('main').innerText")), /(Bonjour|Bonsoir) Sylvie-Zoé/);
      if (photos) await photo(join(photos, "fenetre-3.png"));
      // Fermer pendant la frappe : la valeur est gardée.
      await js("[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Paramètres')).click()");
      await jusqua(js, `${CHAMP}.length===3`);
      const refus = await js("return fetch('https://example.com').then(()=>'ouvert',()=>'fermé')");
      assert.equal(refus, "fermé", "aucun accès au réseau");
      await js(`const c=${CHAMP}[1]; c.focus(); c.value='Martin'; c.dispatchEvent(new Event('input',{bubbles:true})); setTimeout(()=>window.__TAURI_INTERNALS__.invoke('plugin:window|close',{label:'main'}),50);`);
      await attendre(1500);
    });
    await avecFenetre(donnees, async (js) => {
      await jusqua(js, "document.querySelector('nav button')");
      await js("[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Paramètres')).click()");
      await jusqua(js, `${CHAMP}.length===3`);
      assert.deepEqual(await js(`return [...${CHAMP}].map(c=>c.value)`), ["Sylvie-Zoé", "Martin", ""]);
    });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});
