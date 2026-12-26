import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { aller, atelier, NOMS_PAGES } from "./atelier.ts";

const a = atelier();
const foyer = (p: Page) => p.evaluate(() => { const e = document.activeElement; return e?.getAttribute("aria-label") ?? (e instanceof HTMLInputElement ? e.labels?.[0]?.textContent : e?.textContent) ?? ""; });
const dedans = (p: Page) => p.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]")));

test("fenêtre : foyer piégé dans les deux sens, Échap, foyer rendu", async () => {
  const p = await a.ouvrir(), b = p.getByRole("button", { name: "Ouvrir une fenêtre" });
  await b.focus(); await p.keyboard.press("Enter");
  const d = p.getByRole("dialog", { name: "Corriger le salaire" }); await d.waitFor();
  const vus: string[] = [];
  for (let i = 0; i < 10; i++) { await p.keyboard.press("Tab"); assert.ok(await dedans(p)); vus.push(await foyer(p)); }
  assert.deepEqual(vus.slice(0, 5), ["Fermer", "Net imposable", "Heure de la réunion", "Annuler", "Enregistrer"]);
  assert.deepEqual(vus.slice(5), vus.slice(0, 5), "la boucle recommence");
  for (let i = 0; i < 6; i++) { await p.keyboard.press("Shift+Tab"); assert.ok(await dedans(p)); }
  await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  assert.equal(await foyer(p), "Ouvrir une fenêtre");
  await p.close();
});
test("fenêtre : bouton Fermer, clic sur le fond, clic dedans", async () => {
  const p = await a.ouvrir(), ouvrir = p.getByRole("button", { name: "Ouvrir une fenêtre" }), ouverte = p.locator("dialog[open]");
  await ouvrir.click(); await p.getByRole("button", { name: "Fermer" }).click(); await ouverte.waitFor({ state: "detached" });
  await ouvrir.click(); await p.getByText("Le montant se recopie").click(); assert.equal(await ouverte.count(), 1);
  await p.mouse.click(8, 500); await ouverte.waitFor({ state: "detached" });
  await p.close();
});
test("fenêtre : Entrée enregistre le champ puis valide ; un texte incompris retient la fenêtre", async () => {
  const p = await a.ouvrir();
  await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click();
  const m = p.getByRole("dialog").getByLabel("Net imposable", { exact: true });
  await m.fill("12,345"); await p.keyboard.press("Enter");
  assert.equal(await p.locator("dialog[open]").count(), 1); assert.equal(await m.inputValue(), "12,345");
  await p.getByRole("button", { name: "Enregistrer" }).click(); // à la souris aussi
  assert.equal(await m.inputValue(), "12,345"); assert.ok(await m.evaluate((e) => e === document.activeElement));
  await m.fill("99,90"); await p.keyboard.press("Enter"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  assert.equal(await p.getByLabel("Net imposable du mois").inputValue(), "99,90");
  await p.close();
});
test("fenêtre en étapes : Retour", async () => {
  const p = await a.ouvrir();
  await p.getByRole("button", { name: "Fenêtre en deux étapes" }).click();
  assert.equal(await p.getByRole("button", { name: "Retour" }).count(), 0);
  await p.getByRole("dialog").getByRole("button", { name: /^Mars 2026/ }).click();
  await p.getByRole("dialog", { name: "Confirmer" }).waitFor();
  assert.ok(await dedans(p), "le foyer reste dans la fenêtre quand le bouton pressé disparaît");
  await p.getByRole("button", { name: "Retour" }).click(); await p.getByRole("dialog", { name: "Choisir un mois" }).waitFor();
  assert.ok(await dedans(p));
  await p.close();
});
test("message : annoncé, « Annuler » agit, disparition après le délai sauf si la souris est dessus", async () => {
  const p = await a.ouvrir(); await p.clock.install();
  const m = p.getByRole("status"), ouvrir = p.getByRole("button", { name: "Message avec « Annuler »" });
  await ouvrir.click(); assert.match(await m.innerText(), /Heure d'arrivée effacée/); assert.equal(await p.getByLabel("Arrivée", { exact: true }).inputValue(), "");
  await m.getByRole("button", { name: "Annuler" }).click(); assert.equal(await p.getByLabel("Arrivée", { exact: true }).inputValue(), "8h30"); assert.equal(await m.innerText(), "");
  await ouvrir.click(); await m.getByRole("button").hover(); await p.clock.runFor(20_000); assert.match(await m.innerText(), /effacée/);
  await p.mouse.move(5, 5); await p.clock.runFor(7_000); assert.match(await m.innerText(), /effacée/);
  await p.clock.runFor(1_500); assert.equal(await m.innerText(), "");
  await p.close();
});
test("menu : page courante annoncée, foyer gardé, tout se parcourt au clavier avec un foyer visible", async () => {
  const p = await a.ouvrir();
  for (const n of NOMS_PAGES) {
    const b = p.getByRole("navigation", { name: "Menu principal" }).getByRole("button", { name: new RegExp(`^${n}`) });
    await b.focus(); await p.keyboard.press("Enter"); assert.equal(await b.getAttribute("aria-current"), "page"); assert.ok(await b.evaluate((e) => e === document.activeElement));
  }
  await aller(p, "Saisie");
  await p.evaluate(() => { (document.activeElement as HTMLElement).blur(); window.scrollTo(0, 0); });
  let n = 0;
  for (; n < 80; n++) {
    await p.keyboard.press("Tab");
    const r = await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      // Le contour est porté par l'élément, par le texte du bouton radio ou par le cadre du champ.
      const l = [e, e.nextElementSibling, e.parentElement].filter((x) => x !== null).map((x) => getComputedStyle(x));
      return { nom: e.outerHTML.slice(0, 90), visible: l.some((s) => s.outlineStyle === "solid" && parseFloat(s.outlineWidth) >= 3) };
    });
    if (!r) break;
    assert.ok(r.visible, `foyer invisible : ${r.nom}`);
  }
  assert.ok(n > 35 && n < 80, `${n} arrêts`);
  await p.close();
});
test("changer de page depuis le contenu : le clavier repart du titre", async () => {
  const p = await a.ouvrir();
  await p.getByRole("button", { name: "Saisir décembre" }).focus(); await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.activeElement?.tagName === "H1");
  assert.match(await foyer(p), /saisie/);
  await p.close();
});
