/** Exigences communes à toute réalisation du contrat de stockage. Données inventées, hasard reproductible. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dossierVide, VERSION_DONNEES, type AbsencePrevue, type Annee, type Dossier, type Enfant, type Jour, type Mois, type MotifEnfant, type MotifSansAccueil, type Periode, type Presence, type Reglages, type Creneau, type Semaine } from "../src/core/modele.ts";
import type { Centimes, DateIso, Id, Minutes } from "../src/core/types.ts";
import { ErreurStockage, PHOTO_MAX, type CodeErreur, type Stockage } from "../src/stockage/contrat.ts";
import { hasard } from "./ancien.ts";

const P = (n: number) => String(n).padStart(2, "0");
const LE = "2026-12-26T08:00:00.000Z", APRES = "2026-12-27T09:30:15.123Z";

/** Dossier où chaque forme permise par le modèle finit par apparaître : vide, zéro, inconnu, doublon… */
export function dossierInvente(graine: number, taille: { annees: number; joursParMois: number } = { annees: 2, joursParMois: 3 }): Dossier {
  const r = hasard(graine), entier = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const parmi = <T>(l: readonly T[]): T => { const x = l[Math.floor(r() * l.length)]; if (x === undefined) throw new Error("liste vide"); return x; };
  const parfois = <T>(x: () => T, p = .3): T | null => (r() < p ? null : x());
  const liste = <T>(max: number, x: (i: number) => T): T[] => Array.from({ length: entier(0, max) }, (_, i) => x(i));
  const date = (a = entier(2015, 2030)) => `${a}-${P(entier(1, 12))}-${P(entier(1, 28))}` as DateIso;
  const minutes = () => parmi([0, 1439, entier(0, 1439), entier(400, 1200)]) as Minutes, euros = () => parmi([0, 1, entier(0, 300000)]) as Centimes;
  const suivi = () => ({ modifieLe: parmi([LE, APRES]), supprimeLe: parfois(() => APRES, .8) });
  const texte = () => parmi(["Léa", "", "Zoé-Lou", "  d'Arc ", "l'été ; DROP", "名前 🚂", "é", "a\nb\t\"\\"]);
  const creneau = (): Creneau => ({ arrivee: parfois(minutes, .15), depart: parfois(minutes, .15) });
  const periode = (): Periode => ({ du: date(), au: parfois(date) });
  const semaine = (): Semaine => [parfois(creneau), parfois(creneau), parfois(creneau), parfois(creneau), parfois(creneau)];
  const enfants: Enfant[] = Array.from({ length: entier(2, 5) }, (_, i) => ({
    // Identifiants volontairement hors de l'ordre alphabétique : seul l'ordre de la liste compte.
    id: `enfant-${(i * 7 + 3) % 10}-${graine}` as Id, prenom: texte(), premierJour: parfois(date), dernierJour: parfois(date),
    horaires: liste(3, () => ({ du: parfois(date), semaine: semaine() })), salaireMajore: liste(2, periode), repasFournis: liste(2, periode),
    ancienId: parfois(() => `c${i + 1}`), ...suivi()
  }));
  const ids = enfants.map((e) => e.id);
  const presence = (): Presence => {
    const qui: Presence["qui"] = r() < .8 ? { type: "enfant", enfant: parmi(ids) } : { type: "relais", prenom: texte(), ancienId: parfois(() => "r1") };
    return r() < .25 ? { qui, absent: true, motif: parmi<MotifEnfant>(["malade", "conges", "autre", "inconnu"]) } : { qui, absent: false, creneaux: liste(3, creneau) };
  };
  const jour = (d: DateIso): Jour => ({ date: d, sansAccueil: parfois(() => parmi<MotifSansAccueil>(["conges", "arret", "formation", "rtt", "autre", "inconnu"]), .85), presences: liste(5, presence), reunions: r() < .2 ? liste(2, creneau) : [] });
  const annees: Annee[] = [], mois: Mois[] = [];
  for (let a = 2025; a < 2025 + taille.annees; a++) {
    annees.push({ annee: a, declaree: r() < .5, regleSmic: parmi(["janvier", "jour"]), smicImpose: parfois(() => entier(1, 1300) as Centimes), rtt: parfois(() => ({ jours: parfois(() => parmi([0, 10, 2.5, 7.1])), du: date(), au: date() }), .4), ...suivi() });
    for (let m = 1; m <= 12; m++) {
      if (r() < .15) continue;
      const jours = liste(taille.joursParMois, (i) => jour(`${a}-${P(m)}-${P(i + 1)}` as DateIso));
      if (r() < .2) jours.reverse();
      mois.push({ annee: a, mois: m, netImposable: parfois(euros), indemnites: parfois(euros), presencesValidees: r() < .5, semainesRelues: liste(4, () => date(a)), cloture: r() < .5, jours, ...suivi() });
    }
  }
  return {
    version: VERSION_DONNEES, prenom: texte(), nom: texte(), employeur: texte(), enfants, annees, mois,
    absences: liste(4, (i): AbsencePrevue => ({ id: `absence-${(i * 7 + 3) % 10}` as Id, du: date(), au: date(), motif: parmi(["conges", "arret", "formation", "rtt", "autre"]), ...suivi() })),
    smicAjoutes: liste(3, () => ({ du: date(), montant: entier(1, 1500) as Centimes })),
    reglages: { tailleTexte: parmi(["normale", "grande", "tres-grande"]), animations: r() < .5, vueSaisie: parmi(["semaine", "tableau", "jour"]), chercherMisesAJour: r() < .5 }
  };
}

