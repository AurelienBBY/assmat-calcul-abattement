/** Lot 6 : défauts trouvés par le contrôle de la vague 2. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { atelier } from "./atelier.ts";
import { auFoyer, completer, essai, net, ouvrir, type Ici } from "./lot6.outils.ts";

const a = atelier(), aller = (o?: Ici) => ouvrir(a, { etape: "bilan", ...o });
const bouton = (p: Page, nom: string | RegExp) => p.locator("main .contenu, dialog[open]").getByRole("button", { name: nom });
const titres = async (p: Page) => (await p.locator("#app .equation .part > span").allInnerTexts()).map(net);
const mettre = (p: Page, x: string) => essai(p, `o.changer((m) => ({ ...m, ${x} }))`);
const bientot = async (f: () => Promise<boolean>, quoi: string): Promise<void> => { for (let i = 0; i < 80; i++) { if (await f()) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail(quoi); };
const message = async (p: Page) => net((await p.locator(".zone").allInnerTexts()).join(" "));

test("1 et 2. provisoire tant que le mois n'est pas validé, prévu tant qu'il court", async () => {
  const p = await aller(); await completer(p); await mettre(p, "presencesValidees: false, netImposable: 180000, indemnites: 0");
  assert.deepEqual(await titres(p), ["Reçu", "Abattement provisoire", "Reste imposable provisoire"]);
  await mettre(p, "presencesValidees: true"); assert.deepEqual(await titres(p), ["Reçu", "Abattement", "Reste imposable"]);
  await p.close();
  // SMIC de l'année connu : seul le mois en cours rend le montant provisoire.
  const q = await aller({ date: "2026-11-10", mois: 11 }); await mettre(q, "netImposable: 180000, indemnites: 0"); assert.deepEqual((await titres(q)).slice(1), ["Abattement prévu", "Reste imposable provisoire"]);
  await q.close();
});
test("3. SMIC à vérifier ou inconnu : signalé avant et après la clôture, sans l'empêcher", async () => {
  const p = await aller({ date: "2027-01-29", annee: 2027, mois: 1 }); await mettre(p, "presencesValidees: true, netImposable: 180000, indemnites: 0");
  const ligne = p.getByRole("listitem").filter({ hasText: "SMIC 2027" }); assert.match(await ligne.innerText(), /à vérifier/); await ligne.getByRole("button", { name: /Paramètres/ }).waitFor();
  await bouton(p, "Clôturer janvier").click(); await p.getByRole("heading", { name: "Janvier 2027 est clôturé" }).waitFor();
  assert.deepEqual((await titres(p)).slice(1), ["Abattement provisoire", "Reste imposable provisoire"]);
  assert.equal(await p.locator("#app").getByText(/Rien d.autre à faire/).count(), 0); await p.getByText(/Il reste à vérifier le SMIC 2027/).waitFor();
  await essai(p, "(etat.dossier = { ...etat.dossier, smicAjoutes: [{ du: '2027-01-01', montant: 1260 }] }, null)"); await p.getByText(/Rien d'autre à faire/).waitFor(); assert.deepEqual((await titres(p)).slice(1), ["Abattement", "Reste imposable"]);
  // Aucun montant connu.
  await essai(p, "(etat.dossier = { ...etat.dossier, mois: [{ ...o.mois, annee: 2022, mois: 3, cloture: false, jours: [{ date: '2022-03-01', sansAccueil: null, confirme: false, reunions: [], presences: [{ qui: { type: 'enfant', enfant: 'exemple-2' }, absent: false, creneaux: [{ arrivee: 480, depart: 1000 }] }] }] }], enfants: etat.dossier.enfants.map((e) => ({ ...e, premierJour: '2025-01-01' })) }, o.ouvrir(2022, 3, 'bilan'), null)");
  assert.match(await p.getByRole("listitem").filter({ hasText: "SMIC 2022" }).innerText(), /non connu/);
  await bouton(p, "Clôturer mars").click(); await p.getByText(/Il reste à ajouter le SMIC 2022/).waitFor(); await p.getByText("SMIC non connu.").waitFor(); assert.equal(await p.locator("#app").getByText(/Rien d.autre à faire/).count(), 0);
  await p.close();
});
test("7. clôture et réouverture : annoncées une fois enregistrées ; ancienne erreur retirée", async () => {
  const p = await aller(); await completer(p); await mettre(p, "netImposable: 180000, indemnites: 0"); await essai(p, "etat.enregistre?.().then(() => 0)");
  await essai(p, "(essai.retards.ecrireEnsemble = 600, null)"); const clos = p.getByRole("heading", { name: "Décembre 2026 est clôturé" });
  await essai(p, "essai.pannes.push('ecrireEnsemble')"); await bouton(p, "Clôturer décembre").click(); await p.waitForTimeout(200); assert.equal(await clos.count(), 0, "pas encore enregistré");
  await p.getByText(/^Non enregistré/).waitFor(); assert.equal(await clos.count(), 0); assert.equal(await auFoyer(p), "Avant de clôturer");
  await bouton(p, "Clôturer décembre").click(); await clos.waitFor(); assert.doesNotMatch(await message(p), /Non enregistré/, "l'ancienne erreur est retirée"); assert.equal(await p.locator(".tampon i").count(), 10);
  const rouvrir = async () => { await bouton(p, "Rouvrir le mois").click(); await p.getByRole("dialog").getByRole("button", { name: "Rouvrir le mois" }).click(); };
  await essai(p, "essai.pannes.push('ecrireEnsemble')"); await rouvrir(); await p.waitForTimeout(200); assert.doesNotMatch(await message(p), /est rouvert/); await p.getByText(/^Non enregistré/).waitFor(); assert.doesNotMatch(await message(p), /est rouvert/); await clos.waitFor(); assert.equal(await auFoyer(p), "Décembre 2026 est clôturé");
  await rouvrir(); await p.getByText("Décembre 2026 est rouvert.").waitFor(); assert.doesNotMatch(await message(p), /Non enregistré/); assert.equal(await auFoyer(p), "Avant de clôturer");
  await p.close();
});
test("7. montant refusé puis enregistré : l'erreur s'en va", async () => {
  const p = await aller({ etape: "salaire" }), champ = p.getByLabel("1. Net imposable du mois", { exact: true }); await essai(p, "essai.pannes.push('ecrireEnsemble')");
  await champ.fill("1700"); await champ.blur(); await p.getByText(/^Non enregistré/).waitFor(); await champ.fill("1701"); await champ.blur(); await bientot(async () => !/Non enregistré/.test(await message(p)), "erreur retirée"); assert.equal(net(await champ.inputValue()), "1 701,00");
  await p.close();
});
test("8. mois à venir", async () => {
  const p = await aller({ annee: 2027, mois: 2 }); await p.getByRole("heading", { name: "Mois à venir" }).waitFor(); assert.equal(await p.getByRole("heading", { name: "Mois en cours" }).count(), 0);
  await essai(p, "(o.ouvrir(2027, 1, 'bilan'), null)"); await p.getByRole("heading", { name: "Mois en cours" }).waitFor(); await p.close();
});

// ---------------------------------------------------------------- Photos
const fenetre = (p: Page) => p.locator("dialog[open]"), fiche = async (p: Page) => { await bouton(p, "Fiche de présence").click(); await fenetre(p).waitFor(); };
const image = async (p: Page, l: number, h: number, couleur: string, type = "image/jpeg") => Buffer.from(await p.evaluate(async ([l, h, c, t]) => { const k = Object.assign(document.createElement("canvas"), { width: l, height: h }), x = k.getContext("2d"); if (!x) throw new Error("canvas"); x.fillStyle = c; x.fillRect(0, 0, l, h); const b = await new Promise<Blob | null>((r) => { k.toBlob(r, t, 0.9); }); return [...new Uint8Array(await (b as Blob).arrayBuffer())]; }, [l, h, couleur, type] as const));
const poser = (p: Page, buffer: Buffer, face = "recto") => fenetre(p).locator(`[data-face=${face}] input`).setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer });
const gardee = (p: Page, mois: number, face = "recto"): Promise<string> => p.evaluate(async ([m, f]) => { const { vrai } = (window as unknown as { essai: { vrai: { lirePhoto(a: number, m: number, f: string): Promise<Uint8Array> } } }).essai, o = await vrai.lirePhoto(2026, m, f).catch(() => null); if (!o) return "absente"; const b = await createImageBitmap(new Blob([o.slice()])), x = new OffscreenCanvas(1, 1).getContext("2d"); if (!x) throw new Error("canvas"); x.drawImage(b, 0, 0); const [r = 0, v = 0, bl = 0] = x.getImageData(0, 0, 1, 1).data; return `${b.width} ${r > 180 ? "rouge" : bl > 180 ? "bleu" : v > 100 ? "vert" : "?"}`; }, [mois, face] as const);

test("5. deux envois sur la même face : le dernier choisi gagne, fenêtre rouverte ou non ; l'autre face n'attend pas", async () => {
  const p = await aller({ etape: "presences" }), lente = await image(p, 7000, 5000, "#f00"), vite = await image(p, 500, 400, "#00f");
  await fiche(p); await poser(p, lente); await poser(p, vite); await poser(p, vite, "verso"); await bientot(async () => await gardee(p, 12) === "500 bleu", "fenêtre ouverte"); await p.waitForTimeout(1200); assert.equal(await gardee(p, 12), "500 bleu"); assert.equal(await gardee(p, 12, "verso"), "500 bleu");
  await p.keyboard.press("Escape"); await essai(p, "(o.ouvrir(2026, 11), null)"); await fiche(p); await poser(p, lente); await p.keyboard.press("Escape"); await fiche(p); await poser(p, vite);
  await bientot(async () => await gardee(p, 11) === "500 bleu", "fenêtre rouverte"); await p.waitForTimeout(1500); assert.equal(await gardee(p, 11), "500 bleu");
  await bientot(async () => await essai<number>(p, "etat.photosEnCours.size") === 0, "plus rien en cours"); await p.close();
});
test("6. fermeture ou changement de mois pendant la préparation : photo gardée, dans le bon mois ; message qui le nomme", async () => {
  const p = await aller({ etape: "presences", mois: 10 }), lente = await image(p, 7000, 5000, "#f00"), vite = await image(p, 500, 400, "#00f");
  await fiche(p); await poser(p, vite); await bientot(async () => await gardee(p, 10) === "500 bleu", "première"); await p.waitForTimeout(100);
  await poser(p, lente); await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Mois précédent" }).click(); assert.equal(await essai(p, "o.cle"), "2026-09");
  assert.equal(await essai(p, "etat.terminer().then(() => etat.photos.length)"), 1);
  assert.equal(await gardee(p, 10), "1800 rouge"); assert.equal(await gardee(p, 9), "absente");
  assert.match(await message(p), /Recto d'octobre 2026 remplacé\./); await p.locator(".zone").getByRole("button", { name: "Annuler" }).click(); await bientot(async () => await gardee(p, 10) === "500 bleu", "annulé"); assert.equal(await gardee(p, 9), "absente");
  // Refusée après la fermeture de la fenêtre : dit quand même.
  await fiche(p); await essai(p, "(HTMLCanvasElement.prototype.toBlob = (r) => setTimeout(() => r(null), 300), null)"); await poser(p, lente); await p.keyboard.press("Escape"); await p.getByText(/^Recto de septembre 2026 non enregistré\./).waitFor();
  await p.close();
});
test("7. photo refusée par le disque puis enregistrée : l'erreur s'en va, celle de l'autre face reste", async () => {
  const p = await aller({ etape: "presences" }), b = await image(p, 500, 400, "#00f"); await fiche(p);
  await essai(p, "essai.pannes.push('ecrirePhoto')"); await poser(p, b); await p.getByText(/^Photo non enregistrée/).waitFor();
  await poser(p, b, "verso"); await bientot(async () => await gardee(p, 12, "verso") !== "absente", "verso"); assert.match(await message(p), /Photo non enregistrée/);
  await poser(p, b); await bientot(async () => await gardee(p, 12) !== "absente" && !/Photo non enregistrée/.test(await message(p)), "erreur retirée"); await p.close();
});
test("9. fichier coupé refusé ; tout ce qui n'est pas l'image est retiré", async () => {
  const p = await aller({ etape: "presences" }), jpg = await image(p, 600, 400, "#00f"), png = await image(p, 600, 400, "#00f", "image/png"); await fiche(p);
  const refus = fenetre(p).locator("[data-face=recto] [role=alert]");
  for (const b of [jpg.subarray(0, Math.floor(jpg.length * 0.6)), jpg.subarray(0, -2), png.subarray(0, -12), png.subarray(0, 60)]) { await poser(p, b); await refus.getByText(/est incomplète/).waitFor(); assert.equal(await gardee(p, 12), "absente"); await essai(p, "document.querySelectorAll('.refus').length"); await poser(p, Buffer.from("x")); await refus.getByText(/pas une photo/).waitFor(); }
  const segment = (m: number, t: string) => Buffer.concat([Buffer.from([0xff, m, (t.length + 2) >> 8, (t.length + 2) & 255]), Buffer.from(t, "latin1")]), dansJpeg = (s: Buffer) => Buffer.concat([jpg.subarray(0, 2), s, jpg.subarray(2)]);
  const crc = (o: Buffer) => { let c = ~0; for (const x of o) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const bloc = (type: string, t: string) => { const corps = Buffer.from(type + t, "latin1"), n = Buffer.alloc(4), s = Buffer.alloc(4); n.writeUInt32BE(t.length); s.writeUInt32BE(crc(corps)); return Buffer.concat([n, corps, s]); }, dansPng = (s: Buffer) => Buffer.concat([png.subarray(0, 33), s, png.subarray(33)]);
  const SECRET = "GPS-SECRET 48.1", cas: [string, Buffer][] = [["XMP", dansJpeg(segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${SECRET}`))], ["commentaire", dansJpeg(segment(0xfe, SECRET))], ["IPTC", dansJpeg(segment(0xed, SECRET))], ["après la fin", Buffer.concat([jpg, Buffer.from(SECRET)])], ["eXIf", dansPng(bloc("eXIf", `MM\0*\0\0\0\x08\0\0${SECRET}`))], ["iTXt", dansPng(bloc("tEXt", `XML\0${SECRET}`))]];
  for (const [nom, b] of cas) {
    const n = await essai<number>(p, "etat.photos.filter((x) => x.mois === 12).length"); await poser(p, b, "verso");
    await bientot(async () => { const v = await essai<number>(p, "etat.photosEnCours.size"); return v === 0 && await gardee(p, 12, "verso") !== "absente"; }, nom); assert.ok(n <= 1);
    const octets = Buffer.from(await p.evaluate(async () => [...await (window as unknown as { essai: { vrai: { lirePhoto(a: number, m: number, f: string): Promise<Uint8Array> } } }).essai.vrai.lirePhoto(2026, 12, "verso")]));
    assert.equal(octets.includes("SECRET"), false, nom); assert.equal(await gardee(p, 12, "verso"), "600 bleu", nom);
    await bouton(p, "Supprimer : Verso").click(); await bientot(async () => await gardee(p, 12, "verso") === "absente", "retirée");
  }
  await p.close();
});
