/**
 * Démarre la vitrine sur un port libre et ouvre un navigateur, puis arrête les deux.
 * Navigateur : variable CHROMIUM (chemin de l'exécutable) si elle existe, sinon celui de Playwright,
 * sinon le premier Chromium trouvé dans /opt/pw-browsers.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before } from "node:test";
import { chromium, type Browser, type Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";

const racine = fileURLToPath(new URL("..", import.meta.url));

function navigateur(): string {
  const prevu = process.env["CHROMIUM"];
  if (prevu) return prevu;
  if (existsSync(chromium.executablePath())) return chromium.executablePath();
  const base = "/opt/pw-browsers";
  const trouve = existsSync(base) ? readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).map((d) => join(base, d, "chrome-linux64/chrome")).find((f) => existsSync(f)) : undefined;
  if (!trouve) throw new Error("Chromium introuvable. Indiquer son chemin dans la variable CHROMIUM.");
  return trouve;
}

/** Politique de la fenêtre Tauri, durcie : aucun attribut « style » écrit dans une page. Seule la liaison avec Vite est ajoutée. */
function politique(): string {
  const csp = JSON.parse(readFileSync(join(racine, "src-tauri/tauri.conf.json"), "utf8")).app.security.csp as Record<string, string>;
  return Object.entries({ ...csp, "connect-src": "'self' ws:", "style-src-attr": "'none'" }).map(([k, v]) => `${k} ${v}`).join("; ");
}

export interface Options { largeur?: number; hauteur?: number; sombre?: boolean; reduit?: boolean; taille?: "normale" | "grande" | "tres-grande"; force?: boolean; chemin?: string }
export interface Atelier { ouvrir(o?: Options): Promise<Page> }

export function atelier(): Atelier {
  let serveur: ViteDevServer | undefined, chrome: Browser | undefined, adresse = "";
  const pages: { page: Page; erreurs: string[] }[] = [];
  before(async () => {
    serveur = await createServer({ root: racine, logLevel: "error", cacheDir: join(racine, "node_modules/.vite-tests-ui"), server: { port: 0, strictPort: false, headers: { "Content-Security-Policy": politique() } } });
    await serveur.listen();
    const lieu = serveur.httpServer?.address();
    if (!lieu || typeof lieu === "string") throw new Error("Adresse du serveur inconnue.");
    adresse = `http://localhost:${lieu.port}`;
    chrome = await chromium.launch({ executablePath: navigateur() });
  });
  after(async () => {
    await chrome?.close();
    await serveur?.close();
    const erreurs = pages.flatMap((p) => p.erreurs);
    if (erreurs.length) throw new Error(`Erreurs dans la page :\n${[...new Set(erreurs)].join("\n")}`);
  });
  return {
    async ouvrir(o = {}) {
      if (!chrome) throw new Error("Navigateur non démarré.");
      const page = await chrome.newPage({ viewport: { width: o.largeur ?? 1280, height: o.hauteur ?? 860 }, colorScheme: o.sombre ? "dark" : "light", reducedMotion: o.reduit ? "reduce" : "no-preference", forcedColors: o.force ? "active" : "none", locale: "fr-FR" });
      page.setDefaultTimeout(10_000);
      const erreurs: string[] = [];
      pages.push({ page, erreurs });
      page.on("pageerror", (e) => erreurs.push(String(e)));
      page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") erreurs.push(m.text()); });
      page.on("request", (r) => { if (!r.url().startsWith(adresse) && !/^(data|blob):/.test(r.url())) erreurs.push(`Ressource externe : ${r.url()}`); });
      await page.goto(adresse + (o.chemin ?? "/vitrine.html"));
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (o.taille && o.taille !== "normale") await regler(page, "Taille du texte", o.taille === "grande" ? "Grande" : "Très grande");
      return page;
    },
  };
}

/** Passe par la fenêtre « Affichage », comme l'utilisatrice. */
export async function regler(page: Page, groupe: string, choix: string): Promise<void> {
  await page.getByRole("button", { name: /^Affichage/ }).click();
  await page.getByRole("group", { name: groupe }).getByText(choix, { exact: true }).click();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
}

export const NOMS_PAGES = ["Accueil", "Saisie", "Années", "Paramètres"] as const;
export async function aller(page: Page, nom: (typeof NOMS_PAGES)[number]): Promise<void> {
  await page.getByRole("navigation", { name: "Menu principal" }).getByRole("button", { name: new RegExp(`^${nom}`) }).click();
}
/** Attend que toutes les animations soient finies. */
export async function repos(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().length === 0 && !document.querySelector(".fantome, [data-roule=avant], [data-roule=arriere]"));
}
