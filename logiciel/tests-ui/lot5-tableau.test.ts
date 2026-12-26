import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { etat, foyer, jour, message, resume, saisie, type Fenetre } from "./lot5-outils.ts";
const a = atelier();
const c = (p: Page, nom: string) => p.getByRole("textbox", { name: new RegExp(`^${nom}`) });
const plage = (p: Page, t: string) => p.getByRole("group", { name: "Partie du mois" }).getByText(t).click();

test("ordre de Tab : jour par jour, arrivée puis départ, d'une moitié à l'autre, puis sortie", async () => {
  const p = await saisie(a); await p.getByRole("radio", { name: /^1–15/ }).focus(); await p.keyboard.press("Tab");
  const vus: string[] = [];
  for (let i = 0; i < 400; i++) { const f = await foyer(p); if (!/décembre/.test(f) || /à compléter :|journée non saisie|^Mercredi 9/.test(f)) break; vus.push(f.replace(/, (modifié|à compléter|malade)$/, "")); await p.keyboard.press("Tab"); }
  assert.deepEqual(vus.slice(0, 7), ["Léa, mardi 1er décembre, arrivée", "Léa, mardi 1er décembre, départ", "Tom, mardi 1er décembre, arrivée", "Tom, mardi 1er décembre, départ", "Nino, mardi 1er décembre, arrivée", "Nino, mardi 1er décembre, départ", "Léa, mercredi 2 décembre, arrivée"]);
  const i = vus.indexOf("Nino, mardi 15 décembre, départ"); assert.equal(vus[i + 1], "Léa, mercredi 16 décembre, arrivée");
  assert.ok(vus.includes("Remplir avec l'horaire habituel, vendredi 18 décembre")); assert.equal(vus.at(-1), "Nino, jeudi 24 décembre, départ");
  assert.equal(new Set(vus).size, vus.length, "aucune case vue deux fois"); assert.equal(vus.length, 17 * 6 + 1);
  await p.keyboard.press("Shift+Tab"); assert.equal(await foyer(p), "Nino, jeudi 24 décembre, départ", "on revient où l'on était");
  await p.close();
});

test("toute une quinzaine au clavier, sans souris, avec Entrée", async () => {
  const p = await saisie(a); await c(p, "Léa, mardi 1er décembre, arrivée").focus();
  const dates = ["01", "02", "03", "04", "07", "08", "09", "10", "11", "14", "15"];
  for (const _ of dates) for (const t of ["845", "17:15", "9h", "16.45"]) { await p.keyboard.type(t); await p.keyboard.press("Enter"); if (t === "16.45") { await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); } }
  for (const d of dates) assert.match(await resume(p, `2026-12-${d}`), /^Léa 525-1035 \| Tom 540-1005/, d);
  assert.equal(await foyer(p), "Léa, mercredi 16 décembre, arrivée"); await p.close();
});

