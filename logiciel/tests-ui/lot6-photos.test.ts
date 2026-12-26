/** Lot 6 : photo de la fiche de présence. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier, repos } from "./atelier.ts";
import { contrastes } from "./contraste.ts";
import { auFoyer, defauts, essai, net, ouvrir, type Ici } from "./lot6.outils.ts";

const a = atelier();
type Face = "recto" | "verso";
const fenetre = (p: Page) => p.locator("dialog[open]"), bouton = (p: Page, nom: string | RegExp) => fenetre(p).getByRole("button", { name: nom });
async function fiche(o: Ici = {}): Promise<Page> { const p = await ouvrir(a, { etape: "presences", ...o }); await p.getByRole("button", { name: "Fiche de présence" }).click(); await fenetre(p).waitFor(); return p; }
const vivantes = (p: Page) => essai<number>(p, "essai.vivantes.size");
const messages = (p: Page) => fenetre(p).locator(".zone");
const dit = (p: Page, t: string | RegExp) => messages(p).getByText(typeof t === "string" ? t.replace(/^(Recto|Verso) /, "$1 de décembre 2026 ") : t).waitFor();
const choisir = (p: Page, face: Face, name: string, buffer: Buffer, mimeType = "image/jpeg") => fenetre(p).locator(`[data-face=${face}] input`).setInputFiles({ name, mimeType, buffer });
const vignette = (p: Page, face: Face) => fenetre(p).locator(`[data-face=${face}] img`);

/** Moitié gauche rouge, moitié droite bleue, coin haut gauche vert. `sens` : ajoute un bloc EXIF avec cette orientation. */
async function image(p: Page, l: number, h: number, type: string, sens?: number): Promise<Buffer> {
  const o = await p.evaluate(async ([l, h, type]) => {
    const c = Object.assign(document.createElement("canvas"), { width: l, height: h }), x = c.getContext("2d"); if (!x) throw new Error("canvas");
    x.fillStyle = "#f00"; x.fillRect(0, 0, l / 2, h); x.fillStyle = "#00f"; x.fillRect(l / 2, 0, l / 2, h); x.fillStyle = "#0f0"; x.fillRect(0, 0, l / 4, h / 4);
    const b = await new Promise<Blob | null>((r) => { c.toBlob(r, type, 0.95); }); return [...new Uint8Array(await (b as Blob).arrayBuffer())];
  }, [l, h, type] as const);
  const brut = Buffer.from(o); if (!sens) return brut;
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, sens, 0, 0, 0, 0, 0, 0]), corps = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]), taille = corps.length + 2;
  return Buffer.concat([brut.subarray(0, 2), Buffer.from([0xff, 0xe1, taille >> 8, taille & 255]), corps, brut.subarray(2)]);
}
/** La photo gardée, décodée : taille, format et couleurs aux quatre coins (haut gauche, haut droit, bas gauche, bas droit). */
const gardee = (p: Page, face: Face, an = 2026, mois = 12) => p.evaluate(async ([face, an, mois]) => {
  const { vrai } = (window as unknown as { essai: { vrai: { lirePhoto(a: number, m: number, f: string): Promise<Uint8Array> } } }).essai;
  const o = await vrai.lirePhoto(an, mois, face).catch(() => null); if (!o) return null;
  const b = await createImageBitmap(new Blob([o.slice()])), c = new OffscreenCanvas(b.width, b.height), x = c.getContext("2d", { willReadFrequently: true }); if (!x) throw new Error("canvas"); x.drawImage(b, 0, 0);
  const nom = (i: number, j: number) => { const [r = 0, v = 0, bl = 0] = x.getImageData(i, j, 1, 1).data; return r > 180 && v < 90 ? "rouge" : v > 180 && r < 90 ? "vert" : bl > 180 && r < 90 ? "bleu" : `${r},${v},${bl}`; };
  return { l: b.width, h: b.height, png: o[0] === 0x89, octets: o.length, exif: new TextDecoder("latin1").decode(o.slice(0, 400)).includes("Exif"), coins: [nom(9, 9), nom(b.width - 9, 9), nom(9, b.height - 9), nom(b.width - 9, b.height - 9)].join(" ") };
}, [face, an, mois] as const);

