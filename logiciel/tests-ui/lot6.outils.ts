/** Communs aux essais du lot 6. */
import { after } from "node:test";
import type { Page } from "playwright";
import type { Atelier, Options } from "./atelier.ts";

type Etape = "presences" | "salaire" | "bilan";
export interface Ici extends Options { date?: string; annee?: number; mois?: number; etape?: Etape }
export const essai = <T = unknown>(p: Page, code: string): Promise<T> => p.evaluate(`(() => { const essai = window.essai, etat = essai.etat, o = etat.saisie; return ${code}; })()`);
const externes: string[] = [];
after(() => { if (externes.length) throw new Error(`Ressources externes : ${externes.join(", ")}`); });
export async function ouvrir(a: Atelier, { date = "2027-01-05", annee = 2026, mois = 12, etape = "salaire", ...o }: Ici = {}): Promise<Page> {
  const p = await a.ouvrir({ ...o, chemin: `/tests-ui/lot6.html?date=${date}` });
  // atelier.ts prend les photos affichées (« blob: ») pour des ressources externes : même contrôle, en les acceptant.
  const origine = new URL(p.url()).origin; p.removeAllListeners("request");
  p.on("request", (r) => { if (![`${origine}/`, `blob:${origine}/`, "data:"].some((d) => r.url().startsWith(d))) externes.push(r.url()); });
  await p.getByRole("navigation", { name: "Menu principal" }).waitFor();
  await essai(p, `(o.ouvrir(${annee}, ${mois}, "${etape}"), etat.page = "saisie", null)`);
  await p.locator("main h2").first().waitFor();
  return p;
}
/** Les deux oublis de décembre 2026 comblés et les présences validées. */
export const completer = (p: Page) => essai(p, `o.changer((m) => {
  const jours = m.jours.map((j) => ({ ...j, presences: j.presences.map((q) => q.absent ? q : { ...q, creneaux: q.creneaux.map((c) => ({ ...c, depart: c.depart ?? 990 })) }) }));
  jours.push({ date: "2026-12-18", sansAccueil: "conges", confirme: false, presences: [], reunions: [] });
  return { ...m, jours: jours.sort((x, y) => x.date < y.date ? -1 : 1), presencesValidees: true };
})`);
/** « 1 200,96 € » avec des espaces ordinaires. */
export const net = (t: string): string => t.replace(/[\u00a0\u202f\s]+/g, " ").trim();
export const euros = (c: number): string => { const n = Math.abs(c); return `${c < 0 ? "−" : ""}${String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+$)/g, " ")},${String(n % 100).padStart(2, "0")} €`; };
export const auFoyer = (p: Page) => p.evaluate(() => { const e = document.activeElement; return net(e?.getAttribute("aria-label") ?? (e instanceof HTMLInputElement ? e.labels?.[0]?.textContent : e?.textContent) ?? ""); function net(t: string) { return t.replace(/\s+/g, " ").trim(); } });
/** Débordement sur le côté, texte coupé et commandes de moins de 44 px. */
export const defauts = (p: Page) => p.evaluate(() => {
  const l: string[] = [], racine = document.querySelector("dialog[open]") ?? document.querySelector("main .contenu") ?? document.body;
  if (document.documentElement.scrollWidth > window.innerWidth) l.push(`page : ${document.documentElement.scrollWidth} > ${window.innerWidth}`);
  for (const e of racine.querySelectorAll<HTMLElement>("*")) {
    if (e.closest(".fantome, .lecteur, svg, .defile, .cadre") || !e.getClientRects().length) continue;
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline") l.push(`déborde : ${e.tagName}.${e.className} ${e.scrollWidth} > ${e.clientWidth}`);
    if (e.tagName === "BUTTON") { const r = e.getBoundingClientRect(); if (Math.min(r.width, r.height) < 43.5) l.push(`petit : ${e.textContent?.trim()} ${r.width}×${r.height}`); }
  }
  return l;
});
