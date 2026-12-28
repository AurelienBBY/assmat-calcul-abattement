import { abattementPresence } from "./abattement.ts";
import { identique, indemnitesManquent, vivants, type Contexte } from "./contexte.ts";
import { defautPresence } from "./controles.ts";
import { heuresSup } from "./heures-sup.ts";
import { commence, etapeMois, type EtapeMois } from "./mois.ts";
import { repasDuMois, totalRepas, type Repas } from "./repas.ts";
import { smicAVerifier, smicPour, type Bareme } from "./smic.ts";
import type { Annee, Employeur, Enfant, Mois } from "./modele.ts";
import { arrondirEuro, centimes, somme, type Centimes, type DateIso, type Euros, type Id } from "./types.ts";

/** Les relais du même prénom sont réunis sur une ligne. */
export type Beneficiaire = { readonly type: "enfant"; readonly enfant: Id } | { readonly type: "relais"; readonly prenom: string };
export interface DetailEnfant {
  readonly qui: Beneficiaire;
  /** Jours de 8 h ou plus. */
  readonly joursPleins: number;
  readonly joursPartiels: number;
  /** Durée totale des jours de moins de 8 h. */
  readonly minutesPartielles: number;
  readonly majore: boolean;
  readonly montant: Centimes;
}
const cle = (q: Beneficiaire): string => (q.type === "enfant" ? `e:${q.enfant}` : `r:${q.prenom}`);
function reunir(l: readonly DetailEnfant[]): DetailEnfant[] {
  const par = new Map<string, DetailEnfant>();
  for (const d of l) {
    const x = par.get(cle(d.qui));
    par.set(cle(d.qui), x ? { qui: x.qui, joursPleins: x.joursPleins + d.joursPleins, joursPartiels: x.joursPartiels + d.joursPartiels, minutesPartielles: x.minutesPartielles + d.minutesPartielles, majore: x.majore || d.majore, montant: somme([x.montant, d.montant]) } : d);
  }
  return [...par.values()];
}

export interface HeuresSupMois {
  readonly duesMinutes: number;
  readonly jours: readonly { readonly date: DateIso; readonly totalMinutes: number; readonly duesMinutes: number }[];
  /** Journées à l'horaire incomplet, pas comptées. */
  readonly incomplets: readonly DateIso[];
}
/** `avant` : seulement les jours strictement avant cette date ; null = tout le mois. */
export function heuresSupMois(mois: Mois, avant: DateIso | null): HeuresSupMois {
  const jours: { date: DateIso; totalMinutes: number; duesMinutes: number }[] = [], incomplets: DateIso[] = [];
  for (const j of mois.jours) {
    if (avant !== null && j.date >= avant) continue;
    const h = heuresSup(j);
    if (h.etat === "incomplet") incomplets.push(j.date); else if (h.etat === "ok" && h.duesMinutes > 0) jours.push({ date: j.date, totalMinutes: h.totalMinutes, duesMinutes: h.duesMinutes });
  }
  return { duesMinutes: jours.reduce((t, j) => t + j.duesMinutes, 0), jours, incomplets };
}

