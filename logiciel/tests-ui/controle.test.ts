/** Défauts trouvés par le contrôle de la vague 1. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { aller, atelier, NOMS_PAGES, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";

const a = atelier();
const champ = (p: Page, nom: string) => p.getByLabel(nom, { exact: true });
const NET = "Net imposable du mois";
const ouvertes = (p: Page) => p.locator("dialog[open]").count();
const auFoyer = (p: Page) => p.evaluate(() => { const e = document.activeElement; return e instanceof HTMLInputElement ? e.labels?.[0]?.textContent?.trim() : e?.textContent?.trim(); });
const app = (o = {}) => a.ouvrir({ chemin: "/tests-ui/panne.html", ...o });
const essai = (p: Page, code: string) => p.evaluate(`window.essai.${code}`);

for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["contraste forcé clair", { force: true }], ["contraste forcé sombre", { force: true, sombre: true }]] as const) test(`survol et foyer lisibles : ${nom}`, async () => {
  const p = await a.ouvrir(o); let mesures = 0;
  await p.locator("summary").click();
  for (const page of NOMS_PAGES) {
    await aller(p, page); await repos(p);
    // Un exemplaire de chaque sorte de commande, dans chacun de ses états.
    const n = await p.evaluate(() => {
      const vus = new Set<string>(); let n = 0;
      document.querySelectorAll("[data-mesure]").forEach((e) => { delete (e as HTMLElement).dataset["mesure"]; });
      for (const e of document.querySelectorAll<HTMLElement>("header button, main button:enabled, main label:has(input:enabled), summary, main input[type=text]:enabled")) {
        if (!e.getClientRects().length) continue;
        const cle = [e.className, e.dataset["genre"], e.getAttribute("aria-current"), Boolean(e.querySelector("input:checked, .alerte, .faite")), Boolean(e.closest(".ilot")), Boolean(e.closest("ol"))].join("|");
        if (!vus.has(cle)) { vus.add(cle); e.dataset["mesure"] = String(n++); }
      }
      return n;
    });
    assert.ok(n > 15, `${n} sortes`);
    for (let i = 0; i < n; i++) {
      const e = p.locator(`[data-mesure="${i}"]`), dans = `[data-mesure="${i}"]`;
      await e.hover(); await repos(p); assert.deepEqual((await contrastes(p, dans)).l, [], `${page}, survol`);
      await p.keyboard.press("Shift"); await e.evaluate((x) => { (x.querySelector("input") ?? x as HTMLElement).focus({ preventScroll: true }); }); await repos(p);
      const r = await contrastes(p, dans); mesures += r.n; assert.deepEqual(r.l, [], `${page}, foyer`);
    }
  }
  assert.ok(mesures > 80, `${mesures} mesures`);
  await p.close();
});
for (const sombre of [false, true]) test(`contraste forcé ${sombre ? "sombre" : "clair"} : toute la vitrine, fenêtre bordée`, async () => {
  const p = await a.ouvrir({ force: true, sombre });
  assert.ok(await p.evaluate(() => matchMedia("(forced-colors: active)").matches));
  await p.locator("summary").click();
  for (const n of NOMS_PAGES) { await aller(p, n); await repos(p); assert.deepEqual((await contrastes(p)).l, [], n); }
  const cartes = await p.evaluate(() => [...document.querySelectorAll(".carte")].every((e) => parseFloat(getComputedStyle(e).borderTopWidth) >= 1)); assert.ok(cartes, "bord des cartes");
  // L'élément choisi se distingue des autres.
  await aller(p, "Saisie"); await repos(p);
  const fonds = await p.evaluate(() => ["header nav button", "ol button", "main nav button"].map((s) => { const l = [...document.querySelectorAll(s)], c = l.find((e) => e.hasAttribute("aria-current")), f = (e: Element | undefined) => e && getComputedStyle(e).backgroundColor; return l.filter((e) => e !== c).some((e) => f(e) === f(c)); }));
  assert.deepEqual(fonds, [false, false, false]);
  await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click(); await repos(p);
  const bord = await p.locator("dialog[open]").evaluate((e) => { const s = getComputedStyle(e); return { l: parseFloat(s.borderTopWidth), visible: s.borderTopStyle === "solid" && s.borderTopColor !== s.backgroundColor && !/^rgba\(.*, 0\)$/.test(s.borderTopColor) }; });
  assert.ok(bord.l >= 1 && bord.visible, JSON.stringify(bord)); assert.deepEqual((await contrastes(p)).l, []);
  await p.close();
});

test("message : visible, cliquable et annoncé au-dessus d'une fenêtre ; l'erreur reste et passe avant", async () => {
  const p = await app();
  await p.getByRole("button", { name: /^Affichage/ }).click(); await repos(p);
  const d = p.getByRole("dialog"), alerte = d.getByRole("alert");
  assert.equal(await alerte.count(), 1, "la zone d'annonce existe avant le message");
  await essai(p, "echecs.push(true)"); await p.getByText("Très grande", { exact: true }).click();
  await alerte.getByText(/^Non enregistré/).waitFor(); await repos(p);
  await essai(p, `etat.message = { texte: "Message ordinaire." }`);
  await d.getByRole("status").getByText("Message ordinaire.").waitFor();
  assert.match(await alerte.innerText(), /Non enregistré/, "pas remplacée");
  const b = await alerte.getByRole("button", { name: "Fermer" }).boundingBox(); assert.ok(b && b.height >= 44);
  assert.ok(await p.evaluate(([x, y]) => Boolean(document.elementFromPoint(x ?? 0, y ?? 0)?.closest("[role=alert]")), [b.x + b.width / 2, b.y + b.height / 2]), "rien ne la couvre");
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  assert.equal(await alerte.innerText(), ""); assert.equal(await ouvertes(p), 1, "la fenêtre reste ouverte"); assert.match(await d.getByRole("status").innerText(), /ordinaire/);
  await p.close();
});
test("message d'erreur : pas de délai, atteignable au clavier, foyer rendu", async () => {
  const p = await app(); await p.clock.install(); await aller(p, "Paramètres"); await p.getByRole("button", { name: /^Assistante maternelle/ }).or(p.locator("summary", { hasText: "Assistante maternelle" })).first().click(); 
  await essai(p, "echecs.push(true)"); await champ(p, "Prénom").fill("Sylvie"); await p.keyboard.press("Enter");
  const alerte = p.getByRole("alert"); await alerte.getByText(/^Non enregistré/).waitFor();
  await p.clock.runFor(120_000); assert.match(await alerte.innerText(), /Le disque est plein/);
  await champ(p, "Employeur").focus(); for (let i = 0; i < 40 && await auFoyer(p) !== "Fermer"; i++) await p.keyboard.press("Tab"); // après tout le reste de la page
  assert.equal(await auFoyer(p), "Fermer"); await p.keyboard.press("Enter");
  assert.equal(await alerte.innerText(), ""); assert.notEqual(await p.evaluate(() => document.activeElement?.tagName), "BODY");
  await p.close();
});

test("texte : frappe protégée, Échap, espaces de fin", async () => {
  const p = await app(); await aller(p, "Paramètres"); await p.getByRole("button", { name: /^Assistante maternelle/ }).or(p.locator("summary", { hasText: "Assistante maternelle" })).first().click(); const prenom = champ(p, "Prénom");
  await prenom.fill("  Sylvie   "); await p.keyboard.press("Tab"); assert.equal(await prenom.inputValue(), "Sylvie");
  assert.equal(await p.evaluate(async () => (await (window as unknown as { essai: { disque(): Promise<{ prenom: string }> } }).essai.disque()).prenom), "Sylvie");
  await prenom.fill("Sylvie  "); await p.keyboard.press("Tab"); assert.equal(await prenom.inputValue(), "Sylvie", "même valeur, espaces retirés aussi à l'écran");
  await prenom.fill("Zoé"); await p.keyboard.press("Escape"); assert.equal(await prenom.inputValue(), "Sylvie");
  await prenom.fill("Marie"); await essai(p, `etat.dossier = { ...window.essai.etat.dossier, prenom: "Autre" }`); await p.waitForTimeout(50);
  assert.equal(await prenom.inputValue(), "Marie", "une valeur venue d'ailleurs n'écrase pas la frappe");
  await prenom.press("Escape"); assert.equal(await prenom.inputValue(), "Autre");
  await p.close();
});
test("texte incompris : retient la page et la fenêtre, un bouton l'annule", async () => {
  const p = await a.ouvrir(); await aller(p, "Saisie");
  await champ(p, NET).fill("1.850"); await aller(p, "Accueil");
  assert.equal(await p.locator("#app main").getAttribute("data-page"), "saisie"); assert.equal(await champ(p, NET).inputValue(), "1.850"); assert.equal(await auFoyer(p), NET);
  const annuler = p.getByRole("button", { name: `Annuler la frappe : ${NET}` }); assert.ok(((await annuler.boundingBox())?.height ?? 0) >= 44);
  await annuler.click(); assert.equal((await champ(p, NET).inputValue()).replace(/\s/g, " "), "1 850,40"); assert.equal(await auFoyer(p), NET);
  await aller(p, "Accueil"); assert.equal(await p.locator("#app main").getAttribute("data-page"), "accueil");
  const ouvrir = p.getByRole("button", { name: "Ouvrir une fenêtre" }), f = p.getByRole("dialog").getByLabel("Net imposable", { exact: true });
  for (const geste of ["croix", "fond", "Échap ailleurs"]) {
    await ouvrir.click(); await f.fill("12,345");
    if (geste === "croix") await p.getByRole("button", { name: "Fermer" }).click(); else if (geste === "fond") await p.mouse.click(8, 500); else { await p.getByRole("button", { name: "Enregistrer" }).focus(); await p.keyboard.press("Escape"); }
    assert.equal(await ouvertes(p), 1, geste); assert.equal(await f.inputValue(), "12,345", geste); assert.equal(await auFoyer(p), "Net imposable", geste);
    await p.keyboard.press("Escape"); assert.equal(await ouvertes(p), 1); await p.keyboard.press("Escape"); await p.locator("dialog[open]").waitFor({ state: "detached" });
  }
  await ouvrir.click(); await f.fill("12,345"); await p.getByRole("dialog").getByRole("button", { name: "Annuler", exact: true }).click(); await p.locator("dialog[open]").waitFor({ state: "detached" });
  await p.close();
});
test("texte incompris dans une partie repliée : elle se rouvre", async () => {
  const p = await a.ouvrir(); await p.locator("summary").click();
  await champ(p, "Montant dans la partie repliée").fill("abc"); await p.locator("summary").click(); await aller(p, "Années");
  assert.equal(await auFoyer(p), "Montant dans la partie repliée"); assert.ok(await champ(p, "Montant dans la partie repliée").isVisible());
  await p.close();
});
test("fenêtre : « Annuler » et la croix n'enregistrent rien, « Enregistrer » enregistre", async () => {
  const p = await a.ouvrir(), lu = async () => (await champ(p, NET).inputValue()).replace(/\s/g, " "), f = p.getByRole("dialog").getByLabel("Net imposable", { exact: true });
  for (const b of ["Annuler", "Fermer"]) { await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click(); await f.fill("77"); await p.getByRole("dialog").getByRole("button", { name: b, exact: true }).click(); await p.locator("dialog[open]").waitFor({ state: "detached" }); assert.equal(await lu(), "1 850,40", b); }
  await p.getByRole("button", { name: "Ouvrir une fenêtre" }).click(); assert.equal((await f.inputValue()).replace(/\s/g, " "), "1 850,40", "le brouillon repart de la valeur");
  await f.fill("77"); await p.getByRole("button", { name: "Enregistrer" }).click(); await p.locator("dialog[open]").waitFor({ state: "detached" }); assert.equal(await lu(), "77,00");
  await p.close();
});

test("après Entrée, tout le texte est sélectionné : la frappe suivante remplace", async () => {
  const p = await a.ouvrir();
  for (const [nom, un, deux] of [[NET, "2000", "5"], ["Arrivée", "9h", "7"]] as const) { await champ(p, nom).fill(un); await p.keyboard.press("Enter"); await p.keyboard.type(deux); assert.equal(await champ(p, nom).inputValue(), deux); await p.keyboard.press("Escape"); }
  await p.close();
});
test("heure : lecture à voix haute", async () => {
  const p = await a.ouvrir(), cdp = await p.context().newCDPSession(p);
  const lue = async (nom: string) => { const { nodes } = await cdp.send("Accessibility.getFullAXTree"), n = nodes.find((x) => x.name?.value === nom && ["spinbutton", "textbox"].includes(String(x.role?.value))); return { valeur: n?.value?.value ?? "", texte: await champ(p, nom).getAttribute("aria-valuetext") }; };
  assert.deepEqual(await lue("Départ"), { valeur: "", texte: null });
  for (const [t, v] of [["1h", "1 heure"], ["1h01", "1 heure 1"], ["0h30", "0 heure 30"], ["2h", "2 heures"]] as const) { await champ(p, "Arrivée").fill(t); await p.keyboard.press("Tab"); assert.equal((await lue("Arrivée")).texte, v); }
  await p.close();
});
test("écrans d'arrêt : titre de niveau 1 et foyer", async () => {
  const p = await app({ chemin: "/tests-ui/panne.html?lecture=donnees-disparues" }), titre = "Les données n'ont pas pu être ouvertes";
  await p.getByRole("heading", { level: 1, name: titre }).waitFor(); assert.equal(await auFoyer(p), titre);
  await p.getByRole("button", { name: "Repartir de zéro" }).click(); await p.keyboard.press("Escape"); assert.equal(await auFoyer(p), "Repartir de zéro");
  await p.getByRole("button", { name: "Réessayer" }).click(); await p.waitForFunction((t) => document.activeElement?.textContent === t, titre);
  await essai(p, "lecture = null"); await p.getByRole("button", { name: "Réessayer" }).click(); await p.waitForFunction(() => document.activeElement?.tagName === "H1" && (document.activeElement.textContent ?? "").startsWith("Bienvenue"));
  await p.close();
});
test("prénom et titres très longs : rien ne dépasse", async () => {
  const p = await app({ largeur: 720 }), long = "Wolfeschlegelsteinhausenbergerdorffwelchevoralternwaren";
  await essai(p, `etat.dossier = { ...window.essai.etat.dossier, prenom: "${long}", reglages: { ...window.essai.etat.dossier.reglages, tailleTexte: "tres-grande" } }`); await repos(p);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("main p, main b, main h1, main h2")].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right > document.documentElement.clientWidth; }).map((e) => e.textContent)), []);
  const v = await a.ouvrir({ largeur: 720, taille: "tres-grande" });
  const larges = await v.evaluate((t) => { const l = [document.querySelector(".carte h2"), document.querySelector("summary .titre")]; return l.map((e) => { if (!e) return "absent"; e.textContent = t; const c = e.closest(".carte, details")?.getBoundingClientRect().right ?? 0, r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right <= c; }); }, long + long);
  assert.deepEqual(larges, [true, true]);
  await p.close(); await v.close();
});
