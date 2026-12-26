/**
 * Reprise des copies de l'ancien outil en ligne (« abattement-assmat-AAAA.json » et « …-fiches.json »).
 * Principes : le fichier d'origine n'est jamais modifié ; rien n'est ignoré en silence ; les montants
 * sont recalculés avec l'ancienne règle pour prouver que la reprise est exacte.
 */
import { abattementMois, totalAnnee, type TotalAnnee } from "../core/abattement.ts";
import { bareme } from "../core/smic.ts";
import { eurosEnCentimes, lireDate, lireHeure, type Centimes, type Id } from "../core/types.ts";
import { REGLAGES_DEPART, VERSION_DONNEES, type Annee, type Creneau, type Dossier, type Enfant, type Jour, type Mois, type MotifEnfant, type Presence, type Semaine } from "../core/modele.ts";

type Objet = Readonly<Record<string, unknown>>;
const objet = (v: unknown): Objet | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Objet) : null);
const texte = (v: unknown): string => (typeof v === "string" ? v : "");

export interface Avertissement { readonly ou: string; readonly message: string }
export interface LigneMois { readonly annee: number; readonly mois: number; readonly jours: number; readonly abattementAncien: Centimes; readonly abattementNouveau: Centimes }
export interface CompteRendu {
  readonly enfants: number;
  readonly mois: readonly LigneMois[];
  readonly annees: readonly { readonly annee: number; readonly ancien: TotalAnnee; readonly nouveau: TotalAnnee }[];
  readonly photos: number;
  readonly avertissements: readonly Avertissement[];
}
export interface Photo { readonly annee: number; readonly cle: string; readonly contenu: Objet }
export interface Reprise { readonly dossier: Dossier; readonly photos: readonly Photo[]; readonly compteRendu: CompteRendu }

export class FichierNonReconnu extends Error {}

export interface Options {
  readonly maintenant: string;
  /** Années déjà déclarées : l'ancienne copie ne le dit pas, il faut le demander. */
  readonly anneesDeclarees: readonly number[];
  /** Enfants d'une reprise précédente, pour ne pas les créer en double. */
  readonly dejaConnus?: readonly Enfant[];
  readonly nouvelId?: () => string;
}

