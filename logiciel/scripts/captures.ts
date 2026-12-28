/**
 * Fabrique les captures de la bibliothèque : `npm run captures`, ou `npm run captures -- heures-sup` pour un seul module (« base » : le tableau).
 * Chaque capture décrite dans `presentation.captures` devient src/modules/<module>/captures/<nom>.webp, prise dans le vrai logiciel avec
 * l'exemple inventé, toujours le même jour. Une image dont la description n'existe plus est retirée.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright";
import { createServer } from "vite";
import type { Capture, Module } from "../src/modules/contrat.ts";

const RACINE = fileURLToPath(new URL("..", import.meta.url)), MODULES = join(RACINE, "src/modules");
const JOUR = "2027-01-05", ANNEE = 2026, MOIS = 12;
/** Le tableau, toujours là, montré à la première ouverture à côté des autres façons de saisir. */
const BASE: Capture = { nom: "tableau", legende: "", page: "saisie", etape: "presences", vue: "tableau", cadre: ".pile > .carte" };
const TAILLE = { width: 1180, height: 820 }, NETTETE = 1.5, QUALITE = 0.8;

/** Comme dans tests-ui/atelier.ts : variable CHROMIUM, Chromium de Playwright, ou le premier de /opt/pw-browsers. */
function navigateur(): string {
  const base = "/opt/pw-browsers", autres = existsSync(base) ? readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).map((d) => join(base, d, "chrome-linux64/chrome")) : [];
  const trouve = [process.env["CHROMIUM"] ?? "", chromium.executablePath(), ...autres].find((f) => f && existsSync(f));
  if (!trouve) throw new Error("Chromium introuvable. Indiquer son chemin dans la variable CHROMIUM.");
  return trouve;
}

interface Fenetre { etat: { remplacer(d: unknown): Promise<boolean>; message: unknown; aller(p: string): void; versMois(a: number, m: number, e?: string): void; versAnnee(a: number): void } }
async function ouvrir(page: Page, id: string, c: Capture): Promise<void> {
  await page.evaluate(async ({ id, c, JOUR, ANNEE, MOIS }) => {
    const { dossierMontre } = await import(/* @vite-ignore */ `${location.origin}/src/ui/bibliotheque/demonstration.ts`) as typeof import("../src/ui/bibliotheque/demonstration.ts");
    const { etat } = window as unknown as Fenetre;
    // Sans la marque de l'exemple : ni son bandeau, ni ce qu'il interdit (la reprise de l'ancien outil).
    const exemple = JSON.stringify(dossierMontre(id, c, JOUR as Parameters<typeof dossierMontre>[2]));
    await etat.remplacer(JSON.parse(exemple.replaceAll('"exemple-', '"capture-')));
    if (c.page === "saisie") etat.versMois(ANNEE, c.mois ?? MOIS, c.etape); else if (c.page === "annees") etat.versAnnee(ANNEE); else etat.aller(c.page);
    etat.message = null;
  }, { id, c, JOUR, ANNEE, MOIS });
  for (const nom of c.gestes ?? []) {
    // Un bouton, ou le titre d'une partie à déplier.
    const cible = page.getByRole("button", { name: nom, exact: true }).or(page.locator("summary").filter({ hasText: nom }));
    await cible.first().click();
  }
  await page.mouse.move(0, 0); await page.evaluate(() => { if (document.activeElement instanceof HTMLElement && !document.activeElement.closest("dialog")) document.activeElement.blur(); });
  await page.waitForFunction(() => document.getAnimations().length === 0);
}
async function enWebp(page: Page, png: Buffer): Promise<Buffer> {
  const texte = await page.evaluate(async ({ png, QUALITE }) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode();
    const toile = document.createElement("canvas"); toile.width = image.width; toile.height = image.height; toile.getContext("2d")?.drawImage(image, 0, 0);
    return toile.toDataURL("image/webp", QUALITE);
  }, { png: png.toString("base64"), QUALITE });
  if (!texte.startsWith("data:image/webp;base64,")) throw new Error("Ce navigateur n'écrit pas d'image WebP.");
  return Buffer.from(texte.slice(texte.indexOf(",") + 1), "base64");
}

const voulus = process.argv.slice(2), ids = readdirSync(MODULES).filter((d) => existsSync(join(MODULES, d, "module.ts"))), inconnus = voulus.filter((x) => x !== "base" && !ids.includes(x));
if (inconnus.length) throw new Error(`Module inconnu : ${inconnus.join(", ")}`);
const serveur = await createServer({ root: RACINE, logLevel: "error", cacheDir: join(RACINE, "node_modules/.vite-captures"), server: { port: 0, strictPort: false } });
await serveur.listen();
const lieu = serveur.httpServer?.address(); if (!lieu || typeof lieu === "string") throw new Error("Adresse du serveur inconnue.");
const chrome = await chromium.launch({ executablePath: navigateur() }), pannes: string[] = [];
let total = 0;
try {
  for (const id of voulus.length ? voulus : ["base", ...ids]) {
    const base = id === "base", captures = base ? [BASE] : ((await import(pathToFileURL(join(MODULES, id, "module.ts")).href)) as { default: Module }).default.presentation.captures;
    const dossier = base ? join(RACINE, "src/ui/bibliotheque/captures") : join(MODULES, id, "captures"), noms = new Set(captures.map((c) => `${c.nom}.webp`));
    mkdirSync(dossier, { recursive: true });
    for (const f of readdirSync(dossier)) if (!noms.has(f)) rmSync(join(dossier, f));
    for (const c of captures) {
      const page = await chrome.newPage({ viewport: TAILLE, deviceScaleFactor: NETTETE, colorScheme: "light", reducedMotion: "reduce", locale: "fr-FR" }); page.setDefaultTimeout(15_000);
      try {
        await page.goto(`http://localhost:${lieu.port}/?date=${JOUR}`, { timeout: 90_000 }); await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 90_000 }); // le premier lancement prépare tous les fichiers
         await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({ content: "header{position:static!important} dialog,.carte{border-radius:0!important} .aide-module{display:none!important}" }); // l'en-tête qui suit le défilement couvrirait le haut d'un cadre ; un coin rond laisserait voir ce qui est derrière ; un « ? » aurait l'air de répondre
        await ouvrir(page, id, c);
        const png = c.cadre ? await page.locator(c.cadre).first().screenshot() : await page.screenshot(), fichier = join(dossier, `${c.nom}.webp`);
        writeFileSync(fichier, await enWebp(page, png)); const poids = statSync(fichier).size; total += poids;
        console.log(`${id}/${c.nom}.webp  ${Math.round(poids / 1024)} Ko`);
      } catch (e) { pannes.push(`${id}/${c.nom} : ${e instanceof Error ? e.message.split("\n").slice(0, 4).join(" ") : String(e)}`); } finally { await page.close(); }
    }
  }
} finally { await chrome.close(); await serveur.close(); }
console.log(`Total : ${Math.round(total / 1024)} Ko`);
if (pannes.length) { console.error(`Captures impossibles :\n${pannes.join("\n")}`); process.exitCode = 1; }