export const SIGNATURES = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] } as const;
/** Photo inventée : une vraie signature, puis le même octet partout. */
export function photoInventee(type: keyof typeof SIGNATURES, octets: number, remplissage: number): Uint8Array {
  const p = new Uint8Array(octets).fill(remplissage); p.set(SIGNATURES[type]); return p;
}
const refuse = (p: Promise<unknown>, code: CodeErreur) => assert.rejects(p, (e) => { assert.ok(e instanceof ErreurStockage, String(e)); assert.equal(e.code, code); assert.ok(e.message.length > 5); return true; });
const premier = <T>(l: readonly T[]): T => { const x = l[0]; if (x === undefined) throw new Error("élément attendu"); return x; };
const enfantSimple = (id: string, prenom: string): Enfant => ({ id: id as Id, prenom, premierJour: null, dernierJour: null, horaires: [], salaireMajore: [], repasFournis: [], ancienId: null, modifieLe: LE, supprimeLe: null });
const moisSimple = (annee: number, mois: number, plus: Partial<Mois> = {}): Mois => ({ annee, mois, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, jours: [], modifieLe: LE, supprimeLe: null, ...plus });
const anneeSimple = (annee: number, plus: Partial<Annee> = {}): Annee => ({ annee, declaree: false, regleSmic: "jour", smicImpose: null, rtt: null, modifieLe: LE, supprimeLe: null, ...plus });

