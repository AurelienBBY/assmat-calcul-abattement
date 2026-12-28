import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Dossier } from "../src/core/modele.ts";
import type { Atelier, Options } from "./atelier.ts";
import { repos } from "./atelier.ts";

export interface Fenetre {
  etat: { dossier: Dossier; page: string; fenetre: string | null; vide: boolean; photos: readonly unknown[]; saisie: { annee: number; numero: number }; versParametres(p: string): void; aller(p: string): void; enregistre(): Promise<void>; enregistrer(d: Dossier, f: (s: { ecrireModules(l: Dossier["modules"]): Promise<void> }) => Promise<void>): Promise<boolean>; terminer(): Promise<void>; remplacer(d: Dossier): Promise<boolean>; ecrirePhoto(a: number, m: number, f: string, c: Uint8Array): Promise<boolean> };
  essai: { pannes: string[]; vrai: { lireDossier(): Promise<Dossier>; listerPhotos(): Promise<readonly unknown[]> }; abattement(a: number, m: number): number; core: Record<string, (...a: never[]) => unknown> };
}
export type Partie = "personne" | "enfants" | "absences" | "smic" | "logiciel";
export async function parametres(a: Atelier, partie: Partie, o: Options = {}): Promise<Page> {
  const p = await a.ouvrir({ reduit: true, ...o, taille: "normale", chemin: "/tests-ui/lot8.html" });
  // Repas et salaire majoré : montrés seulement avec leur module, essayé dans lot13.test.ts.
  await p.evaluate(async ([x, t]) => { const e = (window as unknown as Fenetre).etat, modules = [...e.dossier.modules, ...["salaire-majore", "repas-fournis"].map((id) => ({ id, actif: true, reglages: null }))]; await e.enregistrer({ ...e.dossier, modules }, (s) => s.ecrireModules(modules)); e.dossier = { ...e.dossier, reglages: { ...e.dossier.reglages, tailleTexte: t } }; e.versParametres(x); }, [partie, o.taille ?? "normale"] as const);
  await p.getByRole("heading", { level: 1, name: "Paramètres" }).waitFor(); await repos(p); return p;
}
export const premiere = (a: Atelier, o: Options = {}): Promise<Page> => a.ouvrir({ reduit: true, ...o, chemin: "/tests-ui/lot8.html?vide" });
/** La même chose à l'écran et sur l'ordinateur, puis le dossier. */
export async function dossier(p: Page): Promise<Dossier> {
  const [ecran, disque] = await p.evaluate(async () => { const { etat, essai } = window as unknown as Fenetre; await etat.enregistre(); return [etat.dossier, await essai.vrai.lireDossier()] as const; });
  assert.deepEqual(ecran, disque, "l'écran et l'ordinateur disent la même chose"); return disque;
}
export const boite = (p: Page) => p.getByRole("dialog").last();
export const ferme = (p: Page) => p.locator("dialog[open]").waitFor({ state: "detached" });
export const foyer = (p: Page) => p.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? "");
export const message = (p: Page) => p.locator("[role=status] .message").last();
/** Au-delà du délai qui écarte le second clic d'un double clic. */
export const souffler = (p: Page) => p.waitForTimeout(550);
/** Rien ne dépasse de la page ni de la fenêtre ouverte. */
export const depasse = (p: Page) => p.evaluate(() => {
  const l: string[] = [], d = document.querySelector("dialog[open]"), racine = d ?? document.documentElement, large = d ? d.getBoundingClientRect().right : innerWidth;
  if (racine.scrollWidth > racine.clientWidth + 1) l.push(`page ${racine.scrollWidth} > ${racine.clientWidth}`);
  for (const e of (d ?? document).querySelectorAll("button, input, select, p, h1, h2, h3, li, span, b")) { if (e.closest(".lecteur, .dessin, svg") || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(); if (r.width && (r.right > large + 1 || r.left < -1)) l.push(`${e.tagName} ${e.textContent?.trim().slice(0, 30)}`); }
  return l;
});
export const petites = (p: Page) => p.evaluate(() => [...(document.querySelector("dialog[open]") ?? document.querySelector(".contenu"))?.querySelectorAll("button, summary, select") ?? []].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest(".grille.nombre") && (r.height < 43.5 || r.width < 43.5); }).map((e) => `${e.textContent?.trim()} ${Math.round(e.getBoundingClientRect().height)}`));