/** Totaux communs au mois et à l'année, en centimes. */
export interface Totaux {
  readonly netImposable: Centimes;
  readonly indemnites: Centimes;
  /** Net imposable, indemnités et valeur des repas fournis par les parents. */
  readonly recu: Centimes;
  readonly abattement: Centimes;
  readonly parEnfant: readonly DetailEnfant[];
  readonly joursAccueil: number;
  /** Journées d'enfant à revoir : horaire incomplet (non compté) ou créneaux qui se chevauchent (comptés deux fois). Le montant est provisoire. */
  readonly horairesIncomplets: number;
  /** Au moins un jour d'accueil sans SMIC connu : l'abattement est incomplet, ne pas déclarer. */
  readonly smicManquant: boolean;
  /** Repas fournis par les parents, déjà comptés dans `recu`. */
  readonly repas: Repas;
}
export interface BilanMois extends Totaux {
  readonly annee: number;
  readonly mois: number;
  /** false : il manque un montant demandé, `recu` est partiel. */
  readonly salaireSaisi: boolean;
  /** Négatif si l'abattement dépasse le reçu : il se déduit alors des autres mois. */
  readonly resteImposable: Centimes;
}
/** `ficheEmployeur` : dit si les indemnités sont à saisir. N'a aucun effet sur les montants. */
export function bilanMois(mois: Mois, annee: Annee, enfants: readonly Enfant[], bareme: Bareme, ficheEmployeur?: Employeur): BilanMois {
  const details: DetailEnfant[] = []; let joursAccueil = 0, horairesIncomplets = 0, smicManquant = false;
  for (const j of mois.jours) {
    if (j.sansAccueil !== null) continue;
    if (j.presences.some((p) => !p.absent)) joursAccueil++;
    for (const p of j.presences) {
      const a = abattementPresence(p, j.date, annee, enfants, bareme);
      if (!p.absent && defautPresence(p.creneaux)) horairesIncomplets++;
      if (a.etat === "sans-smic") smicManquant = true;
      if (a.etat !== "ok") continue;
      const plein = a.minutes >= 480, qui: Beneficiaire = p.qui.type === "enfant" ? { type: "enfant", enfant: p.qui.enfant } : { type: "relais", prenom: p.qui.prenom.trim() };
      details.push({ qui, joursPleins: plein ? 1 : 0, joursPartiels: plein ? 0 : 1, minutesPartielles: plein ? 0 : a.minutes, majore: a.majore, montant: a.montant });
    }
  }
  const netImposable = mois.netImposable ?? centimes(0), indemnites = mois.indemnites ?? centimes(0), repas = repasDuMois(mois, annee, enfants), recu = somme([netImposable, indemnites, repas.montant]), abattement = somme(details.map((d) => d.montant));
  return { annee: mois.annee, mois: mois.mois, netImposable, indemnites, recu, abattement, resteImposable: centimes(recu - abattement), salaireSaisi: mois.netImposable !== null && !indemnitesManquent(mois, ficheEmployeur ? { ficheEmployeur } : {}), parEnfant: reunir(details), joursAccueil, horairesIncomplets, smicManquant, repas };
}

export type Montants = NonNullable<Annee["montantsDeclares"]>;
/** Le plancher à 0 s'applique une seule fois, sur le total : un mois négatif se déduit des autres. */
export function totaliser(l: readonly BilanMois[]): Montants {
  const recu = somme(l.map((x) => x.recu)), abattement = somme(l.map((x) => x.abattement));
  return { recu, abattement, resteImposable: centimes(Math.max(0, recu - abattement)) };
}

/** Choix le plus avantageux ; à égalité, avec l'abattement. */
export type Choix = "avec" | "sans";
/** Ce que la déclaration reçoit vraiment. Sans abattement : le salaire seul, sans les indemnités ni les repas. */
const montantsDuChoix = (m: Montants, net: Centimes, choix: Choix): Montants => (choix === "avec" ? m : { recu: net, abattement: centimes(0), resteImposable: net });