/** Chaque exigence reçoit un stockage neuf. */
export const EXIGENCES: readonly { readonly nom: string; readonly verifier: (s: Stockage) => Promise<void> }[] = [
  { nom: "au départ, un dossier vide", verifier: async (s) => { assert.deepEqual(await s.lireDossier(), dossierVide()); assert.deepEqual(await s.listerPhotos(), []); } },

  { nom: "dossiers inventés : ce qui est lu est identique à ce qui a été écrit", verifier: async (s) => {
    for (let g = 1; g <= 8; g++) { const d = dossierInvente(g); await s.remplacerDossier(d); assert.deepEqual(await s.lireDossier(), d, `graine ${g}`); }
    await s.remplacerDossier(dossierVide()); assert.deepEqual(await s.lireDossier(), dossierVide());
  } },

  { nom: "élément par élément, le résultat est le même qu'en une fois", verifier: async (s) => {
    const d = dossierInvente(50);
    await s.ecrireIdentite({ prenom: d.prenom, nom: d.nom, employeur: d.employeur }); await s.ecrireReglages(d.reglages); await s.ecrireSmicAjoutes(d.smicAjoutes);
    for (const e of d.enfants) await s.ecrireEnfant(e);
    for (const a of d.absences) await s.ecrireAbsence(a);
    for (const a of [...d.annees].reverse()) await s.ecrireAnnee(a);
    for (const m of [...d.mois].reverse()) await s.ecrireMois(m);
    assert.deepEqual(await s.lireDossier(), d);
  } },

  { nom: "chaque écriture ne change que ce qu'elle nomme", verifier: async (s) => {
    let d = dossierInvente(51); const autre = dossierInvente(52); await s.remplacerDossier(d);
    const voir = async () => assert.deepEqual(await s.lireDossier(), d);
    await s.ecrireIdentite({ prenom: "A", nom: "B", employeur: "" }); d = { ...d, prenom: "A", nom: "B", employeur: "" }; await voir();
    const reglages: Reglages = { tailleTexte: "tres-grande", animations: false, vueSaisie: "jour", chercherMisesAJour: false };
    await s.ecrireReglages(reglages); d = { ...d, reglages }; await voir();
    const smicAjoutes = [{ du: "2026-06-01" as DateIso, montant: 1250 as Centimes }, { du: "2025-01-01" as DateIso, montant: 1 as Centimes }];
    await s.ecrireSmicAjoutes(smicAjoutes); d = { ...d, smicAjoutes }; await voir();
    await s.ecrireSmicAjoutes([]); d = { ...d, smicAjoutes: [] }; await voir();
    const m = premier(d.mois), n: Mois = { ...premier(autre.mois), annee: m.annee, mois: m.mois, jours: [{ date: `${m.annee}-${P(m.mois)}-28` as DateIso, sansAccueil: "rtt", presences: [], reunions: [] }] };
    await s.ecrireMois(n); d = { ...d, mois: [n, ...d.mois.slice(1)] }; await voir();
  } },

  { nom: "un élément déjà connu est remplacé en gardant sa place, un nouveau va à la fin", verifier: async (s) => {
    for (const [id, p] of [["z", "Zoé"], ["m", "Max"], ["a", "Ana"]] as const) await s.ecrireEnfant(enfantSimple(id, p));
    await s.ecrireMois(moisSimple(2026, 3, { jours: [{ date: "2026-03-02" as DateIso, sansAccueil: null, presences: [{ qui: { type: "enfant", enfant: "z" as Id }, absent: false, creneaux: [{ arrivee: 480 as Minutes, depart: null }] }], reunions: [] }] }));
    const jours = (await s.lireDossier()).mois;
    await s.ecrireEnfant({ ...enfantSimple("z", "Zoé B."), horaires: [{ du: null, semaine: [null, { arrivee: null, depart: null }, null, null, null] }] });
    const d = await s.lireDossier();
    assert.deepEqual(d.enfants.map((e) => e.prenom), ["Zoé B.", "Max", "Ana"]); assert.deepEqual(d.mois, jours, "les présences de l'enfant restent");
    assert.deepEqual(d.enfants[0]?.horaires[0]?.semaine, [null, { arrivee: null, depart: null }, null, null, null]);
    const absence = (id: string, motif: AbsencePrevue["motif"]): AbsencePrevue => ({ id: id as Id, du: "2026-08-01" as DateIso, au: "2026-08-15" as DateIso, motif, modifieLe: LE, supprimeLe: null });
    await s.ecrireAbsence(absence("y", "conges")); await s.ecrireAbsence(absence("b", "arret")); await s.ecrireAbsence(absence("y", "autre"));
    assert.deepEqual((await s.lireDossier()).absences, [absence("y", "autre"), absence("b", "arret")]);
  } },

  { nom: "vide, zéro et liste vide restent différents", verifier: async (s) => {
    const presences: Presence[] = [{ qui: { type: "relais", prenom: "", ancienId: null }, absent: false, creneaux: [] }, { qui: { type: "relais", prenom: "", ancienId: "r1" }, absent: false, creneaux: [{ arrivee: 0 as Minutes, depart: null }, { arrivee: null, depart: null }] }];
    const l = [moisSimple(2026, 1), moisSimple(2026, 2, { netImposable: 0 as Centimes, indemnites: null }), moisSimple(2026, 3, { netImposable: null, indemnites: 0 as Centimes, jours: [{ date: "2026-03-02" as DateIso, sansAccueil: null, presences, reunions: [{ arrivee: null, depart: 0 as Minutes }] }, { date: "2026-03-03" as DateIso, sansAccueil: null, presences: [], reunions: [] }] })];
    const rtt = { du: "2026-01-01" as DateIso, au: "2026-12-31" as DateIso }, a = [anneeSimple(2024), anneeSimple(2025, { rtt: { jours: null, ...rtt } }), anneeSimple(2026, { rtt: { jours: 0, ...rtt } })];
    await s.ecrireEnsemble({ mois: l, annees: a }); const d = await s.lireDossier(); assert.deepEqual(d.mois, l); assert.deepEqual(d.annees, a);
  } },

  { nom: "années et mois écrits un à un : dans l'ordre du calendrier", verifier: async (s) => {
    for (const [a, m] of [[2026, 11], [2027, 1], [2026, 2], [2025, 12]] as const) { await s.ecrireMois(moisSimple(a, m)); await s.ecrireAnnee(anneeSimple(a)); }
    const d = await s.lireDossier(); assert.deepEqual(d.mois.map((m) => [m.annee, m.mois]), [[2025, 12], [2026, 2], [2026, 11], [2027, 1]]); assert.deepEqual(d.annees.map((a) => a.annee), [2025, 2026, 2027]);
  } },

  { nom: "un dossier remplacé garde l'ordre donné, même inhabituel", verifier: async (s) => {
    const d = dossierInvente(53), l = { ...d, mois: [...d.mois].reverse(), annees: [...d.annees].reverse(), enfants: [...d.enfants].reverse() };
    await s.remplacerDossier(l); assert.deepEqual(await s.lireDossier(), l);
  } },

  { nom: "supprimer, c'est écrire une date de suppression ; annuler l'efface", verifier: async (s) => {
    const e = enfantSimple("e", "Eli"), a = anneeSimple(2026), m = moisSimple(2026, 5);
    await s.ecrireEnsemble({ enfants: [e], annees: [a], mois: [m] });
    const sup = { modifieLe: APRES, supprimeLe: APRES };
    await s.ecrireEnsemble({ enfants: [{ ...e, ...sup }], annees: [{ ...a, ...sup }], mois: [{ ...m, ...sup }] });
    let d = await s.lireDossier(); assert.deepEqual([d.enfants, d.annees, d.mois], [[{ ...e, ...sup }], [{ ...a, ...sup }], [{ ...m, ...sup }]]);
    await s.ecrireEnfant(e); d = await s.lireDossier(); assert.deepEqual(d.enfants, [e]);
  } },

  { nom: "plusieurs écritures en une fois ; un ensemble vide ne change rien", verifier: async (s) => {
    const d = dossierInvente(54); await s.ecrireEnsemble({ enfants: d.enfants, absences: d.absences, annees: d.annees, mois: d.mois });
    const attendu = { ...dossierVide(), enfants: d.enfants, absences: d.absences, annees: d.annees, mois: d.mois };
    assert.deepEqual(await s.lireDossier(), attendu); await s.ecrireEnsemble({}); await s.ecrireEnsemble({ mois: [] }); assert.deepEqual(await s.lireDossier(), attendu);
    const e = premier(d.enfants); await s.ecrireEnsemble({ enfants: [{ ...e, prenom: "1" }, { ...e, prenom: "2" }] }); assert.equal((await s.lireDossier()).enfants[0]?.prenom, "2", "la dernière écriture l'emporte");
  } },

  { nom: "photos : écrire, relire, remplacer, lister, supprimer", verifier: async (s) => {
    const a = photoInventee("image/jpeg", 70_000, 0xaa), b = photoInventee("image/png", 5_000, 0), c = photoInventee("image/jpeg", 3, 0);
    assert.deepEqual(await s.ecrirePhoto(2026, 11, "verso", a, LE), { annee: 2026, mois: 11, face: "verso", type: "image/jpeg", octets: 70_000, modifieLe: LE });
    await s.ecrirePhoto(2026, 11, "recto", b, LE); await s.ecrirePhoto(2026, 2, "recto", c, APRES); await s.ecrirePhoto(2025, 12, "verso", b, LE);
    assert.deepEqual((await s.listerPhotos()).map((p) => [p.annee, p.mois, p.face, p.type, p.octets, p.modifieLe]), [[2025, 12, "verso", "image/png", 5_000, LE], [2026, 2, "recto", "image/jpeg", 3, APRES], [2026, 11, "recto", "image/png", 5_000, LE], [2026, 11, "verso", "image/jpeg", 70_000, LE]]);
    const lue = await s.lirePhoto(2026, 11, "verso"); assert.ok(lue instanceof Uint8Array); assert.ok(Buffer.from(lue).equals(a)); assert.ok(Buffer.from(await s.lirePhoto(2026, 11, "recto")).equals(b)); assert.ok(Buffer.from(await s.lirePhoto(2026, 2, "recto")).equals(c));
    await s.ecrirePhoto(2026, 11, "verso", b, APRES); assert.ok(Buffer.from(await s.lirePhoto(2026, 11, "verso")).equals(b)); assert.equal((await s.listerPhotos()).length, 4);
    await s.supprimerPhoto(2026, 11, "verso"); await refuse(s.lirePhoto(2026, 11, "verso"), "introuvable"); await s.supprimerPhoto(2026, 11, "verso"); assert.equal((await s.listerPhotos()).length, 3);
  } },

  { nom: "photos refusées : la précédente reste", verifier: async (s) => {
    const bonne = photoInventee("image/png", 100, 1); await s.ecrirePhoto(2026, 1, "recto", bonne, LE);
    for (const x of [new Uint8Array(0), new Uint8Array([0xff, 0xd8]), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0]), new TextEncoder().encode("GIF89a…"), photoInventee("image/jpeg", PHOTO_MAX + 1, 0)]) await refuse(s.ecrirePhoto(2026, 1, "recto", x, APRES), "photo-refusee");
    assert.ok(Buffer.from(await s.lirePhoto(2026, 1, "recto")).equals(bonne)); assert.equal((await s.listerPhotos())[0]?.modifieLe, LE);
    assert.equal((await s.ecrirePhoto(2026, 1, "verso", photoInventee("image/jpeg", PHOTO_MAX, 7), LE)).octets, PHOTO_MAX);
    assert.equal((await s.lirePhoto(2026, 1, "verso")).length, PHOTO_MAX);
  } },

  { nom: "remplacer le dossier ne touche pas aux photos", verifier: async (s) => {
    const p = photoInventee("image/jpeg", 50, 9); await s.ecrirePhoto(2026, 1, "recto", p, LE);
    await s.remplacerDossier(dossierInvente(55)); await s.remplacerDossier(dossierVide());
    assert.ok(Buffer.from(await s.lirePhoto(2026, 1, "recto")).equals(p)); assert.equal((await s.listerPhotos()).length, 1);
  } },

  { nom: "écritures lancées sans attendre : toutes faites, la dernière l'emporte", verifier: async (s) => {
    await Promise.all([1, 2, 3, 4, 5, 6].map((n) => s.ecrireMois(moisSimple(2026, n)))); assert.equal((await s.lireDossier()).mois.length, 6);
  } }
];

export function conformite(nom: string, creer: () => Stockage | Promise<Stockage>): void {
  for (const e of EXIGENCES) test(`${nom} : ${e.nom}`, async () => { await e.verifier(await creer()); });
}
