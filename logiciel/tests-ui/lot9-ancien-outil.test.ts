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
import { chromium, type Browser, type BrowserContext, type Download, type Page } from "playwright";
import { trier, type FichierChoisi, type Tri } from "../src/bascule/fichiers.ts";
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

/** Un appareil : ses mois et ses photos, saisis avant d'avoir pensé à la moindre copie. */
async function appareil(dossier: boolean, contenu: Record<number, { mois: number[]; photos: string[] }>): Promise<{ c: BrowserContext; p: Page }> {
  const c = await chrome.newContext({ viewport: { width: dossier ? 1280 : 390, height: 860 }, locale: "fr-FR" }), p = await c.newPage(); p.setDefaultTimeout(10_000);
  // Le dossier choisi est un dossier privé du navigateur ; sans accès aux dossiers, c'est l'iPhone, Safari ou Firefox.
  await p.addInitScript((oui) => { Object.defineProperty(window, "showDirectoryPicker", { value: oui ? () => navigator.storage.getDirectory() : undefined, configurable: true }); Object.defineProperty(navigator, "canShare", { value: undefined }); }, dossier);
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
/** Le dossier de copie, lu et rempli comme le ferait l'ordinateur. */
const lireDossier = (p: Page): Promise<FichierChoisi[]> => p.evaluate(async () => { const d = await navigator.storage.getDirectory(), l: { nom: string; texte: string }[] = []; for await (const [nom, h] of (d as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries()) l.push({ nom, texte: await (await h.getFile()).text() }); return l.sort((a, b) => (a.nom < b.nom ? -1 : 1)); });
const poser = (p: Page, l: FichierChoisi[]): Promise<void> => p.evaluate(async (l) => { const d = await navigator.storage.getDirectory(); for (const f of l) { const deja = await d.getFileHandle(f.nom).then(() => true, () => false); if (deja) continue; const w = await (await d.getFileHandle(f.nom, { create: true })).createWritable(); await w.write(f.texte); await w.close(); } }, l);
/** Mêmes textes que `preparer_dossier` dans src-tauri/src/copies.rs. */
const demandes = (annees: number[]): FichierChoisi[] => annees.flatMap((a) => [
  { nom: `abattement-assmat-${a}.json`, texte: `{"format":"abmat-year","version":2,"year":${a},"months":{},"demande":true}` },
  { nom: `abattement-assmat-${a}-fiches.json`, texte: `{"format":"abmat-fiches","version":1,"year":${a},"photos":{},"demande":true}` }
]);
/** Tout ce que l'ancien outil garde, photos octet par octet, sauf ses propres repères de copie. */
const etat = (p: Page): Promise<Record<string, string>> => p.evaluate(async () => {
  const r: Record<string, string> = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) ?? ""; if (!/lastMergedAt|abmat:sync|abmat:ui/.test(k)) r[k] = localStorage.getItem(k) ?? ""; }
  const F = (window as unknown as { ABMAT: { storage: { fiches: { records(a: number): Promise<{ key: string; updatedAt: string; bytes: ArrayBuffer | null }[]> } } } }).ABMAT.storage.fiches;
  for (let a = 2020; a < 2030; a++) for (const x of await F.records(a)) r[x.key] = `${x.updatedAt} ${x.bytes ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", x.bytes))].join() : "supprimée"}`;
  return r;
});
const contenuDe = (t: Tri) => ({ annees: t.annees.filter((a) => a.mois).map((a) => [a.annee, a.mois]), photos: t.photos.map((f) => f.cle).sort() });
const pastille = async (p: Page) => { if (!(await p.getByRole("button", { name: /Reprendre une copie|Envoyer ma copie/ }).count())) await p.locator("#backup-pill").click(); };
async function choisirFichiers(p: Page, bouton: RegExp, l: FichierChoisi[]): Promise<void> { const c = p.waitForEvent("filechooser"); await p.getByRole("button", { name: bouton }).first().click(); await (await c).setFiles(l.map((f) => ({ name: f.nom, mimeType: "application/json", buffer: Buffer.from(f.texte) }))); await p.waitForTimeout(2500); }

