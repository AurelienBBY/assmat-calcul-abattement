/**
 * Tirer une heure, à la souris ou au doigt. Seuls lisent `valeur` ceux qui montrent l'heure tirée : pendant le geste,
 * rien d'autre n'est redessiné ni recalculé, et rien n'est enregistré avant le relâcher.
 */
import type { Minutes } from "../../../core/types.ts";
import { cleBord, finirSuite, type Bord } from "./outils.ts";

const PAS = 5, SEUIL = 3, ATTENTE = 450;
/** Réglage à la minute : autant de pixels par minute. */
const FINESSE = 5;

export interface Geste {
  readonly bord: Bord;
  /** Heure affichée au départ, et bornes à ne pas dépasser. */
  readonly depuis: number;
  readonly limites: readonly [number, number];
  /** L'heure manque : tout déplacement compte, même revenu au départ. */
  readonly manque: boolean;
  readonly axe: "x" | "y";
  readonly minutesParPixel: number;
  /** null : annulé ou inchangé. */
  readonly fin: (v: Minutes | null) => void;
}

class Tirage {
  /** Reste après le geste, pour la bulle. */
  bord = $state.raw<Bord | null>(null);
  enCours = $state(false);
  /** Réglage à la minute, après un instant immobile. */
  minute = $state(false);
  valeur = $state(0 as Minutes);
  readonly #cle = $derived(this.enCours && this.bord ? cleBord(this.bord) : null);
  #finir: ((garder: boolean) => void) | null = null;

  tient(cle: string): boolean { return this.#cle === cle; }
  /** L'heure tirée si c'est celle-ci, sinon celle qui est enregistrée. */
  heure<T>(cle: string, sinon: T): Minutes | T { return this.#cle === cle ? this.valeur : sinon; }
  fermer(): void { this.#finir?.(false); this.bord = null; finirSuite(); }

  debuter(e: PointerEvent & { currentTarget: HTMLElement }, g: Geste): void {
    this.fermer();
    const el = e.currentTarget, id = e.pointerId, lieu = (x: PointerEvent): number => (g.axe === "x" ? x.pageX : x.pageY);
    let origine = lieu(e), dernier = origine, base = g.depuis, bouge = false, minuterie = 0;
    const attendre = (): void => {
      clearTimeout(minuterie);
      if (!this.minute) minuterie = window.setTimeout(() => { this.minute = true; base = this.valeur; origine = dernier; }, ATTENTE);
    };
    const bouger = (x: PointerEvent): void => {
      if (x.pointerId !== id) return;
      if (x.pointerType === "mouse" && !(x.buttons & 1)) { finir(true); return; } // relâché là où la page ne l'a pas su
      const ici = lieu(x);
      if (Math.abs(ici - dernier) > 2) { dernier = ici; attendre(); }
      if (!bouge && Math.abs(ici - origine) < SEUIL) return;
      bouge = true;
      const v = this.minute ? base + Math.round((ici - origine) / FINESSE) : Math.round((base + (ici - origine) * g.minutesParPixel) / PAS) * PAS;
      this.valeur = Math.min(g.limites[1], Math.max(g.limites[0], v)) as Minutes;
    };
    const lever = (x: PointerEvent): void => { if (x.pointerId === id) finir(true); };
    const perdre = (x: PointerEvent): void => { if (x.pointerId === id) finir(false); };
    const touche = (x: KeyboardEvent): void => { if (x.key !== "Escape") return; x.preventDefault(); x.stopPropagation(); finir(false); };
    const finir = (garder: boolean): void => {
      if (this.#finir !== finir) return;
      this.#finir = null;
      clearTimeout(minuterie);
      window.removeEventListener("pointermove", bouger); window.removeEventListener("pointerup", lever);
      window.removeEventListener("pointercancel", perdre); window.removeEventListener("lostpointercapture", perdre); window.removeEventListener("keydown", touche, true);
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
      const v = this.valeur; this.enCours = false; this.minute = false;
      g.fin(garder && bouge && (v !== g.depuis || g.manque) ? v : null);
    };
    this.#finir = finir;
    this.bord = g.bord; this.valeur = g.depuis as Minutes; this.minute = false; this.enCours = true;
    el.setPointerCapture(id);
    window.addEventListener("pointermove", bouger); window.addEventListener("pointerup", lever);
    window.addEventListener("pointercancel", perdre); window.addEventListener("lostpointercapture", perdre); window.addEventListener("keydown", touche, true);
    attendre();
  }
}
/** Un seul geste à la fois dans tout le logiciel. */
export const tirage = new Tirage();
