/** Communs aux essais du lot 9. */
import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Atelier, Options } from "./atelier.ts";

export interface Ici extends Options { donnees?: "exemple" | "vide"; lecture?: string; doubleClic?: string; sansCopies?: boolean }
export const essai = <T = unknown>(p: Page, code: string): Promise<T> => p.evaluate(`(async () => { const essai = window.essai, etat = essai.etat, g = essai.copies.gestes; return ${code}; })()`);
export async function ouvrir(a: Atelier, { donnees, lecture, doubleClic, sansCopies, ...o }: Ici = {}): Promise<Page> {
  const q = new URLSearchParams({ ...(donnees ? { donnees } : {}), ...(lecture ? { lecture } : {}), ...(doubleClic ? { "double-clic": doubleClic } : {}), ...(sansCopies ? { "sans-copies": "" } : {}) });
  const p = await a.ouvrir({ ...o, chemin: `/tests-ui/lot9.html?${q}` });
  // Les photos contrôlées pendant la reprise s'ouvrent par des adresses « blob: » de la page elle-même.
  const origine = new URL(p.url()).origin; p.removeAllListeners("request");
  p.on("request", (r) => { if (![`${origine}/`, `blob:${origine}/`, "data:"].some((d) => r.url().startsWith(d))) throw new Error(`Ressource externe : ${r.url()}`); });
  return p;
}
export const fenetre = (p: Page) => p.locator("dialog[open]");
export const bouton = (p: Page, nom: string | RegExp) => fenetre(p).getByRole("button", { name: nom, ...(typeof nom === "string" ? { exact: true } : {}) });
/** L'évènement de fermeture d'une fenêtre arrive un peu après sa disparition et la refermerait : personne ne rouvre aussi vite. */
export async function montrer(p: Page, nom: "sauvegarde" | "reprise"): Promise<void> {
  await bientot(async () => { await essai(p, `(etat.fenetre = "${nom === "reprise" ? "module:ancien-outil" : nom}", null)`); await p.waitForTimeout(150); return (await fenetre(p).count()) === 1; }, `fenêtre « ${nom} »`);
}
export async function bientot(f: () => Promise<boolean>, quoi: string): Promise<void> { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail(quoi); }
export const net = (t: string): string => t.replace(/[\u00a0\u202f\s]+/g, " ").trim();
export const auFoyer = (p: Page) => p.evaluate(() => (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "").replace(/\s+/g, " ").trim());
export const capture = async (p: Page, nom: string): Promise<void> => { const d = process.env["PHOTOS"]; if (d) { await p.waitForTimeout(400); await p.screenshot({ path: `${d}/${nom}.png` }); } };
