/**
 * La marche à suivre de l'aide (reprise/AideCopie.svelte), jouée en entier dans le vrai ancien outil, à la racine du dépôt.
 * Les gestes et les noms de boutons sont ceux que l'aide donne : si l'un change, l'autre doit suivre.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { trier, type FichierChoisi } from "../src/bascule/fichiers.ts";
import { reprendre } from "../src/bascule/ancien-outil.ts";

const racine = fileURLToPath(new URL("../../", import.meta.url)), absent = !existsSync(join(racine, "app/ctrl/backup-folder.js"));
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
let serveur: Server, chrome: Browser, adresse = "";
before(async () => {
  serveur = createServer((q, r) => { const u = decodeURIComponent((q.url ?? "/").split("?")[0] ?? "/"), f = join(racine, normalize(u === "/" ? "index.html" : u)); if (!f.startsWith(racine) || !existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f)); });
  await new Promise<void>((r) => { serveur.listen(0, "127.0.0.1", r); }); const l = serveur.address(); if (!l || typeof l === "string") throw new Error("adresse"); adresse = `http://localhost:${l.port}/`;
  const base = "/opt/pw-browsers", trouve = existsSync(base) ? readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).map((d) => join(base, d, "chrome-linux64/chrome")).find(existsSync) : undefined, ici = process.env["CHROMIUM"] ?? trouve;
  chrome = await chromium.launch(ici ? { executablePath: ici } : {});
});
after(async () => { await chrome?.close(); serveur?.close(); });

/** L'ordinateur, avec des mois et des photos déjà saisis. */
async function appareil(contenu: Record<number, { mois: number[]; photos: string[] }>): Promise<{ c: BrowserContext; p: Page }> {
  const c = await chrome.newContext({ viewport: { width: 1280, height: 860 }, locale: "fr-FR" }), p = await c.newPage(); p.setDefaultTimeout(10_000);
  // Le dossier choisi est un dossier privé du navigateur.
  await p.addInitScript(() => { Object.defineProperty(window, "showDirectoryPicker", { value: () => navigator.storage.getDirectory(), configurable: true }); });
  await p.goto(adresse);
  await p.evaluate(async (contenu) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const S = (window as any).ABMAT.storage, F = S.fiches; S.saveOnboarding({ step: 0, done: true }); S.skipInstall();
    if (!S.loadProfile()?.children?.length) S.saveProfile({ version: 2, firstName: "Sylvie", lastName: "Martin", employer: "CCAS", children: [{ id: "c1", name: "Léa", from: null, to: null, periods: [] }] });
    for (const [an, x] of Object.entries(contenu)) {
      for (const m of x.mois) { const d = S.blankMonthData(Number(an), m - 1); d.netImposable = 1000 + m; d.irf = 10; d.verified = d.done = true; S.saveMonth(S.monthKey(Number(an), m - 1), d); }
      for (const cle of x.photos) { const k = Object.assign(document.createElement("canvas"), { width: 300, height: 200 }), y = k.getContext("2d")!; y.fillStyle = `hsl(${cle.length * 40 + Number(cle.slice(5, 7)) * 30} 80% 50%)`; y.fillRect(0, 0, 300, 200); const b = await new Promise<Blob | null>((r) => { k.toBlob(r, "image/jpeg"); }); await F.put(cle, b); }
    }
  }, contenu);
  await p.reload(); await p.locator("#backup-pill").waitFor(); await p.waitForTimeout(300);
  return { c, p };
}
/** Le dossier de copie de l'ancien outil. */
const lireDossier = (p: Page): Promise<FichierChoisi[]> => p.evaluate(async () => { const d = await navigator.storage.getDirectory(), l: { nom: string; texte: string }[] = []; for await (const [nom, h] of (d as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries()) l.push({ nom, texte: await (await h.getFile()).text() }); return l.sort((a, b) => (a.nom < b.nom ? -1 : 1)); });
const poser = (p: Page, l: FichierChoisi[]): Promise<void> => p.evaluate(async (l) => { const d = await navigator.storage.getDirectory(); for (const f of l) { const deja = await d.getFileHandle(f.nom).then(() => true, () => false); if (deja) continue; const w = await (await d.getFileHandle(f.nom, { create: true })).createWritable(); await w.write(f.texte); await w.close(); } }, l);
/** Tout ce que l'ancien outil garde, photos octet par octet, sauf ses propres repères de copie. */
const etat = (p: Page): Promise<Record<string, string>> => p.evaluate(async () => {
  const r: Record<string, string> = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) ?? ""; if (!/lastMergedAt|abmat:sync|abmat:ui/.test(k)) r[k] = localStorage.getItem(k) ?? ""; }
  const F = (window as unknown as { ABMAT: { storage: { fiches: { records(a: number): Promise<{ key: string; updatedAt: string; bytes: ArrayBuffer | null }[]> } } } }).ABMAT.storage.fiches;
  for (let a = 2020; a < 2030; a++) for (const x of await F.records(a)) r[x.key] = `${x.updatedAt} ${x.bytes ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", x.bytes))].join() : "supprimée"}`;
  return r;
});
const SAISIES = { 2024: { mois: [11, 12], photos: [] }, 2025: { mois: [1, 2, 3], photos: ["2025-01:recto"] }, 2026: { mois: [1, 2], photos: [] } };
/** Étapes 1 et 2 de l'aide, refaites pour chaque année proposée par l'ancien outil. */
async function marche(p: Page): Promise<FichierChoisi[]> {
  const l: FichierChoisi[] = [], annees = p.getByRole("button", { name: /^20\d\d/ });
  await p.getByRole("button", { name: "Mon année" }).first().click(); await annees.first().waitFor(); const n = await annees.count(); assert.ok(n >= 3, "toutes les années sont proposées");
  for (let i = 0; i < n; i++) {
    await p.getByRole("button", { name: "Mon année" }).first().click(); await annees.nth(i).click(); await p.locator("#backup-pill").click();
    const recu = p.waitForEvent("download"); await p.getByRole("button", { name: "Enregistrer une copie (fichier)", exact: true }).click(); const d = await recu; l.push({ nom: d.suggestedFilename(), texte: readFileSync(await d.path(), "utf8") }); await p.keyboard.press("Escape");
  }
  return l;
}

