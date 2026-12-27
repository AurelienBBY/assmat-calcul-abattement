/** Communs aux essais du lot 7. */
import type { Page } from "playwright";
import type { Atelier, Options } from "./atelier.ts";

type PartieAnnee = "mois" | "declaration" | "justificatifs";
export interface Ici extends Options { cas?: "exemple" | "complete" | "debut" | "attendus" | "sans" | "repas" | "dix" | "oubli" | "douteux" | "enfants" | "vide"; date?: string; heure?: string; annee?: number; partie?: PartieAnnee }
export const essai = <T = unknown>(p: Page, code: string): Promise<T> => p.evaluate(`(() => { const essai = window.essai, etat = essai.etat; return ${code}; })()`);
/** Sans `annee`, sur l'accueil. */
export async function ouvrir(a: Atelier, { cas = "exemple", date = "2027-01-05", heure = "10:12", annee, partie = "mois", ...o }: Ici = {}): Promise<Page> {
  const p = await a.ouvrir({ ...o, chemin: `/tests-ui/lot7.html?cas=${cas}&date=${date}&heure=${heure}` });
  await p.getByRole("navigation", { name: "Menu principal" }).waitFor();
  if (annee) { await versAnnee(p, annee, partie); }
  return p;
}
export async function versAnnee(p: Page, annee: number, partie: PartieAnnee): Promise<void> {
  await essai(p, `(etat.versAnnee(${annee}, "${partie}"), null)`);
  await p.getByRole("heading", { name: { mois: `Les mois de ${annee}`, declaration: `Déclaration ${annee + 1}, revenus de ${annee}`, justificatifs: "À garder" }[partie] }).waitFor();
}
export const bouton = (p: Page, nom: string | RegExp) => p.locator("#app main, dialog[open]").getByRole("button", { name: nom });
export const partie = (p: Page, nom: string) => p.locator("#app main").getByRole("region", { name: nom, exact: true });
/** Ce qui est vraiment gardé. */
export const disque = <T>(p: Page, quoi: string): Promise<T> => p.evaluate(`window.essai.vrai.lireDossier().then((d) => ${quoi})`) as Promise<T>;
/** « 24 332 » avec des espaces ordinaires. */
export const entier = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, " ");
/** « 1AJ : 24 332 » pour chaque case affichée. */
export const casesAffichees = (p: Page) => p.locator("#app ol .case").evaluateAll((l) => l.map((e) => (e.textContent ?? "").replace(/[\u00a0\u202f\s]+/g, " ").trim().replace(/^Case /, "")));