test("JPEG avec orientation EXIF : redressé, réduit à 1800 px, sans son bloc EXIF", async () => {
  const p = await fiche();
  const droit = { 1: "vert bleu rouge bleu", 3: "bleu rouge bleu vert", 6: "rouge vert bleu bleu", 8: "bleu bleu vert rouge" } as const;
  for (const sens of [6, 3, 8, 1] as const) {
    await choisir(p, "recto", `photo${sens}.jpg`, await image(p, 2400, 1200, "image/jpeg", sens)); await dit(p, sens === 6 ? "Recto ajouté." : "Recto remplacé.");
    await p.waitForFunction(() => { const i = document.querySelector<HTMLImageElement>("dialog[open] [data-face=recto] img"); return i?.complete && i.naturalWidth > 0; });
    const g = await gardee(p, "recto"); assert.ok(g); assert.deepEqual([g.l, g.h], sens === 6 || sens === 8 ? [900, 1800] : [1800, 900], `sens ${sens}`); assert.equal(g.coins, droit[sens], `sens ${sens}`); assert.equal(g.exif, false); assert.ok(g.octets < 700_000);
    await p.evaluate(() => { (window as unknown as { essai: { etat: { message: unknown } } }).essai.etat.message = null; });
  }
  // Petite, mais avec un sens : redressée elle aussi.
  await choisir(p, "verso", "petite.jpg", await image(p, 400, 200, "image/jpeg", 6)); await dit(p, "Verso ajouté."); const g = await gardee(p, "verso"); assert.deepEqual([g?.l, g?.h, g?.coins], [200, 400, "rouge vert bleu bleu"]);
  await p.getByText("Les deux faces sont enregistrées.").waitFor();
  await p.close();
});
test("PNG et JPEG de taille raisonnable : gardés à l'identique ; grand PNG réduit", async () => {
  const p = await fiche();
  for (const [face, type] of [["recto", "image/png"], ["verso", "image/jpeg"]] as const) {
    const b = await image(p, 800, 600, type); await choisir(p, face, "scan", b, type); await dit(p, /ajouté/); await vignette(p, face).waitFor();
    assert.deepEqual(await p.evaluate(async (f) => [...await (window as unknown as { essai: { vrai: { lirePhoto(a: number, m: number, f: string): Promise<Uint8Array> } } }).essai.vrai.lirePhoto(2026, 12, f)], face), [...b]);
  }
  await choisir(p, "recto", "grand.png", await image(p, 3000, 1000, "image/png"), "image/png"); await dit(p, "Recto remplacé."); const g = await gardee(p, "recto"); assert.deepEqual([g?.l, g?.h, g?.png], [1800, 600, false]);
  await p.close();
});
test("fichiers refusés : une phrase utile, rien d'enregistré, la photo d'avant reste", async () => {
  const p = await fiche(), bon = await image(p, 800, 600, "image/png"), refus = fenetre(p).locator("[data-face=recto] [role=alert]");
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic", "latin1"), Buffer.alloc(64)]);
  const cas: [string, Buffer, RegExp][] = [["texte.jpg", Buffer.from("bonjour, ceci n'est pas une photo"), /n'est pas une photo lisible/], ["vide.jpg", Buffer.alloc(0), /vide/], ["coupe.png", bon.subarray(0, 20), /est incomplète/], ["fiche.pdf", Buffer.from("%PDF-1.7\n"), /est un PDF/], ["IMG_1.HEIC", heic, /HEIC de l'iPhone.*« Le plus compatible »/]];
  for (const avant of [false, true]) {
    if (avant) { await choisir(p, "recto", "bon.png", bon, "image/png"); await vignette(p, "recto").waitFor(); }
    for (const [nom, b, phrase] of cas) { await choisir(p, "recto", nom, b, "image/jpeg"); await refus.getByText(phrase).waitFor(); assert.equal((await gardee(p, "recto"))?.octets, avant ? bon.length : undefined, nom); }
  }
  // Trop lourd : refusé avant même d'être lu.
  await p.evaluate(() => { const x = document.querySelector<HTMLInputElement>("dialog[open] [data-face=recto] input"), f = new File(["x"], "enorme.jpg"); Object.defineProperty(f, "size", { value: 61 * 1024 * 1024 }); if (!x) throw new Error("champ"); Object.defineProperty(x, "files", { value: [f], configurable: true }); x.dispatchEvent(new Event("change", { bubbles: true })); });
  await refus.getByText(/trop lourd/).waitFor(); assert.equal((await gardee(p, "recto"))?.octets, bon.length);
  await p.close();
});
test("glisser une photo sur une face ; à côté, le logiciel ne change pas de page", async () => {
  const p = await fiche(), octets = [...await image(p, 640, 480, "image/jpeg")];
  const lacher = (ou: string, n = 1) => p.evaluate(([ou, octets, n]) => { const d = new DataTransfer(); for (let i = 0; i < n; i++) d.items.add(new File([new Uint8Array(octets)], `f${i}.jpg`, { type: "image/jpeg" })); const e = document.querySelector(ou); if (!e) throw new Error(ou); const o = { bubbles: true, cancelable: true, dataTransfer: d }; e.dispatchEvent(new DragEvent("dragenter", o)); const survol = document.querySelectorAll(".survol").length; const v = new DragEvent("drop", o); e.dispatchEvent(v); return { survol, retenu: v.defaultPrevented }; }, [ou, octets, n] as const);
  assert.deepEqual(await lacher("dialog[open] h2"), { survol: 0, retenu: true }); assert.equal(await gardee(p, "recto"), null);
  await lacher("[data-face=verso] .poser", 2); await fenetre(p).getByText(/un seul fichier/).waitFor(); assert.equal(await gardee(p, "verso"), null);
  await lacher("[data-face=verso] .poser"); await dit(p, "Verso ajouté."); assert.equal((await gardee(p, "verso"))?.l, 640); assert.equal(await p.locator(".survol").count(), 0);
  await p.close();
});
test("pivoter, remplacer, supprimer, annuler ; foyer jamais perdu", async () => {
  const p = await fiche(); await choisir(p, "recto", "a.png", await image(p, 800, 600, "image/png"), "image/png"); await vignette(p, "recto").waitFor();
  await assertBientot(async () => /: Recto$/.test(await auFoyer(p)), "foyer sur la face ajoutée");
  const tours = ["rouge vert bleu bleu", "bleu rouge bleu vert", "bleu bleu vert rouge", "vert bleu rouge bleu"];
  for (const [i, t] of tours.entries()) { await bouton(p, "Pivoter : Recto").focus(); await p.keyboard.press("Enter"); await assertBientot(async () => (await gardee(p, "recto"))?.coins === t, `tour ${i + 1}`); assert.equal((await gardee(p, "recto"))?.l, i % 2 ? 800 : 600); assert.equal(await auFoyer(p), "Pivoter : Recto"); }
  await choisir(p, "recto", "b.png", await image(p, 500, 500, "image/png"), "image/png"); await dit(p, "Recto remplacé."); assert.equal((await gardee(p, "recto"))?.l, 500);
  await messages(p).getByRole("button", { name: "Annuler" }).click(); await dit(p, "Recto remis."); assert.equal((await gardee(p, "recto"))?.l, 800);
  await bouton(p, "Supprimer : Recto").focus(); await p.keyboard.press("Enter"); await dit(p, "Recto supprimé."); assert.equal(await gardee(p, "recto"), null); await vignette(p, "recto").waitFor({ state: "detached" });
  await assertBientot(async () => /^Ajouter le recto/.test(await auFoyer(p)), "foyer sur « Ajouter le recto »");
  // Annuler reste possible une fois la fenêtre fermée.
  await p.keyboard.press("Escape"); await fenetre(p).waitFor({ state: "detached" }); await p.getByRole("button", { name: "Annuler", exact: true }).click(); await assertBientot(async () => (await gardee(p, "recto"))?.l === 800, "remise");
  // Une autre photo a pris la place : l'annulation ne l'écrase pas.
  await p.getByRole("button", { name: "Fiche de présence" }).click(); await bouton(p, "Supprimer : Recto").click(); await dit(p, "Recto supprimé."); const annuler = await p.evaluateHandle(() => (window as unknown as { essai: { etat: { message: { action: { faire(): void } } } } }).essai.etat.message.action);
  await choisir(p, "recto", "c.png", await image(p, 300, 300, "image/png"), "image/png"); await dit(p, "Recto ajouté."); await annuler.evaluate((x) => x.faire()); await dit(p, /La fiche a changé depuis/); assert.equal((await gardee(p, "recto"))?.l, 300);
  await p.close();
});
async function assertBientot(f: () => Promise<boolean>, quoi: string): Promise<void> { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail(quoi); }