export interface LigneMois { readonly bilan: BilanMois; readonly etape: EtapeMois; readonly heuresSup: HeuresSupMois }
export interface BilanAnnee extends Totaux {
  readonly annee: number;
  readonly declaree: boolean;
  /** Les mois commencés, dans l'ordre. Les totaux portent sur eux tous. */
  readonly mois: readonly LigneMois[];
  /** Numéros des mois clôturés, de 1 à 12. */
  readonly clotures: readonly number[];
  /** Pour une année déclarée, `recu`, `abattement` et `resteImposable` sont les montants enregistrés à la déclaration. */
  readonly resteImposable: Centimes;
  /** Avec abattement, recalculé aujourd'hui, même pour une année déclarée. */
  readonly calcul: Montants;
  /** Pour une année déclarée, le choix fait ce jour-là. */
  readonly choix: Choix;
  /** Année déclarée dont le calcul d'aujourd'hui donne autre chose : ce qu'il donne. Sinon null. */
  readonly recalcul: Montants | null;
  /** Aucun montant du SMIC daté de cette année : le dernier connu a servi. */
  readonly smicAVerifier: boolean;
  readonly heuresSupMinutes: number;
}
/** `seulementClotures` : montant provisoire d'une année en cours. */
export function bilanAnnee(mois: readonly Mois[], reglages: Annee, ctx: Pick<Contexte, "enfants" | "aujourdhui" | "ficheEmployeur">, bareme: Bareme, seulementClotures = false): BilanAnnee {
  const tous = vivants(mois).filter((m) => m.annee === reglages.annee).sort((a, b) => a.mois - b.mois);
  const l = tous.filter((m) => m.cloture || (!seulementClotures && commence(m))).map((m): LigneMois => ({ bilan: bilanMois(m, reglages, ctx.enfants, bareme, ctx.ficheEmployeur), etape: etapeMois(m, ctx), heuresSup: heuresSupMois(m, m.cloture ? null : ctx.aujourdhui) }));
  const b = l.map((x) => x.bilan), calcul = totaliser(b), net = somme(b.map((x) => x.netImposable)), meilleur: Choix = calcul.resteImposable <= net ? "avec" : "sans", garde = reglages.declaree ? reglages.montantsDeclares : null, montants = garde ?? calcul, total = (f: (x: BilanMois) => number) => b.reduce((t, x) => t + f(x), 0);
  // Montants gardés sous leur forme « sans abattement ». Les plus anciens gardent ceux de l'abattement même s'il n'a pas servi.
  const sans = garde !== null && calcul.recu > net && identique(garde, montantsDuChoix(garde, net, "sans")), choix: Choix = garde ? (sans || garde.resteImposable > net ? "sans" : "avec") : meilleur;
  const aujourdhui = montantsDuChoix(calcul, net, meilleur);
  return {
    annee: reglages.annee, declaree: reglages.declaree, mois: l, clotures: tous.filter((m) => m.cloture).map((m) => m.mois),
    netImposable: net, indemnites: somme(b.map((x) => x.indemnites)), ...montants, calcul, choix, recalcul: garde === null || identique(garde, calcul) || identique(garde, aujourdhui) ? null : aujourdhui,
    parEnfant: reunir(b.flatMap((x) => x.parEnfant)), joursAccueil: total((x) => x.joursAccueil), horairesIncomplets: total((x) => x.horairesIncomplets), smicManquant: b.some((x) => x.smicManquant), smicAVerifier: smicAVerifier(reglages, bareme),
    repas: totalRepas(b.map((x) => x.repas)), heuresSupMinutes: l.reduce((t, x) => t + x.heuresSup.duesMinutes, 0)
  };
}

/** SMIC utilisé au fil de l'année, un élément par changement. Vient des jours réels du calendrier, pas des présences. */
export function smicsDeLAnnee(reglages: Annee, bareme: Bareme): { readonly du: DateIso; readonly smic: Centimes | null }[] {
  const debut = `${reglages.annee}-01-01` as DateIso, dates = [debut, ...bareme.map((s) => s.du).filter((d) => d > debut && d.startsWith(`${reglages.annee}-`))], out: { du: DateIso; smic: Centimes | null }[] = [];
  for (const du of dates) { const smic = smicPour(du, reglages, bareme); if (!out.length || out[out.length - 1]?.smic !== smic) out.push({ du, smic }); }
  return out;
}

// --- Déclaration
export type ManqueAnnee =
  /** `mois` : numéros concernés, de 1 à 12. */
  | { readonly type: "mois-a-cloturer" | "horaires-incomplets" | "salaire-a-saisir"; readonly mois: readonly number[] }
  | { readonly type: "smic-manquant" | "smic-a-verifier" };
