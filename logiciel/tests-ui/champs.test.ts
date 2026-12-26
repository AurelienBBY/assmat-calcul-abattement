import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { aller, atelier } from "./atelier.ts";

const a = atelier();
const recu = async (p: Page) => (await p.locator("[data-essai=recu]").innerText()).replace(/[\u00a0\u202f]/g, " ");
const lu = async (p: Page, nom: string) => (await champ(p, nom).inputValue()).replace(/[\u00a0\u202f]/g, " ");
const champ = (p: Page, nom: string) => p.getByLabel(nom, { exact: true });
const taper = async (p: Page, nom: string, texte: string) => { await champ(p, nom).fill(texte); await champ(p, nom).press("Tab"); };

test("montant : textes compris, valeur en centimes et texte remis en forme", async () => {
  const p = await a.ouvrir(), nom = "Net imposable du mois";
  for (const [t, c, vu] of [["1234,5", 123450, "1 234,50"], ["1 850,41", 185041, "1 850,41"], ["0", 0, "0,00"], ["19.99", 1999, "19,99"], ["2.850,40 €", 285040, "2 850,40"]] as const) {
    await taper(p, nom, t);
    assert.match(await recu(p), new RegExp(`^montant : ${c} centimes`)); assert.equal(await lu(p, nom), vu);
  }
  await taper(p, nom, ""); assert.equal(await recu(p), "montant : vide");
  await p.close();
});
test("montant : un texte incompris reste affiché, est signalé, et la valeur ne change pas", async () => {
  const p = await a.ouvrir(), nom = "Net imposable du mois", el = champ(p, nom);
  for (const t of ["1.850", "abc", "12,345", "-5"]) {
    await taper(p, nom, t);
    assert.equal(await lu(p, nom), t); assert.equal(await el.getAttribute("aria-invalid"), "true"); assert.equal(await recu(p), "aucune");
    const id = (await el.getAttribute("aria-describedby"))?.split(" ")[0] ?? "";
    assert.match(await p.locator(`[id="${id}"]`).innerText(), /Montant non compris/);
  }
  await el.fill("12"); assert.equal(await el.getAttribute("aria-invalid"), null, "l'erreur s'efface dès que le texte est lisible");
  await el.fill("zut"); await el.press("Escape"); assert.equal(await lu(p, nom), "1 850,40");
  await p.close();
});
test("heure : textes compris", async () => {
  const p = await a.ouvrir(), nom = "Arrivée";
  for (const [t, m, vu] of [["7h45", 465, "7h45"], ["830", 510, "8h30"], ["9:05", 545, "9h05"], ["17", 1020, "17h"], ["0715", 435, "7h15"], ["8 H 20", 500, "8h20"]] as const) {
    await taper(p, nom, t);
    assert.match(await recu(p), new RegExp(`^heure : ${m} minutes`)); assert.equal(await lu(p, nom), vu);
  }
  await taper(p, nom, ""); assert.equal(await recu(p), "heure : vide");
  await p.close();
});
test("heure : texte incompris gardé, même après + ou une flèche", async () => {
  const p = await a.ouvrir(), nom = "Arrivée", el = champ(p, nom);
  for (const t of ["25h", "8h5", "midi", "8h75"]) {
    await taper(p, nom, t); assert.equal(await lu(p, nom), t); assert.equal(await el.getAttribute("aria-invalid"), "true");
    await p.getByRole("button", { name: "Arrivée : 15 minutes plus tard" }).click(); assert.equal(await lu(p, nom), t);
    await el.press("ArrowUp"); assert.equal(await lu(p, nom), t); assert.equal(await recu(p), "aucune");
  }
  await p.close();
});
test("heure : boutons et flèches", async () => {
  const p = await a.ouvrir(), el = champ(p, "Arrivée"), plus = p.getByRole("button", { name: "Arrivée : 15 minutes plus tard" }), moins = p.getByRole("button", { name: "Arrivée : 15 minutes plus tôt" });
  await plus.click(); assert.equal(await lu(p, "Arrivée"), "8h45");
  await moins.click(); await moins.click(); assert.equal(await lu(p, "Arrivée"), "8h15");
  await el.fill("832"); await el.press("ArrowUp"); assert.equal(await lu(p, "Arrivée"), "8h35");
  await el.press("ArrowDown"); assert.equal(await lu(p, "Arrivée"), "8h30");
  await el.press("Shift+ArrowUp"); assert.equal(await lu(p, "Arrivée"), "8h31");
  await el.press("Shift+ArrowDown"); await el.press("Shift+ArrowDown"); assert.equal(await lu(p, "Arrivée"), "8h29");
  await el.fill("820"); await plus.click(); assert.equal(await lu(p, "Arrivée"), "8h30", "le bouton part du texte en cours");
  // Bords de la journée : jamais de retour en arrière ni de passage au lendemain.
  await taper(p, "Arrivée", "23h50"); await plus.click(); assert.equal(await lu(p, "Arrivée"), "23h50");
  await taper(p, "Arrivée", "0h"); await moins.click(); assert.equal(await lu(p, "Arrivée"), "0h");
  // Vide : l'heure habituelle d'abord.
  await p.getByRole("button", { name: "Départ : 15 minutes plus tôt" }).click(); assert.equal(await lu(p, "Départ"), "16h30");
  assert.equal(await champ(p, "Départ").getAttribute("aria-valuetext"), "16 heures 30");
  await p.close();
});
test("choix exclusif : un seul arrêt au clavier, flèches, option inactive sautée", async () => {
  const p = await a.ouvrir(), g = p.getByRole("group", { name: "Présentation des présences" });
  await g.getByRole("radio", { name: "Semaine par semaine" }).focus();
  await p.keyboard.press("ArrowRight"); assert.ok(await g.getByRole("radio", { name: "Tableau" }).isChecked());
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft"); assert.ok(await g.getByRole("radio", { name: "Jour par jour" }).isChecked());
  await p.keyboard.press("Tab"); assert.equal(await p.evaluate(() => document.activeElement?.closest("fieldset")?.querySelector("legend")?.textContent), "Avec une option inactive");
  await p.close();
});
test("cases et partie repliable au clavier", async () => {
  const p = await a.ouvrir(), c = p.getByRole("checkbox", { name: "Semaine relue" });
  await c.focus(); await p.keyboard.press("Space"); assert.ok(await c.isChecked());
  const dedans = champ(p, "Champ dans la partie repliée");
  assert.equal(await dedans.isVisible(), false);
  await p.locator("summary").focus(); await p.keyboard.press("Enter"); await dedans.waitFor({ state: "visible" });
  await p.keyboard.press("Tab"); assert.ok(await dedans.evaluate((e) => e === document.activeElement));
  await p.close();
});
test("fondu entre pages : les vrais choix ne sont pas décochés par la copie", async () => {
  const p = await a.ouvrir();
  await aller(p, "Saisie");
  await p.getByRole("button", { name: /^Salaire/ }).click();
  assert.equal(await p.locator("#app main input[type=radio]:checked").count(), 2);
  assert.equal(await p.locator(".fantome [name], .fantome [id]").count(), 0);
  await p.close();
});