export function reprendre(fichiers: readonly { readonly nom: string; readonly texte: string }[], options: Options): Reprise {
  const avertissements: Avertissement[] = [], dire = (ou: string, message: string) => { avertissements.push({ ou, message }); };
  const nouvelId = options.nouvelId ?? (() => crypto.randomUUID());
  const copies: { nom: string; o: Objet; annee: number }[] = [], photos: Photo[] = [];

  for (const f of fichiers) {
    let brut: unknown;
    try { brut = JSON.parse(f.texte); } catch { throw new FichierNonReconnu(`« ${f.nom} » est illisible ou incomplet.`); }
    const o = objet(brut), annee = Number(o?.["year"]);
    if (!o || !Number.isInteger(annee) || annee < 2000 || annee > 2100) throw new FichierNonReconnu(`« ${f.nom} » n'est pas une copie de l'ancien outil.`);
    if (o["format"] === "abmat-year") {
      if (Number(o["version"]) > 2) throw new FichierNonReconnu(`« ${f.nom} » vient d'une version plus récente, non prise en charge.`);
      copies.push({ nom: f.nom, o, annee });
    } else if (o["format"] === "abmat-fiches") {
      for (const [cle, contenu] of Object.entries(objet(o["photos"]) ?? {})) { const c = objet(contenu); if (c) photos.push({ annee, cle, contenu: c }); else dire(f.nom, `Photo « ${cle} » illisible.`); }
    } else throw new FichierNonReconnu(`« ${f.nom} » n'est pas une copie de l'ancien outil.`);
  }
  if (!copies.length) throw new FichierNonReconnu("Aucune copie d'année parmi les fichiers choisis.");
  const vues = new Set<number>();
  for (const c of copies) { if (vues.has(c.annee)) throw new FichierNonReconnu(`Deux copies de l'année ${c.annee} : n'en choisir qu'une.`); vues.add(c.annee); }

  // Le profil le plus récent fait foi : chaque fichier d'année en contient un exemplaire.
  const profils = copies.map((c) => ({ nom: c.nom, p: objet(c.o["profile"]) })).filter((x): x is { nom: string; p: Objet } => x.p !== null)
    .sort((a, b) => texte(b.p["updatedAt"]).localeCompare(texte(a.p["updatedAt"])));
  const profil = profils[0]?.p ?? null;
  if (!profil) dire("Profil", "Aucun profil dans les copies : prénoms et horaires habituels à compléter.");
  else if (profil["version"] !== 2) throw new FichierNonReconnu("Profil d'un très ancien format : ouvrir l'ancien outil une fois, puis refaire la copie.");

  const heure = (v: unknown, ou: string) => { const t = texte(v); if (!t) return null; const h = lireHeure(t); if (h === null) dire(ou, `Heure « ${t} » non comprise, laissée vide.`); return h; };
  const creneau = (v: unknown, ou: string): Creneau | null => { const o = objet(v); if (!o) return null; const c = { arrivee: heure(o["in"], ou), depart: heure(o["out"], ou) }; return c.arrivee === null && c.depart === null ? null : c; };
  const creneaux = (v: unknown, ou: string): Creneau[] => (Array.isArray(v) ? v : []).map((x) => creneau(x, ou)).filter((x): x is Creneau => x !== null);
  const suivi = (o: Objet | null) => ({ modifieLe: texte(o?.["updatedAt"]) || options.maintenant, supprimeLe: null });

  const motif = (t: string, ou: string): MotifEnfant => { if (t === "") return "inconnu"; if (t === "malade" || t === "conges" || t === "autre") return t; dire(ou, `Motif d'absence « ${t} » non reconnu, noté « autre ».`); return "autre"; };

  // --- Enfants
  const enfants = new Map<string, Enfant>();
  const creer = (ancienId: string, base: Partial<Enfant>): Enfant => {
    const connu = options.dejaConnus?.find((e) => e.ancienId === ancienId);
    const e: Enfant = { prenom: ancienId, premierJour: null, dernierJour: null, horaires: [], salaireMajore: connu?.salaireMajore ?? [], repasFournis: connu?.repasFournis ?? [], ...suivi(profil), ...base, id: connu?.id ?? (nouvelId() as Id), ancienId };
    enfants.set(ancienId, e); return e;
  };
  for (const v of Array.isArray(profil?.["children"]) ? (profil["children"] as unknown[]) : []) {
    const o = objet(v), id = texte(o?.["id"]);
    if (!o || !/^c\d+$/.test(id)) { dire("Profil", "Un enfant sans numéro reconnu n'a pas été repris."); continue; }
    const prenom = texte(o["name"]).trim();
    if (!prenom) dire("Profil", `L'enfant ${id} n'a pas de prénom.`);
    const horaires = (Array.isArray(o["periods"]) ? (o["periods"] as unknown[]) : []).map((p) => { const x = objet(p), w = objet(x?.["week"]) ?? {}; return { du: lireDate(texte(x?.["from"])), semaine: [1, 2, 3, 4, 5].map((n) => creneau(w[String(n)], `Horaires de ${prenom || id}`)) as unknown as Semaine }; });
    creer(id, { prenom: prenom || id, premierJour: lireDate(texte(o["from"])), dernierJour: lireDate(texte(o["to"])), horaires });
  }

  // --- Mois
  const annees: Annee[] = [], mois: Mois[] = [];
  for (const { nom, o, annee } of copies) {
    const r = objet(o["settings"]), smic = Number(r?.["smic"]), declaree = options.anneesDeclarees.includes(annee);
    const impose = r?.["smic"] != null && Number.isFinite(smic) && smic > 0 ? eurosEnCentimes(smic) : null;
    if (impose !== null) dire(`Année ${annee}`, "SMIC saisi à la main dans l'ancien outil : conservé pour toute l'année.");
    annees.push({ annee, declaree, regleSmic: declaree ? "janvier" : "jour", smicImpose: impose, rtt: null, ...suivi(r) });
    const liste = objet(o["months"]) ?? {};
    if (typeof o["monthsCount"] === "number" && o["monthsCount"] !== Object.keys(liste).length) dire(nom, `Le fichier annonce ${o["monthsCount"]} mois et en contient ${Object.keys(liste).length}.`);
    for (const [k, v] of Object.entries(liste)) {
      const m = objet(v), n = Number(k);
      if (!m || !Number.isInteger(n) || n < 0 || n > 11) { dire(nom, `Mois « ${k} » illisible, non repris.`); continue; }
      const ouMois = `${String(n + 1).padStart(2, "0")}/${annee}`, prefixe = `${annee}-${String(n + 1).padStart(2, "0")}-`, jours: Jour[] = [];
      for (const [iso, jv] of Object.entries(objet(m["days"]) ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
        const date = lireDate(iso), j = objet(jv);
        if (!date || !j || !iso.startsWith(prefixe)) { dire(ouMois, `Jour « ${iso} » non repris : date hors du mois ou illisible.`); continue; }
        const presences: Presence[] = [];
        for (const [ancien, pv] of Object.entries(objet(j["children"]) ?? {})) {
          const p = objet(pv), id = /^[123]$/.test(ancien) ? `c${ancien}` : ancien;
          if (!p || !/^[cr]\d+$/.test(id)) { dire(iso, `Présence « ${ancien} » non reconnue.`); continue; }
          let qui: Presence["qui"];
          if (id.startsWith("r")) qui = { type: "relais", prenom: texte(p["name"]).trim(), ancienId: id };
          else {
            let e = enfants.get(id);
            if (!e) { e = creer(id, { prenom: `Enfant ${id.slice(1)}` }); dire("Enfants", `L'enfant ${id} a des présences mais n'est plus dans le profil : repris sous le nom « ${e.prenom} ».`); }
            qui = { type: "enfant", enfant: e.id };
          }
          presences.push(p["absent"] === true ? { qui, absent: true, motif: motif(texte(p["motif"]), iso) } : { qui, absent: false, creneaux: creneaux(p["slots"], iso) });
        }
        jours.push({ date, sansAccueil: j["off"] === true ? "inconnu" : null, presences, reunions: creneaux(j["meetings"], iso) });
      }
      const net = Number(m["netImposable"]), irf = Number(m["irf"]), clos = m["done"] === true;
      if (!Number.isFinite(net) || !Number.isFinite(irf) || net < 0 || irf < 0) dire(ouMois, "Montant de salaire illisible : à ressaisir.");
      const montant = (x: number, zeroOk: boolean) => (Number.isFinite(x) && (x > 0 || (x === 0 && zeroOk)) ? eurosEnCentimes(x) : null);
      // L'ancien outil note 0 aussi bien pour « rien » que pour « pas saisi » : le doute n'est levé que si le mois est terminé.
      mois.push({ annee, mois: n + 1, netImposable: montant(net, clos), indemnites: montant(irf, clos), presencesValidees: m["verified"] === true, semainesRelues: [], cloture: clos, jours, ...suivi(m) });
    }
  }
  mois.sort((a, b) => a.annee - b.annee || a.mois - b.mois); annees.sort((a, b) => a.annee - b.annee);

  const tous = [...enfants.values()];
  const dossier: Dossier = { version: VERSION_DONNEES, prenom: texte(profil?.["firstName"]).trim(), nom: texte(profil?.["lastName"]).trim(), employeur: texte(profil?.["employer"]).trim(), enfants: tous, absences: [], smicAjoutes: [], reglages: REGLAGES_DEPART, annees, mois };
  // L'ancien outil ne connaît ni le SMIC du jour ni le salaire majoré : le contrôle se fait avec ses propres règles.
  const avant = (a: Annee): Annee => ({ ...a, regleSmic: "janvier" }), sansMajoration = tous.map((e) => ({ ...e, salaireMajore: [] })), fourni = bareme(dossier.smicAjoutes);
  return { dossier, photos, compteRendu: {
    enfants: tous.length, photos: photos.length, avertissements,
    mois: mois.map((m) => { const a = annees.find((x) => x.annee === m.annee)!; return { annee: m.annee, mois: m.mois, jours: m.jours.length, abattementAncien: abattementMois(m, avant(a), sansMajoration, fourni), abattementNouveau: abattementMois(m, a, tous, fourni) }; }),
    annees: annees.map((a) => ({ annee: a.annee, ancien: totalAnnee(mois, avant(a), sansMajoration, fourni), nouveau: totalAnnee(mois, a, tous, fourni) }))
  } };
}

/**
 * Nouvelle reprise pendant la période où les deux outils servent : un mois modifié dans le logiciel
 * n'est jamais remplacé sans demander.
 */
export function fusionner(actuel: Dossier, repris: Dossier, derniereReprise: string): { readonly dossier: Dossier; readonly remplaces: readonly string[]; readonly aDecider: readonly string[] } {
  const cle = (m: Mois) => `${m.annee}-${String(m.mois).padStart(2, "0")}`, neufs = new Map(repris.mois.map((m) => [cle(m), m])), remplaces: string[] = [], aDecider: string[] = [];
  const mois = actuel.mois.map((m) => {
    const n = neufs.get(cle(m)); neufs.delete(cle(m));
    if (!n || n.modifieLe <= derniereReprise) return m;
    if (m.modifieLe > derniereReprise) { aDecider.push(cle(m)); return m; }
    remplaces.push(cle(m)); return n;
  });
  for (const [k, m] of neufs) { mois.push(m); remplaces.push(k); }
  const connus = new Set(actuel.enfants.map((e) => e.id)), annees = new Set(actuel.annees.map((a) => a.annee));
  return { dossier: { ...actuel, mois: mois.sort((a, b) => a.annee - b.annee || a.mois - b.mois), enfants: [...actuel.enfants, ...repris.enfants.filter((e) => !connus.has(e.id))], annees: [...actuel.annees, ...repris.annees.filter((a) => !annees.has(a.annee))] }, remplaces, aDecider };
}