/** Vide : l'année peut être déclarée. À demander sur le bilan de tous les mois. */
export function manqueAuBilan(b: BilanAnnee): ManqueAnnee[] {
  const dans = (f: (x: BilanMois) => boolean) => b.mois.filter((x) => f(x.bilan)).map((x) => x.bilan.mois), l: ManqueAnnee[] = [];
  const ouverts = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => !b.clotures.includes(m)), horaires = dans((x) => x.horairesIncomplets > 0), salaires = dans((x) => !x.salaireSaisi);
  if (ouverts.length) l.push({ type: "mois-a-cloturer", mois: ouverts });
  if (horaires.length) l.push({ type: "horaires-incomplets", mois: horaires });
  if (salaires.length) l.push({ type: "salaire-a-saisir", mois: salaires });
  if (b.smicManquant) l.push({ type: "smic-manquant" }); else if (b.smicAVerifier) l.push({ type: "smic-a-verifier" });
  return l;
}
/** Seule réponse à « l'année est-elle prête ? » : partout où une déclaration est proposée. */
export const estPrete = (b: BilanAnnee): boolean => b.declaree || manqueAuBilan(b).length === 0;
/** Les montants peuvent encore changer. Un forfait repas à vérifier n'empêche pas de déclarer. */
export const estProvisoire = (b: BilanAnnee): boolean => !b.declaree && (!estPrete(b) || b.repas.aVerifier);
/** Ce qui sera gardé dans `montantsDeclares`. */
export const montantsAGarder = (b: BilanAnnee): Montants => montantsDuChoix(b.calcul, b.netImposable, b.choix);
/** Place de l'assistante maternelle sur la déclaration : premier ou second nom. */
export type Declarant = 1 | 2;
/** Employeur personne morale (mairie, CCAS, crèche, association) : 1AJ ou 1BJ. Un ou plusieurs particuliers : 1AA ou 1BA. Source : notice 2041-GJ. */
export type CaseRevenu = "1AJ" | "1BJ" | "1AA" | "1BA";
/** La même pour tous les employeurs. */
export type CaseAbattement = "1GA" | "1HA";
export interface Declaration {
  /** Il manque encore quelque chose (`manqueAuBilan`). Jamais pour une année déclarée. */
  readonly provisoire: boolean;
  readonly choix: Choix;
  /** Avec : salaires et indemnités, moins l'abattement (au plus égal au reçu). Calcul refait sur les euros reportés. */
  readonly avec: { readonly recu: Euros; readonly abattement: Euros; readonly resteImposable: Euros };
  /** Sans : salaire seul, les indemnités ne se déclarent pas. */
  readonly sans: { readonly resteImposable: Euros };
  /** À reporter en ligne, selon le choix. `montant` null : laisser la case vide. */
  readonly cases: { readonly revenu: { readonly case: CaseRevenu; readonly montant: Euros }; readonly abattement: { readonly case: CaseAbattement; readonly montant: Euros | null } };
  /** Sur papier, la case du revenu reçoit le montant après abattement. */
  readonly papier: { readonly revenu: Euros; readonly abattement: Euros | null };
}
/** null si un SMIC manque : aucun montant à déclarer ne peut être donné. */
export function declaration(b: BilanAnnee, declarant: Declarant = 1, employeur: Employeur["type"] = null): Declaration | null {
  if (b.smicManquant && !b.declaree) return null;
  // Déclarée sans abattement : la comparaison garde les montants de l'abattement, recalculés.
  const m: Montants = b.choix === "sans" && b.declaree ? b.calcul : b, recu = arrondirEuro(m.recu), abattement = arrondirEuro(centimes(Math.min(m.abattement, m.recu))), reste = Math.max(0, recu - abattement) as Euros, sans = arrondirEuro(b.netImposable);
  const avecAbattement = b.choix === "avec", revenu: CaseRevenu = employeur === "parents" ? (declarant === 2 ? "1BA" : "1AA") : declarant === 2 ? "1BJ" : "1AJ", abatt: CaseAbattement = declarant === 2 ? "1HA" : "1GA";
  return {
    provisoire: !b.declaree && manqueAuBilan(b).length > 0, choix: avecAbattement ? "avec" : "sans",
    avec: { recu, abattement, resteImposable: reste }, sans: { resteImposable: sans },
    cases: { revenu: { case: revenu, montant: avecAbattement ? recu : sans }, abattement: { case: abatt, montant: avecAbattement ? abattement : null } },
    papier: avecAbattement ? { revenu: reste, abattement } : { revenu: sans, abattement: null }
  };
}
