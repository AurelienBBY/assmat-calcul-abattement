/** Ce que le tableau de la semaine dessine pour un jour. */
import { ferieLe } from "../../core/calendrier.ts";
import { jourDu, vivants } from "../../core/contexte.ts";
import { horaireHabituel, horaireType, memesCreneaux } from "../../core/horaires.ts";
import type { Creneau, Jour } from "../../core/modele.ts";
import type { DateIso } from "../../core/types.ts";
import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
import { ABSENT, etatAffiche, lignes, placer, utiles, type EtatAffiche } from "../../ui/saisie/jour/outils.ts";

export interface Barre { readonly ligne: string; readonly rang: number; readonly c: Creneau; readonly ou: readonly [number, number]; /** Part de la largeur, de 0 à 1, quand deux horaires d'un module (deux réunions) se chevauchent. */ readonly large?: readonly [number, number] }
export interface Colonne {
  readonly cle: string;
  readonly nom: string;
  readonly couleur: string;
  readonly barres: readonly Barre[];
  /** Horaire habituel, quand il diffère. */
  readonly habituel: readonly [number, number] | null;
  readonly absence: { readonly ou: readonly [number, number]; readonly texte: string } | null;
  /** Écart avec l'habitude : heures en gras. */
  readonly ecart: boolean;
}
export interface JourTrace {
  readonly date: DateIso;
  readonly jour: Jour | null;
  readonly etat: EtatAffiche;
  readonly colonnes: readonly Colonne[];
  /** Horaires des modules (les réunions). `aCote` : l'un recouvre un accueil, ils ont leur propre colonne pour ne rien cacher. */
  readonly annexes: readonly (Barre & { readonly nom: string })[];
  readonly aCote: boolean;
}
const vide = (c: Creneau): boolean => c.arrivee === null && c.depart === null;

/** Deux réunions qui se chevauchent sont dessinées côte à côte. */
function repartir<B extends Barre>(l: readonly B[]): B[] {
  const voies: number[] = [], places = new Map<B, number>(); // voies : fin du dernier horaire de chacune
  for (const b of [...l].sort((x, y) => x.ou[0] - y.ou[0])) { const libre = voies.findIndex((fin) => fin <= b.ou[0]), k = libre < 0 ? voies.length : libre; voies[k] = b.ou[1]; places.set(b, k); }
  return voies.length < 2 ? [...l] : l.map((b) => { const k = places.get(b) ?? 0; return { ...b, large: [k / voies.length, (k + 1) / voies.length] }; });
}
export function tracer(o: MoisOuvert, date: DateIso): JourTrace {
  const enfants = o.etat.dossier.enfants, mois = o.mois, note = jourDu(mois, date), jour = note?.sansAccueil === null ? note : null, etat = etatAffiche(o, date);
  const colonnes = jour ? lignes(jour, enfants).map(({ cle, nom, couleur, enfant, presence: p }): Colonne => {
    const h = enfant ? horaireHabituel(enfant, date) : null, propose = enfant ? horaireType(enfant, date) : null, ecart = enfant === null || p.absent || !h || !memesCreneaux(p.creneaux, [h]);
    const l = p.absent ? [] : utiles(p.creneaux), manque = l.some(({ c }) => c.arrivee === null || c.depart === null);
    return {
      cle, nom, couleur, ecart,
      barres: l.map(({ c, rang }) => ({ ligne: cle, rang, c, ou: placer(c, rang ? null : propose) })),
      habituel: h && ecart && !p.absent && !manque ? placer(h, null) : null,
      absence: p.absent ? { ou: placer({ arrivee: null, depart: null }, propose), texte: ABSENT[p.motif] } : null
    };
  }) : [];
  const annexes = repartir(jour ? o.etat.modules.horaires.flatMap((h) => h.lire(jour).flatMap((c, rang) => (vide(c) ? [] : [{ ligne: h.id, nom: h.nom, rang, c, ou: placer(c, null) }]))) : []);
  return {
    date, jour: note, etat, colonnes, annexes,
    aCote: annexes.some((r) => colonnes.some((c) => c.barres.some((b) => b.ou[0] < r.ou[1] && r.ou[0] < b.ou[1])))
  };
}
/** Toutes les heures à montrer dans la semaine, horaires habituels compris : l'échelle ne saute pas d'un jour à l'autre. */
export function heuresDe(o: MoisOuvert, l: readonly JourTrace[]): number[] {
  return l.flatMap((j) => [
    ...j.colonnes.flatMap((c) => [...c.barres.flatMap((b) => b.ou), ...(c.absence?.ou ?? [])]), ...j.annexes.flatMap((r) => r.ou),
    ...(ferieLe(j.date) ? [] : vivants(o.enfants).flatMap((e) => { const h = horaireHabituel(e, j.date); return h ? placer(h, null) : []; }))
  ]);
}