test("pannes : ajout, suppression et lecture ; l'écran dit ce qui est vraiment gardé", async () => {
  const p = await fiche(), b = await image(p, 400, 300, "image/png"), alerte = fenetre(p).locator(".zone [role=alert]"), fermer = () => alerte.getByRole("button", { name: "Fermer" }).click();
  await essai(p, "essai.pannes.push('ecrirePhoto')"); await choisir(p, "recto", "a.png", b, "image/png"); await alerte.getByText("Photo non enregistrée. Le disque est plein.").waitFor(); assert.equal(await essai(p, "etat.photos.length"), 0); await bouton(p, "Ajouter le recto").waitFor(); await fermer();
  await choisir(p, "recto", "a.png", b, "image/png"); await vignette(p, "recto").waitFor();
  await essai(p, "essai.pannes.push('supprimerPhoto')"); await bouton(p, "Supprimer : Recto").click(); await alerte.getByText(/^Photo non supprimée/).waitFor(); assert.equal(await essai(p, "etat.photos.length"), 1); await vignette(p, "recto").waitFor(); await fermer();
  // La photo ne se lit plus au moment de l'effacer : pas d'effacement sans retour possible.
  await essai(p, "essai.pannes.push('lirePhoto')"); await bouton(p, "Supprimer : Recto").click(); await alerte.getByText(/^Photo non affichée/).waitFor(); assert.ok(await gardee(p, "recto")); await fermer();
  // Illisible dès l'ouverture : dit à sa place, remplacer et supprimer restent possibles.
  await p.keyboard.press("Escape"); await essai(p, "essai.pannes.push('lirePhoto')"); await p.getByRole("button", { name: "Fiche de présence" }).click(); await fenetre(p).getByText("Cette photo n'a pas pu être affichée.").waitFor(); await fermer(); await p.waitForTimeout(150); assert.equal(await alerte.innerText(), "", "pas redemandée sans fin");
  assert.equal(await bouton(p, "Pivoter : Recto").count(), 0); await bouton(p, "Supprimer : Recto").click(); await dit(p, "Recto supprimé."); assert.equal(await gardee(p, "recto"), null);
  // Une panne de photo n'emporte pas une saisie en attente derrière elle.
  const r = await p.evaluate(async () => { const { etat, pannes, vrai } = (window as unknown as { essai: { etat: { ecrirePhoto(a: number, m: number, f: string, o: Uint8Array): Promise<boolean>; saisie: { changer(f: (m: object) => object): boolean }; terminer(): Promise<void> }; pannes: string[]; vrai: { lireDossier(): Promise<{ mois: { annee: number; mois: number; netImposable: number }[] }> } } }).essai; pannes.push("ecrirePhoto"); const x = etat.ecrirePhoto(2026, 12, "recto", new Uint8Array(3)); etat.saisie.changer((m) => ({ ...m, netImposable: 4242 })); const ok = await x; await etat.terminer(); return [ok, (await vrai.lireDossier()).mois.find((m) => m.annee === 2026 && m.mois === 12)?.netImposable]; });
  assert.deepEqual(r, [false, 4242]);
  await p.close();
});
test("vue agrandie : zoom et déplacement, souris et clavier", async () => {
  const p = await fiche(); await choisir(p, "recto", "a.png", await image(p, 1600, 1200, "image/png"), "image/png"); await vignette(p, "recto").waitFor();
  await bouton(p, "Agrandir : Recto").focus(); await p.keyboard.press("Enter"); const cadre = fenetre(p).getByRole("group", { name: "Recto de la fiche, agrandi" }); await cadre.waitFor();
  assert.equal(await auFoyer(p), "Recto de la fiche, agrandi"); await fenetre(p).getByRole("heading", { name: "Recto, décembre 2026" }).waitFor(); await repos(p);
  const etat = () => cadre.evaluate((e) => ({ x: Math.round(e.scrollLeft), y: Math.round(e.scrollTop), l: Math.round((e.querySelector("img")?.getBoundingClientRect().width ?? 0) / e.clientWidth * 100) }));
  await p.keyboard.press("+"); await p.keyboard.press("+"); const z = await etat(); assert.equal(z.l, 196); assert.ok(z.x > 50, "le centre reste au centre");
  await p.keyboard.press("ArrowRight"); await assertBientot(async () => (await etat()).x > z.x, "flèche");
  const r = await cadre.boundingBox(); assert.ok(r); await p.waitForTimeout(300); const avant = await etat();
  await p.mouse.move(r.x + 200, r.y + 200); await p.mouse.down(); await p.mouse.move(r.x + 140, r.y + 150, { steps: 4 }); await p.mouse.up(); const tire = await etat(); assert.deepEqual([tire.x - avant.x, tire.y - avant.y], [60, 50]);
  await p.mouse.move(r.x + 100, r.y + 100); assert.deepEqual(await etat(), tire, "relâché");
  await p.keyboard.down("Control"); await p.mouse.wheel(0, -200); await p.keyboard.up("Control"); await assertBientot(async () => (await etat()).l > 250, "Ctrl et molette");
  await p.keyboard.press("0"); assert.equal((await etat()).l, 100); await bouton(p, "Réduire").click({ force: true }); assert.equal((await etat()).l, 100);
  for (let i = 0; i < 8; i++) await bouton(p, "Agrandir").click({ force: true }); assert.equal((await etat()).l, 500); await fenetre(p).getByText("500 %").waitFor();
  await bouton(p, "Pivoter").click(); await assertBientot(async () => (await gardee(p, "recto"))?.l === 1200, "pivote dans la vue"); await cadre.waitFor();
  await cadre.focus(); await p.keyboard.press("Escape"); await fenetre(p).getByRole("heading", { name: "Fiche de présence, décembre 2026" }).waitFor(); await assertBientot(async () => await auFoyer(p) === "Agrandir : Recto", "foyer rendu");
  await bouton(p, "Agrandir : Recto").click(); await bouton(p, "Retour").click(); await assertBientot(async () => await auFoyer(p) === "Agrandir : Recto", "foyer rendu par « Retour »");
  await p.close();
});
test("adresses blob : toutes libérées", async () => {
  const p = await fiche(); assert.equal(await vivantes(p), 0);
  for (const f of ["recto", "verso"] as const) { await choisir(p, f, "a.jpg", await image(p, 2000, 900, "image/jpeg", 6)); await vignette(p, f).waitFor(); }
  await assertBientot(async () => await vivantes(p) === 2, "une par photo");
  for (let i = 0; i < 3; i++) { const t = (await gardee(p, "recto"))?.l; await bouton(p, "Pivoter : Recto").click(); await assertBientot(async () => (await gardee(p, "recto"))?.l !== t, "tour"); }
  await choisir(p, "recto", "faux.jpg", Buffer.from("\xff\xd8\xffrien", "latin1")); await fenetre(p).getByText(/est incomplète/).waitFor();
  await assertBientot(async () => await vivantes(p) === 2, "après rotations et refus");
  await bouton(p, "Supprimer : Verso").click(); await dit(p, "Verso supprimé."); await assertBientot(async () => await vivantes(p) === 1, "après suppression");
  await p.keyboard.press("Escape"); await assertBientot(async () => await vivantes(p) === 0, "fenêtre fermée");
  // Fermée pendant la lecture : rien ne reste non plus.
  await p.getByRole("button", { name: "Fiche de présence" }).click(); await p.keyboard.press("Escape"); await p.waitForTimeout(200); assert.equal(await vivantes(p), 0);
  await p.close();
});
test("facultative et selon l'état du mois : clôturé, on peut encore l'ajouter ; année déclarée, rien ne change", async () => {
  const q = await fiche({ mois: 11 }); await choisir(q, "recto", "a.png", await image(q, 400, 300, "image/png"), "image/png"); await vignette(q, "recto").waitFor(); assert.equal(await essai(q, "o.mois.cloture"), true); assert.ok(await gardee(q, "recto", 2026, 11));
  await q.close();
  const d = await fiche({ annee: 2025, mois: 6 }); assert.equal(await bouton(d, /Ajouter|Remplacer|Supprimer|Pivoter/).count(), 0); await fenetre(d).getByText("Année 2025 déclarée : ces photos ne peuvent plus changer.").waitFor(); assert.equal(await fenetre(d).getByText("Pas de photo").count(), 2);
  await d.close();
});
for (const [nom, o] of [["clair", {}], ["sombre", { sombre: true }], ["forcé", { force: true }]] as const) test(`contraste, débordements : ${nom}`, async () => {
  const p = await fiche({ ...o, largeur: 720, hauteur: 560, taille: "tres-grande" }), juger = async (quoi: string) => { await repos(p); assert.deepEqual((await contrastes(p, "dialog[open]")).l, [], quoi); assert.deepEqual(await defauts(p), [], quoi); };
  await juger("vide"); await choisir(p, "verso", "x.jpg", Buffer.from("non")); await fenetre(p).getByText(/n'est pas une photo lisible/).waitFor(); await juger("refus");
  await choisir(p, "recto", "a.png", await image(p, 900, 600, "image/png"), "image/png"); await vignette(p, "recto").waitFor(); await bouton(p, "Pivoter : Recto").focus(); await juger("une photo");
  await bouton(p, "Agrandir : Recto").click(); await juger("agrandie"); assert.ok(net(await fenetre(p).innerText()).includes("100 %"));
  await p.close();
});