for (const [cas, avecDossier] of [["sans copie automatique", false], ["avec une copie automatique et des fichiers vides d'un essai précédent", true]] as const) test(`l'aide suivie à la lettre, ${cas} : toutes les années, et rien ne change dans l'ancien outil`, { skip: absent }, async () => {
  const { c, p } = await appareil(SAISIES);
  if (avecDossier) {
    await p.locator("#backup-pill").click(); await p.getByRole("button", { name: "Choisir le dossier" }).click(); await p.waitForTimeout(1500);
    await poser(p, [2023, 2024, 2025].flatMap((a) => [{ nom: `abattement-assmat-${a}.json`, texte: `{"format":"abmat-year","version":2,"year":${a},"months":{},"demande":true}` }, { nom: `abattement-assmat-${a}-fiches.json`, texte: `{"format":"abmat-fiches","version":1,"year":${a},"photos":{},"demande":true}` }]));
  }
  const avant = await etat(p), dossier = await lireDossier(p), fichiers = await marche(p), t = trier(fichiers);
  assert.ok(fichiers.every((f) => /^abattement-assmat-\d{4}\.json$/.test(f.nom)), fichiers.map((f) => f.nom).join()); assert.deepEqual([t.annees.filter((a) => a.mois).map((a) => [a.annee, a.mois]), t.manquantes, t.ecartes], [[[2024, 2], [2025, 3], [2026, 2]], [], []]);
  assert.deepEqual(reprendre(t.copies, { maintenant: "2027-01-05T00:00:00.000Z", anneesDeclarees: [] }).dossier.mois.map((m) => m.netImposable), [101100, 101200, 100100, 100200, 100300, 100100, 100200]);
  assert.deepEqual(await etat(p), avant); assert.deepEqual(await lireDossier(p), dossier); await p.reload(); await p.waitForTimeout(800); assert.deepEqual(await etat(p), avant, "même après l'avoir rouvert"); await c.close();
});