const SAISIES = { 2024: { mois: [11, 12], photos: [] }, 2025: { mois: [1, 2, 3], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto"] }, 2026: { mois: [1, 2], photos: ["2026-02:recto"] } };
const ANNEES = [2027, 2026, 2025, 2024, 2023];
/** Étapes 2 à 10 de l'aide. */
async function marche(p: Page): Promise<Tri> {
  await pastille(p); const choisir = p.getByRole("button", { name: "Choisir le dossier" }); if (await choisir.count()) { await choisir.click(); await p.waitForTimeout(1500); }
  assert.ok((await lireDossier(p)).some((f) => /^abattement-assmat-\d{4}\.json$/.test(f.nom)), "de quoi reconnaître le dossier");
  await poser(p, demandes(ANNEES)); await pastille(p); await choisirFichiers(p, /^Reprendre une copie \(fichier\)$/, await lireDossier(p)); return trier(await lireDossier(p));
}
/** « Envoyer ma copie », sans rien d'autre. */
async function envoyer(p: Page): Promise<FichierChoisi[]> {
  const l: Promise<FichierChoisi>[] = [], recu = (d: Download): void => { l.push(d.path().then((c) => ({ nom: d.suggestedFilename(), texte: readFileSync(c, "utf8") }))); }; p.on("download", recu); await p.keyboard.press("Escape");
  await p.locator("#backup-pill").click(); await p.getByRole("button", { name: "Envoyer ma copie" }).last().click(); await p.getByRole("button", { name: "Envoyer", exact: true }).click(); await p.waitForTimeout(2000); p.off("download", recu); return Promise.all(l);
}
const remplacer = (p: Page, l: FichierChoisi[]): Promise<void> => p.evaluate(async (l) => { const d = await navigator.storage.getDirectory(); for (const f of l) { const w = await (await d.getFileHandle(f.nom, { create: true })).createWritable(); await w.write(f.texte); await w.close(); } }, l);
/** Une photo prise comme le fait l'écran de l'ancien outil : rangée, puis à envoyer. */
const prendre = (p: Page, annee: number, mois: number, couleur: string): Promise<void> => p.evaluate(async ([a, m, c]) => { const A = (window as unknown as { ABMAT: { app: { backup: { changed(l: string[]): void } }; storage: { fiches: { key(a: number, m: number, f: string): string; put(k: string, b: Blob): Promise<void> } } } }).ABMAT, k = Object.assign(document.createElement("canvas"), { width: 300, height: 200 }), x = k.getContext("2d")!; x.fillStyle = c; x.fillRect(0, 0, 300, 200); const b = await new Promise<Blob | null>((r) => { k.toBlob(r, "image/jpeg"); }); if (b) await A.storage.fiches.put(A.storage.fiches.key(a, m - 1, "recto"), b); A.app.backup.changed([`${a}-${String(m).padStart(2, "0")}-fiche`]); }, [annee, mois, couleur] as const);

test("sur l'ordinateur : tout est écrit, et rien ne change dans l'ancien outil", { skip: absent }, async () => {
  const { c, p } = await appareil(true, SAISIES), avant = await etat(p), t = await marche(p);
  assert.deepEqual(contenuDe(t), { annees: [[2024, 2], [2025, 3], [2026, 2]], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto", "2026-02:recto"] }); assert.deepEqual([t.enAttente, t.sansPhotos, t.manquantes, t.ecartes], [[], [2024], [], []]);
  assert.deepEqual(reprendre(t.copies, { maintenant: "2027-01-05T00:00:00.000Z", anneesDeclarees: [] }).dossier.mois.map((m) => m.netImposable), [101100, 101200, 100100, 100200, 100300, 100100, 100200]);
  assert.deepEqual(await etat(p), avant); await p.reload(); await p.waitForTimeout(800); assert.deepEqual(await etat(p), avant, "même après l'avoir rouvert"); await c.close();
});
test("étape de reprise sautée, puis usage normal : le logiciel ne laisse pas continuer", { skip: absent }, async () => {
  const { c, p } = await appareil(true, SAISIES); await pastille(p); await p.getByRole("button", { name: "Choisir le dossier" }).click(); await p.waitForTimeout(1500); await poser(p, demandes(ANNEES));
  await p.evaluate(() => { const A = (window as unknown as { ABMAT: { app: { loadMonth(a: number, m: number): { netImposable: number }; saveMonth(d: unknown): void } } }).ABMAT.app, d = A.loadMonth(2025, 4); d.netImposable = 500; A.saveMonth(d); }); await prendre(p, 2026, 1, "red"); await p.waitForTimeout(1500);
  const t = trier(await lireDossier(p)); assert.ok(t.enAttente.includes(2024), JSON.stringify(t.enAttente)); assert.ok(t.sansPhotos.includes(2025), "ses photos sont demandées, bien que l'année vienne d'être réécrite"); await c.close();
});
test("téléphone et ordinateur : la copie envoyée normalement, puis l'ordinateur ; aucun des deux ne perd rien", { skip: absent }, async () => {
  const ordi = await appareil(true, SAISIES); await pastille(ordi.p); await ordi.p.getByRole("button", { name: "Choisir le dossier" }).click(); await ordi.p.waitForTimeout(1500);
  const tel = await appareil(false, { 2025: { mois: [4], photos: ["2025-01:recto"] } }); await prendre(tel.p, 2025, 4, "blue"); const avantTel = await etat(tel.p), avantOrdi = await etat(ordi.p), envoi = await envoyer(tel.p); assert.ok(envoi.some((f) => f.nom.endsWith("-fiches.json")), "une photo prise part avec l'envoi suivant"); assert.deepEqual(await etat(tel.p), avantTel);
  await remplacer(ordi.p, envoi); const t = await marche(ordi.p), apres = await etat(ordi.p);
  assert.deepEqual(contenuDe(t), { annees: [[2024, 2], [2025, 4], [2026, 2]], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto", "2025-04:recto", "2026-02:recto"] });
  // Chez l'ordinateur : rien ne disparaît, rien n'est daté d'aujourd'hui, et seul du plus récent remplace.
  for (const [k, v] of Object.entries(avantOrdi)) if (/^\d{4}-\d\d:/.test(k)) { assert.ok(apres[k] && !apres[k].includes("supprimée"), k); assert.ok(apres[k] === v || (apres[k] === avantTel[k] && apres[k] > v), k); }
  await tel.c.close(); await ordi.c.close();
});
test("pourquoi l'aide ne fait plus toucher aux photos de l'iPhone : même tournée, une photo ancienne en remplacerait une plus récente", { skip: absent }, async () => {
  const tel = await appareil(false, { 2025: { mois: [1], photos: ["2025-01:recto"] } }), vieille = await etat(tel.p), ordi = await appareil(true, { 2025: { mois: [1], photos: ["2025-01:recto"] } }), bonne = (await etat(ordi.p))["2025-01:recto"] ?? ""; assert.ok(bonne > (vieille["2025-01:recto"] ?? ""));
  await tel.p.evaluate(async () => { const P = (window as unknown as { ABMAT: { app: { photos: { ensure(a: number, m: number): Promise<void>; turn(a: number, m: number, f: string): Promise<void> } } } }).ABMAT.app.photos; await P.ensure(2025, 0); for (let i = 0; i < 4; i++) await P.turn(2025, 0, "recto"); });
  await pastille(ordi.p); await ordi.p.getByRole("button", { name: "Choisir le dossier" }).click(); await ordi.p.waitForTimeout(1200); await remplacer(ordi.p, await envoyer(tel.p)); await marche(ordi.p); assert.notEqual((await etat(ordi.p))["2025-01:recto"], bonne, "la photo récente de l'ordinateur est perdue"); await tel.c.close(); await ordi.c.close();
});
