/** Exigences communes à toute réalisation du contrat de stockage. Données inventées, hasard reproductible. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dossierVide, REGLAGES_DEPART, VERSION_DONNEES, type AbsencePrevue, type Annee, type Dossier, type DonneeModule, type Employeur, type Enfant, type Json, type ModuleRegle, type Jour, type Mois, type MotifEnfant, type MotifSansAccueil, type Periode, type Presence, type Reglages, type Creneau, type Semaine } from "../src/core/modele.ts";
import type { Centimes, DateIso, Id, Minutes } from "../src/core/types.ts";
import { BORNES, ErreurStockage, PHOTO_MAX, type CodeErreur, type Stockage } from "../src/stockage/contrat.ts";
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
  const semaine = (): Semaine => [parfois(creneau), parfois(creneau), parfois(creneau), parfois(creneau), parfois(creneau), parfois(creneau, .8), parfois(creneau, .8)];
  /** Du JSON de toutes les formes ; les nombres à virgule et les clés inhabituelles doivent revenir à l'identique. */
  const json = (): Json => parmi<() => Json>([() => null, () => r() < .5, () => parmi([0, -1, 0.1, 1234567.89, 1e21, 5e-324, 0.30000000000000004]), texte, () => [entier(1, 9), null, [texte()], {}], () => ({ regle: "ccas-grenoble", "clé é": { liste: [], vide: null, n: entier(1, 9) }, a: texte() })])();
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
  const jour = (d: DateIso): Jour => ({ date: d, sansAccueil: parfois(() => parmi<MotifSansAccueil>(["conges", "arret", "formation", "rtt", "autre", "inconnu"]), .85), confirme: r() < .5, presences: liste(5, presence), reunions: r() < .2 ? liste(2, creneau) : [] });
  const annees: Annee[] = [], mois: Mois[] = [];
  for (let a = 2025; a < 2025 + taille.annees; a++) {
    annees.push({ annee: a, declaree: r() < .5, regleSmic: parmi(["janvier", "jour"]), smicImpose: parfois(() => entier(1, 1300) as Centimes), forfaitRepas: parfois(() => entier(1, 900) as Centimes), rtt: parfois(() => ({ actif: r() < .6, jours: parfois(() => parmi([0, 10, 2.5, 7.1])), du: date(), au: date() }), .4), montantsDeclares: parfois(() => ({ recu: euros(), abattement: euros(), resteImposable: euros() }), .5), employeurDeclare: parfois(() => parmi(["collectivite", "parents"])), declarantDeclare: parfois(() => parmi([1, 2])), ...suivi() });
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
    reglages: { tailleTexte: parmi(["normale", "grande", "tres-grande"]), animations: r() < .5, vueSaisie: parmi(["semaine", "tableau", "jour", "une-autre-vue"]), declarant: parmi([1, 2]), enfantsMax: parfois(() => entier(1, 12)), chercherMisesAJour: r() < .5 },
    ficheEmployeur: { fiche: parfois(() => parmi(["ccas-grenoble", "employeur-inconnu"])), type: parfois(() => parmi(["collectivite", "parents"])), indemnites: parmi(["a-part", "comprises", "inconnu"]) },
    modules: ["zoo", "week-end", "module-inconnu", "é 1"].filter(() => r() < .6).map((id) => ({ id, actif: r() < .5, reglages: parfois(json, .3) })),
    donneesModules: ["zoo", "module-inconnu"].flatMap((module) => ["z", "2026-01", "a b"].filter(() => r() < .5).map((cle) => ({ module, cle, valeur: json() ?? false, modifieLe: LE })))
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
/** Listes emboîtées : n niveaux. */
const profond = (n: number): Json => { let x: Json = 1; for (let i = 0; i < n; i++) x = [x]; return x; };
const moisSimple = (annee: number, mois: number, plus: Partial<Mois> = {}): Mois => ({ annee, mois, netImposable: null, indemnites: null, presencesValidees: false, semainesRelues: [], cloture: false, jours: [], modifieLe: LE, supprimeLe: null, ...plus });
const anneeSimple = (annee: number, plus: Partial<Annee> = {}): Annee => ({ annee, declaree: false, regleSmic: "jour", smicImpose: null, forfaitRepas: null, rtt: null, montantsDeclares: null, employeurDeclare: null, declarantDeclare: null, modifieLe: LE, supprimeLe: null, ...plus });

/** Chaque exigence reçoit un stockage neuf. */
export const EXIGENCES: readonly { readonly nom: string; readonly verifier: (s: Stockage) => Promise<void> }[] = [
  { nom: "au départ, un dossier vide", verifier: async (s) => { assert.deepEqual(await s.lireDossier(), dossierVide()); assert.deepEqual(await s.listerPhotos(), []); } },

  { nom: "dossiers inventés : ce qui est lu est identique à ce qui a été écrit", verifier: async (s) => {
    for (let g = 1; g <= 8; g++) { const d = dossierInvente(g); await s.remplacerDossier(d); assert.deepEqual(await s.lireDossier(), d, `graine ${g}`); }
    await s.remplacerDossier(dossierVide()); assert.deepEqual(await s.lireDossier(), dossierVide());
  } },

  { nom: "élément par élément, le résultat est le même qu'en une fois", verifier: async (s) => {
    const d = dossierInvente(50);
    await s.ecrireIdentite({ prenom: d.prenom, nom: d.nom, employeur: d.employeur }); await s.ecrireReglages(d.reglages); await s.ecrireSmicAjoutes(d.smicAjoutes); await s.ecrireEmployeur(d.ficheEmployeur); await s.ecrireModules(d.modules);
    for (const x of d.donneesModules) await s.ecrireDonneeModule(x);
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
    const reglages: Reglages = { tailleTexte: "tres-grande", animations: false, vueSaisie: "x".repeat(BORNES.identifiant), declarant: 2, enfantsMax: null, chercherMisesAJour: false };
    await s.ecrireReglages(reglages); d = { ...d, reglages }; await voir();
    const smicAjoutes = [{ du: "2026-06-01" as DateIso, montant: 1250 as Centimes }, { du: "2025-01-01" as DateIso, montant: 1 as Centimes }];
    await s.ecrireSmicAjoutes(smicAjoutes); d = { ...d, smicAjoutes }; await voir();
    await s.ecrireSmicAjoutes([]); d = { ...d, smicAjoutes: [] }; await voir();
    const ficheEmployeur: Employeur = { fiche: "une-fiche", type: "parents", indemnites: "comprises" }; await s.ecrireEmployeur(ficheEmployeur); d = { ...d, ficheEmployeur }; await voir();
    const modules: ModuleRegle[] = [{ id: "z", actif: false, reglages: { a: [1, "é"] } }, { id: "a", actif: true, reglages: null }]; await s.ecrireModules(modules); d = { ...d, modules }; await voir();
    await s.ecrireIdentite({ prenom: "A", nom: "C", employeur: "" }); d = { ...d, nom: "C" }; await voir();
    const m = premier(d.mois), n: Mois = { ...premier(autre.mois), annee: m.annee, mois: m.mois, jours: [{ date: `${m.annee}-${P(m.mois)}-28` as DateIso, sansAccueil: "rtt", confirme: true, presences: [], reunions: [] }] };
    await s.ecrireMois(n); d = { ...d, mois: [n, ...d.mois.slice(1)] }; await voir();
  } },

  { nom: "un élément déjà connu est remplacé en gardant sa place, un nouveau va à la fin", verifier: async (s) => {
    for (const [id, p] of [["z", "Zoé"], ["m", "Max"], ["a", "Ana"]] as const) await s.ecrireEnfant(enfantSimple(id, p));
    await s.ecrireMois(moisSimple(2026, 3, { jours: [{ date: "2026-03-02" as DateIso, sansAccueil: null, confirme: false, presences: [{ qui: { type: "enfant", enfant: "z" as Id }, absent: false, creneaux: [{ arrivee: 480 as Minutes, depart: null }] }], reunions: [] }] }));
    const jours = (await s.lireDossier()).mois;
    await s.ecrireEnfant({ ...enfantSimple("z", "Zoé B."), horaires: [{ du: null, semaine: [null, { arrivee: null, depart: null }, null, null, null, null, null] }] });
    const d = await s.lireDossier();
    assert.deepEqual(d.enfants.map((e) => e.prenom), ["Zoé B.", "Max", "Ana"]); assert.deepEqual(d.mois, jours, "les présences de l'enfant restent");
    assert.deepEqual(d.enfants[0]?.horaires[0]?.semaine, [null, { arrivee: null, depart: null }, null, null, null, null, null]);
    const absence = (id: string, motif: AbsencePrevue["motif"]): AbsencePrevue => ({ id: id as Id, du: "2026-08-01" as DateIso, au: "2026-08-15" as DateIso, motif, modifieLe: LE, supprimeLe: null });
    await s.ecrireAbsence(absence("y", "conges")); await s.ecrireAbsence(absence("b", "arret")); await s.ecrireAbsence(absence("y", "autre"));
    assert.deepEqual((await s.lireDossier()).absences, [absence("y", "autre"), absence("b", "arret")]);
  } },

  { nom: "modules : ordre, réglages et données gardés, même d'un module inconnu", verifier: async (s) => {
    const x = (module: string, cle: string, valeur: Json, modifieLe = LE): DonneeModule => ({ module, cle, valeur, modifieLe }), lues = async () => (await s.lireDossier()).donneesModules;
    await s.ecrireDonneeModule(x("inconnu", "z", { net: 1.5 })); await s.ecrireDonneeModule(x("autre", "z", [])); await s.ecrireDonneeModule(x("inconnu", "a", "")); assert.deepEqual((await s.lireDossier()).modules, [], "écrire une donnée n'active rien");
    await s.ecrireDonneeModule(x("inconnu", "z", 0, APRES)); assert.deepEqual(await lues(), [x("inconnu", "z", 0, APRES), x("autre", "z", []), x("inconnu", "a", "")]);
    await s.ecrireModules([{ id: "autre", actif: false, reglages: null }]); await s.ecrireModules([]); assert.equal((await lues()).length, 3, "désactiver ou oublier un module ne retire pas ses données");
    await s.ecrireDonneeModule(x("autre", "z", null)); await s.ecrireDonneeModule(x("jamais", "vue", null)); assert.deepEqual((await lues()).map((d) => d.cle), ["z", "a"]);
    const modules = ["m", "b", "é", "a"].map((id, i): ModuleRegle => ({ id, actif: i % 2 === 0, reglages: { rang: i } })); await s.ecrireModules(modules); assert.deepEqual((await s.lireDossier()).modules, modules);
  } },

  { nom: "vide, zéro et liste vide restent différents", verifier: async (s) => {
    const presences: Presence[] = [{ qui: { type: "relais", prenom: "", ancienId: null }, absent: false, creneaux: [] }, { qui: { type: "relais", prenom: "", ancienId: "r1" }, absent: false, creneaux: [{ arrivee: 0 as Minutes, depart: null }, { arrivee: null, depart: null }] }];
    const l = [moisSimple(2026, 1), moisSimple(2026, 2, { netImposable: 0 as Centimes, indemnites: null }), moisSimple(2026, 3, { netImposable: null, indemnites: 0 as Centimes, jours: [{ date: "2026-03-02" as DateIso, sansAccueil: null, confirme: false, presences, reunions: [{ arrivee: null, depart: 0 as Minutes }] }, { date: "2026-03-03" as DateIso, sansAccueil: null, confirme: false, presences: [], reunions: [] }] })];
    const rtt = { du: "2026-01-01" as DateIso, au: "2026-12-31" as DateIso }, a = [anneeSimple(2024), anneeSimple(2025, { rtt: { actif: true, jours: null, ...rtt } }), anneeSimple(2026, { rtt: { actif: false, jours: 0, ...rtt }, montantsDeclares: { recu: 0 as Centimes, abattement: 0 as Centimes, resteImposable: 0 as Centimes } })];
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
  { nom: "employeur et modules en une seule écriture : les deux, ou aucun", verifier: async (s) => {
    const d = dossierInvente(55), employeur = { fiche: "parents", type: "parents", indemnites: "inconnu" } as const, modules = [{ id: "a", actif: true, reglages: { regle: "x" } }, { id: "b", actif: false, reglages: null }];
    await s.remplacerDossier(d); await s.ecrireEnsemble({ employeur, modules }); const apres = { ...d, ficheEmployeur: employeur, modules }; assert.deepEqual(await s.lireDossier(), apres);
    await refuse(s.ecrireEnsemble({ employeur: { fiche: null, type: null, indemnites: "a-part" }, modules: [modules[0]!, modules[0]!] }), "autre"); await refuse(s.ecrireEnsemble({ modules: [], employeur: { ...employeur, fiche: "" } }), "autre"); assert.deepEqual(await s.lireDossier(), apres);
    await s.ecrireEnsemble({ modules: [] }); assert.deepEqual(await s.lireDossier(), { ...apres, modules: [] });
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

  { nom: "reprise : les données et leur base en une fois ; tout remplacer oublie la base", verifier: async (s) => {
    assert.equal(await s.lireBaseReprise(), null); const [d, b, x] = [dossierInvente(57), dossierInvente(58), dossierInvente(59)];
    await s.enregistrerReprise(d, b, []); assert.deepEqual([await s.lireDossier(), await s.lireBaseReprise()], [d, b]);
    const m = premier(x.mois), faux: Dossier = { ...x, mois: [{ ...m, jours: [{ date: "2010-01-01" as DateIso, sansAccueil: null, confirme: false, presences: [], reunions: [] }] }] };
    await refuse(s.enregistrerReprise(faux, x, []), "autre"); await refuse(s.enregistrerReprise(x, faux, []), "autre"); await refuse(s.enregistrerReprise(x, { ...x, version: VERSION_DONNEES + 1 }, []), "version-recente");
    assert.deepEqual([await s.lireDossier(), await s.lireBaseReprise()], [d, b]);
    await s.ecrireMois(moisSimple(2026, 1)); await s.ecrireIdentite({ prenom: "Z", nom: "", employeur: "" }); assert.deepEqual(await s.lireBaseReprise(), b, "une saisie n'y touche pas");
    await s.remplacerDossier(x); assert.equal(await s.lireBaseReprise(), null);
  } },

  { nom: "photos vues par la reprise : attendues, puis reprises ; la base d'avant peut rester", verifier: async (s) => {
    assert.deepEqual(await s.lirePhotosReprises(), []); const [d, b] = [dossierInvente(67), dossierInvente(68)], p = (mois: number, face: "recto" | "verso", etat: "attendue" | "reprise" | "ecartee", modifieLe = LE) => ({ annee: 2026, mois, face, modifieLe, etat }), jpeg = photoInventee("image/jpeg", 9, 1);
    await s.enregistrerReprise(d, b, [p(2, "recto", "attendue"), p(1, "verso", "attendue"), p(1, "recto", "ecartee")]); assert.deepEqual(await s.lirePhotosReprises(), [p(1, "recto", "ecartee"), p(1, "verso", "attendue"), p(2, "recto", "attendue")]);
    await s.ecrirePhoto(2026, 1, "verso", jpeg, LE); await s.ecrirePhoto(2026, 1, "recto", jpeg, LE); await s.ecrirePhoto(2026, 2, "recto", jpeg, APRES);
    assert.deepEqual((await s.lirePhotosReprises()).map((x) => x.etat), ["ecartee", "reprise", "attendue"], "seulement la photo annoncée, à sa date");
    await refuse(s.enregistrerReprise(d, null, [p(1, "recto", "attendue"), p(1, "recto", "reprise")]), "autre"); await refuse(s.enregistrerReprise(d, null, [p(13, "recto", "attendue")]), "autre");
    await s.enregistrerReprise(b, null, [p(3, "recto", "reprise")]); assert.deepEqual([await s.lireDossier(), await s.lireBaseReprise(), await s.lirePhotosReprises()], [b, b, [p(3, "recto", "reprise")]]);
    await s.remplacerDossier(d); assert.deepEqual(await s.lirePhotosReprises(), []);
  } },

  { nom: "tout effacer : seules restent la taille du texte et les animations", verifier: async (s) => {
    const d: Dossier = { ...dossierInvente(69), reglages: { tailleTexte: "grande", animations: false, vueSaisie: "jour", declarant: 2, enfantsMax: null, chercherMisesAJour: false } }; await s.enregistrerReprise(d, d, [{ annee: 2026, mois: 1, face: "recto", modifieLe: LE, etat: "attendue" }]); await s.ecrirePhoto(2026, 1, "recto", photoInventee("image/jpeg", 9, 1), LE);
    await s.toutEffacer(); const vide = { ...dossierVide(), reglages: { ...REGLAGES_DEPART, tailleTexte: "grande", animations: false } }; assert.deepEqual([await s.lireDossier(), await s.lireBaseReprise(), await s.lirePhotosReprises(), await s.listerPhotos()], [vide, null, [], []]);
    await s.toutEffacer(); await s.ecrireIdentite({ prenom: "Z", nom: "", employeur: "" }); assert.equal((await s.lireDossier()).prenom, "Z", "le logiciel sert aussitôt");
  } },

  { nom: "écritures lancées sans attendre : toutes faites, la dernière l'emporte", verifier: async (s) => {
    await Promise.all([1, 2, 3, 4, 5, 6].map((n) => s.ecrireMois(moisSimple(2026, n)))); assert.equal((await s.lireDossier()).mois.length, 6);
    for (let tour = 0; tour < 5; tour++) {
      const l = Array.from({ length: 12 }, (_, n) => (n % 2 ? s.ecrireMois(moisSimple(2026, 1, { netImposable: tour * 100 + n as Centimes })) : s.ecrireIdentite({ prenom: `${tour}-${n}`, nom: "", employeur: "" })));
      const lu = await s.lireDossier(); await Promise.all(l);
      assert.deepEqual([lu.mois[0]?.netImposable, lu.prenom], [tour * 100 + 11, `${tour}-10`], "la lecture demandée après voit tout");
    }
  } },

  { nom: "ce qui est écrit est ce qui était demandé, même si l'écran change la donnée juste après", verifier: async (s) => {
    const i = { prenom: "avant", nom: "", employeur: "" }, p = photoInventee("image/jpeg", 40, 5), l = [s.ecrireReglages(dossierVide().reglages), s.ecrireIdentite(i), s.ecrirePhoto(2026, 1, "recto", p, LE)];
    i.prenom = "après"; p.fill(0); await Promise.all(l);
    assert.equal((await s.lireDossier()).prenom, "avant"); assert.ok(Buffer.from(await s.lirePhoto(2026, 1, "recto")).equals(photoInventee("image/jpeg", 40, 5)));
  } },

  { nom: "une écriture refusée n'empêche pas les suivantes", verifier: async (s) => {
    const refus = refuse(s.ecrireAnnee(anneeSimple(1999)), "autre"), suite = s.ecrireAnnee(anneeSimple(2026)); await refus; await suite;
    assert.deepEqual((await s.lireDossier()).annees, [anneeSimple(2026)]);
  } },

  { nom: "repartir de zéro est refusé tant que les données sont là", verifier: async (s) => {
    const d = dossierInvente(56); await s.remplacerDossier(d); await refuse(s.repartirDeZero(), "autre"); assert.deepEqual(await s.lireDossier(), d);
  } },

  { nom: "modules, employeur et réglages non valables : refusés, rien ne change", verifier: async (s) => {
    const long = "é".repeat(BORNES.json - 2), d: Dossier = { ...dossierVide(), modules: [{ id: "x".repeat(BORNES.identifiant), actif: true, reglages: profond(BORNES.jsonNiveaux) }], donneesModules: [{ module: "m", cle: "\\ud800 en toutes lettres", valeur: "\\ud800", modifieLe: LE }] };
    await s.remplacerDossier(d); assert.deepEqual(await s.lireDossier(), d, "les limites elles-mêmes sont acceptées");
    const module: ModuleRegle = { id: "m", actif: true, reglages: null }, donnee: DonneeModule = { module: "m", cle: "c", valeur: 1, modifieLe: LE }, faux = "\ud83d", mauvais: unknown[] = [profond(BORNES.jsonNiveaux + 1), faux, { [faux]: 1 }, [NaN], { a: undefined }, undefined];
    const modules: unknown[] = [{ ...module, id: "" }, { ...module, id: "x".repeat(101) }, { ...module, actif: 1 }, ...mauvais.map((reglages) => ({ ...module, reglages }))], donnees: unknown[] = [{ ...donnee, module: "" }, { ...donnee, cle: "" }, { ...donnee, cle: "x".repeat(101) }, { ...donnee, modifieLe: "" }, ...mauvais.map((valeur) => ({ ...donnee, valeur }))];
    for (const x of modules as ModuleRegle[]) { await refuse(s.ecrireModules([module, x]), "autre"); await refuse(s.remplacerDossier({ ...d, modules: [x] }), "autre"); }
    for (const x of donnees as DonneeModule[]) { await refuse(s.ecrireDonneeModule(x), "autre"); await refuse(s.remplacerDossier({ ...d, donneesModules: [x] }), "autre"); }
    await refuse(s.ecrireModules([module, module]), "autre");
    for (const x of [{ fiche: "" }, { type: "mairie" }, { type: undefined }, { indemnites: null }, { indemnites: "peut-être" }]) await refuse(s.ecrireEmployeur({ ...d.ficheEmployeur, ...x } as Employeur), "autre");
    for (const x of [{ vueSaisie: "" }, { vueSaisie: "x".repeat(101) }, { declarant: 3 }, { declarant: "1" }, { enfantsMax: 0 }, { enfantsMax: 13 }, { enfantsMax: 2.5 }, { animations: 1 }, { chercherMisesAJour: null }, { tailleTexte: "petite" }]) await refuse(s.ecrireReglages({ ...d.reglages, ...x } as Reglages), "autre");
    for (const x of [{ modules: [module, module] }, { donneesModules: [donnee, donnee] }, { donneesModules: [{ ...donnee, valeur: null }] }]) await refuse(s.remplacerDossier({ ...d, ...x }), "autre");
    assert.deepEqual(await s.lireDossier(), d);
    await s.ecrireDonneeModule({ ...donnee, valeur: long }); await refuse(s.ecrireDonneeModule({ ...donnee, valeur: `${long}é` }), "autre"); assert.equal((await s.lireDossier()).donneesModules[1]?.valeur, long);
  } },

  { nom: "données non valables : refusées en bloc", verifier: async (s) => {
    const D = (t: string) => t as DateIso, C = (n: number) => n as Centimes, M = (n: number) => n as Minutes, long = "é".repeat(BORNES.texte), e = { ...enfantSimple("e", long), ancienId: "x".repeat(BORNES.identifiant) }, max = C(BORNES.montant[1]);
    const jour = (date: string, plus: Partial<Jour> = {}): Jour => ({ date: D(date), sansAccueil: null, confirme: false, presences: [], reunions: [], ...plus });
    const m = moisSimple(2026, 2, { netImposable: max, jours: [jour("2026-02-02", { presences: [{ qui: { type: "enfant", enfant: e.id }, absent: false, creneaux: [{ arrivee: M(0), depart: M(1439) }] }] })] });
    const a = anneeSimple(2100, { smicImpose: C(1), forfaitRepas: max, rtt: { actif: true, jours: 366, du: D("2028-02-29"), au: D("2028-12-31") } }), limites: Dossier = { ...dossierVide(), reglages: { ...REGLAGES_DEPART, enfantsMax: BORNES.enfantsMax[1] }, nom: long, enfants: [e], annees: [anneeSimple(2000), a], mois: [m] };
    await s.remplacerDossier(limites); assert.deepEqual(await s.lireDossier(), limites, "les limites elles-mêmes sont acceptées");
    const relais = (prenom: string, ancienId: string | null): Presence => ({ qui: { type: "relais", prenom, ancienId }, absent: true, motif: "malade" }), rtt = { actif: true, jours: 1, du: D("2026-01-01"), au: D("2026-01-31") }, zero = C(0);
    const enfants: Enfant[] = [{ ...e, id: "" as Id }, { ...e, id: "x".repeat(101) as Id }, { ...e, prenom: `${long}é` }, { ...e, prenom: "\ud83d" }, { ...e, ancienId: "" }, { ...e, premierJour: D("2026-02-29") }, { ...e, dernierJour: D("") }, { ...e, modifieLe: "" }, { ...e, supprimeLe: "x".repeat(65) },
      { ...e, horaires: [{ du: D("2026-13-01"), semaine: [null, null, null, null, null, null, null] }] }, { ...e, horaires: [{ du: null, semaine: [null, null, { arrivee: M(1440), depart: null }, null, null, null, null] }] }, { ...e, salaireMajore: [{ du: D("2026-01-32"), au: null }] }, { ...e, repasFournis: [{ du: D("2026-01-01"), au: D("hier") }] }];
    const mois: Mois[] = [{ ...m, annee: 1999, jours: [] }, { ...m, annee: 2101, jours: [] }, { ...m, mois: 0, jours: [] }, { ...m, mois: 13, jours: [] }, { ...m, netImposable: C(-1) }, { ...m, indemnites: C(max + 1) }, { ...m, netImposable: C(10.5) }, { ...m, semainesRelues: [D("2026-02-30")] }, { ...m, modifieLe: "" },
      ...[[jour("2026-03-02")], [jour("2025-02-02")], [jour("2026-02-30")], [jour("2026-02-02"), jour("2026-02-03"), jour("2026-02-02")], [jour("2026-02-02", { reunions: [{ arrivee: M(-1), depart: null }] })], [jour("2026-02-02", { reunions: [{ arrivee: null, depart: M(1.5) }] })],
        [jour("2026-02-02", { presences: [{ qui: { type: "enfant", enfant: "personne" as Id }, absent: true, motif: "autre" }] })], [jour("2026-02-02", { presences: [relais(`${long}é`, null)] })], [jour("2026-02-02", { presences: [relais("", "")] })]].map((jours) => ({ ...m, jours }))];
    const annees: Annee[] = [anneeSimple(1999), anneeSimple(2101), anneeSimple(2026.5), anneeSimple(2026, { smicImpose: zero }), anneeSimple(2026, { forfaitRepas: zero }), anneeSimple(2026, { forfaitRepas: C(max + 1) }), anneeSimple(2026, { forfaitRepas: C(5.5) }), anneeSimple(2026, { rtt: { ...rtt, jours: -1 } }), anneeSimple(2026, { rtt: { ...rtt, jours: 366.5 } }), anneeSimple(2026, { rtt: { ...rtt, au: D("2026-02-30") } }), anneeSimple(2026, { montantsDeclares: { recu: zero, abattement: zero, resteImposable: C(-1) } })];
    const b: AbsencePrevue = { id: "b" as Id, du: D("2026-01-01"), au: D("2026-01-02"), motif: "rtt", modifieLe: LE, supprimeLe: null }, absences: AbsencePrevue[] = [{ ...b, id: "" as Id }, { ...b, au: D("2026-00-10") }];
    const bon = { enfants: [enfantSimple("n", "Nina")], annees: [anneeSimple(2030)] };
    // Mêlée à des données valables : elles ne passent pas non plus.
    for (const x of enfants) await refuse(s.ecrireEnsemble({ ...bon, enfants: [...bon.enfants, x] }), "autre");
    for (const x of mois) await refuse(s.ecrireEnsemble({ ...bon, mois: [moisSimple(2030, 1), x] }), "autre");
    for (const x of annees) await refuse(s.ecrireEnsemble({ ...bon, annees: [...bon.annees, x] }), "autre");
    for (const x of absences) await refuse(s.ecrireEnsemble({ ...bon, absences: [b, x] }), "autre");
    await refuse(s.ecrireIdentite({ prenom: "", nom: "", employeur: `${long}é` }), "autre");
    for (const x of [{ du: D("2026-01-01"), montant: zero }, { du: D("2026-1-1"), montant: C(1) }]) await refuse(s.ecrireSmicAjoutes([{ du: D("2026-01-01"), montant: C(1) }, x]), "autre");
    for (const x of [{ enfants: [e, e] }, { annees: [a, a] }, { mois: [m, m] }, { absences: [b, b] }, { enfants: [] }, { version: 0 }]) await refuse(s.remplacerDossier({ ...limites, prenom: "faux", ...x }), "autre");
    await refuse(s.remplacerDossier({ ...limites, version: VERSION_DONNEES + 1 }), "version-recente");
    const p = photoInventee("image/jpeg", 10, 0);
    await refuse(s.ecrirePhoto(2026, 13, "recto", p, LE), "autre"); await refuse(s.ecrirePhoto(1999, 1, "recto", p, LE), "autre"); await refuse(s.ecrirePhoto(2026, 1, "recto", p, ""), "autre");
    assert.deepEqual(await s.lireDossier(), limites); assert.deepEqual(await s.listerPhotos(), []);
  } }
];

export function conformite(nom: string, creer: () => Stockage | Promise<Stockage>): void {
  for (const e of EXIGENCES) test(`${nom} : ${e.nom}`, async () => { await e.verifier(await creer()); });
}
