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
/** Mêmes textes que `copie_preparer_dossier` dans src-tauri/src/copies.rs. */
export const demandes = (annees: number[]): FichierChoisi[] => annees.flatMap((a) => [
  { nom: `abattement-assmat-${a}.json`, texte: `{"format":"abmat-year","version":2,"year":${a},"months":{},"demande":true,"demandeLe":"2026-01-01T00:00:00.000Z"}` },
  { nom: `abattement-assmat-${a}-fiches.json`, texte: `{"format":"abmat-fiches","version":1,"year":${a},"photos":{},"demande":true,"demandeLe":"2026-01-01T00:00:00.000Z"}` }
]);
const contenuDe = (t: Tri) => ({ annees: t.annees.filter((a) => a.mois).map((a) => [a.annee, a.mois]), photos: t.photos.map((f) => f.cle).sort() });
const pastille = async (p: Page) => { if (!(await p.getByRole("button", { name: /Reprendre une copie|Envoyer ma copie/ }).count())) await p.locator("#backup-pill").click(); };
async function choisirFichiers(p: Page, bouton: RegExp, l: FichierChoisi[]): Promise<void> { const c = p.waitForEvent("filechooser"); await p.getByRole("button", { name: bouton }).first().click(); await (await c).setFiles(l.map((f) => ({ name: f.nom, mimeType: "application/json", buffer: Buffer.from(f.texte) }))); await p.waitForTimeout(2500); }

const SAISIES = { 2024: { mois: [11, 12], photos: [] }, 2025: { mois: [1, 2, 3], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto"] }, 2026: { mois: [1, 2], photos: ["2026-02:recto"] } };

test("sur l'ordinateur : dossier préparé, « Reprendre une copie (fichier) », tout est écrit", { skip: absent }, async () => {
  const { c, p } = await appareil(true, SAISIES);
  await pastille(p); await p.getByRole("button", { name: "Choisir le dossier" }).click(); await p.waitForTimeout(1500);
  assert.ok(!(await lireDossier(p)).some((f) => f.nom.includes("fiches")), "l'ancien outil seul n'écrit aucune photo : c'est le défaut contourné");
  const annees = [2021, 2022, 2023, 2024, 2025, 2026]; await poser(p, demandes(annees)); const avant = trier(await lireDossier(p)); assert.ok(avant.fichiers.some((f) => f.genre === "attente"));
  await pastille(p); await choisirFichiers(p, /^Reprendre une copie \(fichier\)$/, await lireDossier(p));
  const l = await lireDossier(p), t = trier(l); assert.deepEqual(contenuDe(t), { annees: [[2024, 2], [2025, 3], [2026, 2]], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto", "2026-02:recto"] });
  assert.deepEqual([t.sansPhotos, t.manquantes, t.ecartes], [[], [], []], "2024 n'a pas de photos, et on le sait"); assert.ok(l.length === 12 && t.fichiers.filter((f) => f.genre === "attente").every((f) => f.genre === "attente" && f.quoi === "photos"));
  assert.deepEqual(reprendre(t.copies, { maintenant: "2027-01-05T00:00:00.000Z", anneesDeclarees: [] }).dossier.mois.map((m) => m.netImposable), [101100, 101200, 100100, 100200, 100300, 100100, 100200]);
  // L'ancien outil lui-même n'a rien perdu.
  assert.equal(await p.evaluate(async () => (await (window as unknown as { ABMAT: { storage: { fiches: { records(a: number): Promise<{ bytes: unknown }[]> } } } }).ABMAT.storage.fiches.records(2025)).filter((r) => r.bytes).length), 3);
  await c.close();
});
test("dossier déjà partagé avec un téléphone : ce que lui seul avait écrit est gardé", { skip: absent }, async () => {
  const tel = await appareil(true, { 2025: { mois: [4], photos: ["2025-04:recto"] }, 2023: { mois: [6], photos: [] } }), exporter = (a: number) => tel.p.evaluate(async (a) => { const S = (window as unknown as { ABMAT: { storage: { buildYearExport(a: number): unknown; fiches: { exportYear(a: number): Promise<unknown> } } } }).ABMAT.storage; return [JSON.stringify(S.buildYearExport(a)), JSON.stringify(await S.fiches.exportYear(a))]; }, a);
  const [a25, p25] = await exporter(2025), [a23] = await exporter(2023); await tel.c.close();
  const { c, p } = await appareil(true, SAISIES); await poser(p, [{ nom: "abattement-assmat-2025.json", texte: a25 ?? "" }, { nom: "abattement-assmat-2025-fiches.json", texte: p25 ?? "" }, { nom: "abattement-assmat-2023.json", texte: a23 ?? "" }]);
  await pastille(p); await p.getByRole("button", { name: "Choisir le dossier" }).click(); await p.waitForTimeout(1500); await poser(p, demandes([2022, 2023, 2024, 2025, 2026])); await pastille(p); await choisirFichiers(p, /^Reprendre une copie \(fichier\)$/, await lireDossier(p));
  assert.deepEqual(contenuDe(trier(await lireDossier(p))), { annees: [[2023, 1], [2024, 2], [2025, 4], [2026, 2]], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto", "2025-04:recto", "2026-02:recto"] }); await c.close();
});
test("sur l'iPhone : une photo ajoutée puis supprimée dans chaque année, puis « Envoyer ma copie »", { skip: absent }, async () => {
  const { c, p } = await appareil(false, SAISIES), noms: FichierChoisi[] = []; p.on("download", async (d) => { noms.push({ nom: d.suggestedFilename(), texte: readFileSync(await d.path(), "utf8") }); });
  const envoyer = async () => { noms.length = 0; await p.locator("#backup-pill").click(); await p.getByRole("button", { name: "Envoyer ma copie" }).last().click(); await p.getByRole("button", { name: "Envoyer", exact: true }).click(); await p.waitForTimeout(2000); return trier(noms); };
  await p.keyboard.press("Escape"); const seul = await envoyer(); assert.equal(seul.photos.length, 0, "sans cela, aucune photo ne part");
  const image = Buffer.from(await p.evaluate(() => { const k = Object.assign(document.createElement("canvas"), { width: 80, height: 60 }); return k.toDataURL("image/jpeg").split(",")[1] ?? ""; }), "base64");
  for (const an of [2024, 2025, 2026]) {
    await p.locator("nav.bottomtabs").getByRole("button", { name: "Mon année" }).click(); await p.getByRole("button", { name: new RegExp(`^${an}`) }).first().click(); await p.locator(".tiles button").nth(11).click(); await p.waitForTimeout(400);
    const ch = p.waitForEvent("filechooser"); await p.getByRole("button", { name: "Prendre la photo" }).first().click(); await (await ch).setFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: image }); await p.getByRole("button", { name: "Supprimer" }).first().click(); await p.waitForTimeout(500);
  }
  const t = await envoyer(); assert.deepEqual(contenuDe(t), { annees: [[2024, 2], [2025, 3], [2026, 2]], photos: ["2025-01:recto", "2025-01:verso", "2025-02:recto", "2026-02:recto"] }); assert.deepEqual(t.sansPhotos, []);
  await c.close();
});
