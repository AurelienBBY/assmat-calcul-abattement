/**
 * Ouvre le vrai logiciel compilé (Linux, WebKitWebDriver), saisit, tue le programme, le rouvre.
 * Préparer : npx tauri build --debug --no-bundle. Lancer : xvfb-run npm run test:fenetre
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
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
  } finally {
    p.kill();
    // Sur une machine chargée, le logiciel met un moment à s'arrêter et garde ses données ouvertes.
    for (let i = 0; i < 100 && spawnSync("pgrep", ["-f", binaire]).status === 0; i++) await attendre(100);
  }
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

const TEXTE = "document.body.innerText.replace(/\\s+/g,' ')";
const bouton = (nom: string) => `[...document.querySelectorAll('button,label')].find(b=>!b.disabled&&(b.getAttribute('aria-label')||b.textContent).replace(/\\s+/g,' ').includes(${JSON.stringify(nom)}))`;
type Js = (code: string) => Promise<unknown>;
const cliquer = async (js: Js, nom: string): Promise<void> => { await jusqua(js, bouton(nom)); await js(`${bouton(nom)}.click()`); };
const remplir = (js: Js, champ: string, valeur: string) => js(`const c=${champ}; c.focus(); c.value=${JSON.stringify(valeur)}; c.dispatchEvent(new Event('input',{bubbles:true})); c.dispatchEvent(new Event('change',{bubbles:true})); c.blur();`);

test("un mois entier : compléter, valider, salaire, clôture ; tout est là après réouverture", async () => {
  const donnees = mkdtempSync(join(tmpdir(), "abassmat-mois ")); let bilan = "";
  const equation = "document.querySelector('main').innerText.replace(/\\s+/g,' ').match(/Reçu.*?Reste imposable [^€]*€/)?.[0] ?? ''";
  try {
    await avecFenetre(donnees, async (js) => {
      await cliquer(js, "Charger l'exemple"); await cliquer(js, "Ouvrir la saisie"); await jusqua(js, `${TEXTE}.includes('2 jours à compléter')`);
      await cliquer(js, "Tableau"); await cliquer(js, "Saisir l'heure"); await jusqua(js, "document.activeElement.matches('main input')");
      await remplir(js, "document.activeElement", "16h30"); await jusqua(js, `${TEXTE}.includes('1 jour à compléter')`);
      await cliquer(js, "Appliquer l'horaire habituel"); await cliquer(js, "Valider les présences"); await jusqua(js, `${TEXTE}.includes('validées')`);
      await cliquer(js, "Salaire"); await jusqua(js, `${CHAMP}.length===2`); await remplir(js, `${CHAMP}[0]`, "1 850,40"); await remplir(js, `${CHAMP}[1]`, "199,50"); await jusqua(js, `${TEXTE}.includes('Salaire saisi')`);
      await cliquer(js, "Bilan"); await cliquer(js, "Clôturer"); await jusqua(js, `${TEXTE}.includes('est clôturé')`); bilan = String(await js(`return ${equation}`));
    });
    assert.match(bilan, /2 049,90 €/);
    await avecFenetre(donnees, async (js) => {
      await cliquer(js, "Ouvrir la saisie"); await cliquer(js, "Mois précédent"); await jusqua(js, `${TEXTE}.includes('clôturé')`); await cliquer(js, "Bilan"); await jusqua(js, `${TEXTE}.includes('est clôturé')`);
      assert.equal(String(await js(`return ${equation}`)), bilan);
    });
  } finally { rmSync(donnees, { recursive: true, force: true }); }
});