test("flèches : haut, bas, gauche, droite, au milieu d'un texte, et jusqu'aux autres lignes", async () => {
  const p = await saisie(a); await c(p, "Tom, vendredi 4 décembre, arrivée").focus();
  await p.keyboard.press("ArrowRight"); assert.equal(await foyer(p), "Tom, lundi 7 décembre, arrivée", "le week-end est sauté");
  await p.keyboard.press("ArrowDown"); assert.equal(await foyer(p), "Tom, lundi 7 décembre, départ");
  for (let i = 0; i < 4; i++) await p.keyboard.press("ArrowUp"); assert.match(await foyer(p), /^Absence de l'assistante maternelle, lundi 7/);
  await p.keyboard.press("ArrowUp"); assert.match(await foyer(p), /^Ouvrir lundi 7/);
  await p.keyboard.press("ArrowLeft"); assert.match(await foyer(p), /^Ouvrir vendredi 4/);
  const t = c(p, "Tom, mardi 15 décembre, arrivée"); await t.focus(); await p.keyboard.type("845"); await p.keyboard.press("ArrowLeft"); assert.match(await foyer(p), /mardi 15/, "le curseur se déplace dans le texte");
  await p.keyboard.press("End"); await p.keyboard.press("ArrowRight"); assert.equal(await foyer(p), "Tom, mercredi 16 décembre, arrivée"); assert.match(await resume(p, "2026-12-15"), /Tom 525-990/);
  await p.keyboard.press("ArrowLeft"); assert.match(await foyer(p), /^Tom, mardi 15/); await p.close();
});

test("texte incompris : gardé, expliqué, il retient ; Échap rend la valeur", async () => {
  const p = await saisie(a), x = c(p, "Tom, lundi 7 décembre, arrivée"); const avant = await resume(p, "2026-12-07");
  await x.click(); await p.keyboard.type("8h5"); await p.keyboard.press("Enter"); assert.match(await foyer(p), /^Tom, lundi 7 décembre, arrivée/, "Entrée reste");
  await p.getByText(/« 8h5 » n'est pas compris/).waitFor(); assert.equal(await x.getAttribute("aria-invalid"), "true");
  await p.keyboard.press("Tab"); assert.equal(await foyer(p), "Tom, lundi 7 décembre, départ"); assert.equal(await x.inputValue(), "8h5"); assert.equal(await resume(p, "2026-12-07"), avant);
  await plage(p, "16–31"); assert.equal(await x.inputValue(), "8h5", "changer de moitié est retenu"); assert.match(await foyer(p), /^Tom, lundi 7/);
  await p.getByRole("button", { name: "Mois suivant" }).click(); assert.equal(await etat(p, (e) => e.saisie.numero), 12);
  await x.focus(); await p.keyboard.press("Escape"); assert.equal(await x.inputValue(), "8h30"); assert.equal(await p.getByText(/n'est pas compris/).count(), 0);
  await p.keyboard.type("zz"); await p.keyboard.press("Tab"); await p.getByRole("button", { name: "Annuler la frappe" }).click(); assert.equal(await x.inputValue(), "8h30"); assert.match(await foyer(p), /^Tom, lundi 7/);
  await p.keyboard.type("CA"); await p.keyboard.press("Enter"); await p.getByText(/se notent sur la ligne « Ass. maternelle »/).waitFor(); await p.keyboard.press("Escape");
  await p.keyboard.type("9h"); await p.keyboard.press("Escape"); assert.equal(await x.inputValue(), "8h30", "Échap avant de valider"); assert.equal(await resume(p, "2026-12-07"), avant); await p.close();
});

test("codes de l'enfant : EM, retour, case vidée, foyer gardé, Annuler", async () => {
  const p = await saisie(a), x = c(p, "Léa, lundi 7 décembre, arrivée"), avant = await resume(p, "2026-12-07");
  await x.click(); await p.keyboard.type("em"); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-07"), "Léa malade | Tom 510-990"); assert.equal(await x.inputValue(), "EM"); assert.match(await foyer(p), /^Léa, lundi 7 décembre, départ/);
  await message(p).getByRole("button", { name: "Annuler" }).click(); assert.equal(await resume(p, "2026-12-07"), avant);
  await x.click(); await p.keyboard.type("EC"); await p.keyboard.press("ArrowDown"); await p.keyboard.type("16h"); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-07"), "Léa 480-960 | Tom 510-990", "une heure retire l'absence");
  await x.click(); await p.keyboard.press("Delete"); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-07"), "Léa ?-960 | Tom 510-990"); assert.equal(await x.getAttribute("placeholder"), "?");
  await p.keyboard.press("Delete"); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-07"), "Tom 510-990"); await message(p).getByText(/présence retirée/).waitFor();
  const m = c(p, "Léa, mercredi 9 décembre, arrivée"); await m.click(); await p.keyboard.type("9h"); await p.keyboard.press("Enter"); assert.match(await resume(p, "2026-12-09"), /^Léa 540-\? /, "un enfant pas attendu s'ajoute");
  await p.close();
});
test("relais : la ligne reste quand sa dernière présence est effacée", async () => {
  const p = await saisie(a);
  for (const [d, n] of [["lundi 14", "14"], ["mardi 15", "15"], ["mercredi 16", "16"], ["jeudi 17", "17"]] as const) { if (n === "16") await plage(p, "16–31"); await c(p, `Nino, ${d} décembre, arrivée`).click(); for (let i = 0; i < 2; i++) { await p.keyboard.press("Delete"); if (!i) await p.keyboard.press("ArrowDown"); else await p.keyboard.press("Enter"); } assert.doesNotMatch(await resume(p, `2026-12-${n}`), /Nino/); }
  assert.notEqual(await foyer(p), ""); const x = c(p, "Nino, lundi 21 décembre, arrivée"); await x.click(); await p.keyboard.type("10h"); await p.keyboard.press("Tab"); assert.match(await resume(p, "2026-12-21"), /\(Nino\) 600-\?/); await p.close();
});

test("ligne de l'assistante maternelle : codes, RTT refusé, retrait d'un jour d'une période", async () => {
  const p = await saisie(a), x = (d: string) => p.getByRole("textbox", { name: new RegExp(`^Absence de l'assistante maternelle, ${d} décembre`) });
  for (const [t, m] of [["ca", "conges"], ["AM", "arret"], ["fo", "formation"], ["RTT", "rtt"], ["au", "autre"]] as const) { await x("mardi 8").click(); await p.keyboard.type(t); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-08"), `sans accueil ${m}`); }
  await x("mardi 8").click(); await p.keyboard.press("Delete"); await p.keyboard.press("Tab"); assert.equal(await resume(p, "2026-12-08"), "Léa 480-1050 | Tom 510-990");
  await x("mardi 8").click(); await p.keyboard.type("EM"); await p.keyboard.press("Enter"); await p.getByText("EM et EC se notent sur la ligne de l'enfant.").waitFor(); await p.keyboard.press("Escape");
  await p.evaluate(() => { const e = (window as unknown as Fenetre).etat; e.dossier = { ...e.dossier, annees: e.dossier.annees.map((y) => ({ ...y, rtt: y.rtt && { ...y.rtt, actif: false } })) }; });
  await x("mardi 8").click(); await p.keyboard.type("RTT"); await p.keyboard.press("Enter"); await p.getByText("Aucun droit à RTT à cette date.").waitFor(); assert.equal(await x("mardi 8").inputValue(), "RTT"); await p.keyboard.press("Escape");
  await plage(p, "16–31"); await x("mardi 29").click(); await p.keyboard.press("Delete"); await p.keyboard.press("Enter"); assert.match(await resume(p, "2026-12-29"), /^Léa/); assert.equal(await resume(p, "2026-12-30"), "sans accueil conges");
  assert.deepEqual(await etat(p, (e) => e.dossier.absences.filter((y) => y.du.startsWith("2026-12") && !y.supprimeLe).map((y) => [y.du, y.au])), [["2026-12-28", "2026-12-28"], ["2026-12-30", "2026-12-31"]]);
  await message(p).getByRole("button", { name: "Annuler" }).click(); assert.equal(await resume(p, "2026-12-29"), "sans accueil conges"); await p.close();
});

test("points à compléter : aller à la case, appliquer l'horaire habituel, puis valider", async () => {
  const p = await saisie(a); await plage(p, "16–31");
  await p.getByRole("button", { name: /départ manquante \(Tom\)/ }).click(); assert.equal(await foyer(p), "Tom, mercredi 9 décembre, départ, à compléter");
  await p.keyboard.type("1630"); await p.keyboard.press("Enter"); assert.equal(await p.getByRole("button", { name: /\(Tom\)/ }).count(), 0);
  await p.getByRole("button", { name: /journée non saisie/ }).click(); await c(p, "Léa, vendredi 18 décembre, arrivée").waitFor(); assert.equal(await foyer(p), "Léa, vendredi 18 décembre, arrivée"); assert.equal(await resume(p, "2026-12-18"), "Léa 480-1050 | Tom 510-990");
  await p.getByRole("button", { name: "Valider les présences" }).click(); assert.equal(await etat(p, (e) => e.saisie.etape), "salaire"); assert.ok(await etat(p, (e) => e.dossier.mois.find((m) => m.annee === 2026 && m.mois === 12)?.presencesValidees)); await p.close();
});

test("plusieurs horaires : tous montrés, la case ouvre la fiche, rien n'est perdu", async () => {
  const p = await saisie(a);
  await p.evaluate(() => { const e = (window as unknown as Fenetre).etat, h = (x: number, y: number) => ({ arrivee: x, depart: y }); e.dossier = JSON.parse(JSON.stringify(e.dossier)); const j = e.dossier.mois.flatMap((m) => m.jours).find((x) => x.date === "2026-12-07"); (j?.presences[0] as unknown as { creneaux: unknown }).creneaux = [h(480, 600), h(660, 720), h(840, 1020)]; e.dossier = { ...e.dossier }; });
  const b = p.getByRole("button", { name: "Léa, lundi 7 décembre : 8h–10h, 11h–12h, 14h–17h. Ouvrir la journée" }); await b.focus(); await p.keyboard.press("Enter");
  await p.getByRole("dialog", { name: "Lundi 7 décembre" }).waitFor(); await p.keyboard.press("Escape"); assert.match(await foyer(p), /^Léa, lundi 7/);
  await p.keyboard.press("Tab"); await p.keyboard.type("9h"); await p.keyboard.press("Enter"); assert.equal(await resume(p, "2026-12-07"), "Léa 480-600+660-720+840-1020 | Tom 540-990"); await p.close();
});

test("lecture seule : mois clôturé, aucune case ni bouton qui échoue", async () => {
  const p = await saisie(a, { mois: [2026, 11] }); const t = p.getByRole("table");
  assert.equal(await t.getByRole("textbox").count(), 0); assert.equal(await t.getByRole("button", { name: /Ajouter|Remplir/ }).count(), 0); assert.match(await t.innerText(), /17h30/); assert.equal(await p.getByRole("button", { name: "Valider les présences" }).count(), 0);
  await t.getByRole("button").first().click(); await p.getByRole("dialog").waitFor(); await p.close();
});

test("une frappe ne redessine que sa colonne, vite, même avec six enfants", async () => {
  const p = await saisie(a);
  await p.evaluate(async () => { const e = (window as unknown as Fenetre).etat, l = e.dossier.enfants[1]; if (!l) return; e.aller("accueil"); const plus = [1, 2, 3, 4].map((n) => ({ ...l, id: `plus-${n}` as typeof l.id, prenom: `Enfant${n}` }));
    await e.remplacer({ ...e.dossier, enfants: [...e.dossier.enfants, ...plus], mois: e.dossier.mois.map((m) => (m.annee === 2026 && m.mois === 12 ? { ...m, jours: m.jours.map((j) => (j.sansAccueil ? j : { ...j, presences: [...j.presences, ...plus.map((x) => ({ qui: { type: "enfant" as const, enfant: x.id }, absent: false as const, creneaux: [{ arrivee: 510, depart: 990 }] as never }))] })) } : m)) }); e.saisie.ouvrir(2026, 12); e.aller("saisie"); });
  await plage(p, "Mois entier"); await repos(p); assert.ok(await p.getByRole("table").getByRole("textbox").count() > 200);
  await c(p, "Tom, jeudi 10 décembre, arrivée").focus();
  const r = await p.evaluate(async () => {
    const vus = new Set<string>(), o = new MutationObserver((l) => { for (const m of l) { const e = m.target instanceof Element ? m.target : m.target.parentElement; const td = e?.closest("td, th"); if (td?.closest("table")) vus.add(td.querySelector<HTMLElement>("[data-date]")?.dataset["date"] ?? "?"); } });
    o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true, attributeFilter: ["class", "title", "aria-label", "placeholder"] });
    const x = document.activeElement as HTMLInputElement, t = performance.now();
    x.value = "7h45"; x.dispatchEvent(new InputEvent("input", { bubbles: true })); x.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await new Promise((f) => { requestAnimationFrame(() => setTimeout(f, 0)); }); const ms = performance.now() - t; await new Promise((f) => { setTimeout(f, 50); }); o.disconnect(); return { vus: [...vus], ms };
  });
  assert.deepEqual(r.vus, ["2026-12-10"]); assert.ok(r.ms < 250, `${r.ms} ms`); assert.match(await resume(p, "2026-12-10"), /Tom 465-990/); assert.match(await foyer(p), /^Tom, jeudi 10 décembre, départ/);
  console.log(`  frappe : ${Math.round(r.ms)} ms, affichage compris`); await p.close();
});

test("mois entier, 1024 px, texte très grand : seul le tableau défile, la case au clavier n'est jamais cachée", async () => {
  for (const o of [{ largeur: 1024, taille: "tres-grande" }, { largeur: 1280 }, { largeur: 720, taille: "tres-grande" }, { largeur: 1024, taille: "grande" }] as const) for (const vue of ["1–15", "Mois entier"]) {
    const p = await saisie(a, o); await plage(p, vue); await repos(p);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${JSON.stringify(o)} ${vue}`);
    if (vue === "Mois entier") for (const nom of ["Tom, jeudi 24 décembre, départ", "Léa, mardi 1er décembre, arrivée"]) {
      await c(p, nom).focus(); await p.waitForTimeout(50);
      assert.ok(await p.evaluate(() => { const e = document.activeElement, r = e?.getBoundingClientRect(); return r && [[r.left + 3, r.top + 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0) === e); }), `${nom} visible, ${JSON.stringify(o)}`);
    }
    const coupes = await p.evaluate(() => [...document.querySelectorAll<HTMLInputElement>("table input")].filter((e) => e.value && e.scrollWidth > e.clientWidth + 1).map((e) => e.value)); assert.deepEqual([...new Set(coupes)], [], `heures coupées ${JSON.stringify(o)} ${vue}`);
    await p.close();
  }
});

for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé clair", { force: true }], ["forcé sombre", { force: true, sombre: true }]] as const) test(`contrastes du tableau, ${nom}`, async () => {
  const p = await saisie(a, o); let n = 0;
  await c(p, "Tom, lundi 7 décembre, arrivée").click(); await p.keyboard.type("zz"); await p.keyboard.press("Tab");
  const un = await contrastes(p); n += un.n; assert.deepEqual(un.l, []); await c(p, "Tom, lundi 7 décembre, arrivée").focus(); await p.keyboard.press("Escape");
  for (const v of ["16–31", "Mois entier"]) { await plage(p, v); await repos(p); const r = await contrastes(p); n += r.n; assert.deepEqual(r.l, [], v); }
  const actif = c(p, "Léa, vendredi 11 décembre, arrivée"); await actif.focus(); assert.deepEqual((await contrastes(p, "table")).l, []);
  if ("force" in o) { const styles = await p.evaluate(() => ["modifie", "manque", "enfant-absent"].map((k) => getComputedStyle(document.querySelector(`tbody.enfant td.${k}`) ?? document.body).outline)); assert.equal(new Set(styles).size, 3, styles.join()); }
  assert.ok(n > 200, `${n}`); await p.close();
});
test("la case ouverte garde son jour pour les autres vues", async () => {
  const p = await saisie(a); await c(p, "Tom, jeudi 10 décembre, arrivée").click(); await p.getByText("Jour par jour").click();
  assert.equal(await p.getByRole("group", { name: "Choisir un jour" }).locator("[aria-pressed=true]").getAttribute("aria-label"), "jeudi 10 décembre"); assert.ok(await jour(p, "2026-12-10")); await p.close();
});

test("une heure tapée puis un clic sur l'autre point : les deux comptent", async () => {
  const p = await saisie(a, { largeur: 720, hauteur: 1700 }); await c(p, "Tom, mercredi 9 décembre, départ").click(); await p.keyboard.type("1630");
  const b = await p.getByRole("button", { name: /journée non saisie/ }).boundingBox(); assert.ok(b); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up();
  await p.getByRole("button", { name: "Valider les présences" }).waitFor(); assert.match(await resume(p, "2026-12-09"), /Tom 510-990/); assert.match(await resume(p, "2026-12-18"), /Tom 510-990/); await p.close();
});
