<script lang="ts" generics="T extends string | number">
  import { tick, untrack } from "svelte";
  import { creerSaisie } from "../../composants/saisie.svelte.ts";
  import type { Lecture } from "../../formats.ts";

  /**
   * Case du tableau : mêmes règles que ChampHeure (texte incompris gardé, Échap rend la valeur), sans ses boutons − et +,
   * trop larges ici, et sans étiquette ni message propres : le tableau les montre une fois pour toutes les cases.
   * `rang` et `date` placent la case pour les déplacements au clavier, faits par le tableau.
   */
  interface Props {
    nom: string;
    valeur: T | null;
    lire: (texte: string) => Lecture<T>;
    ecrire: (valeur: T) => string;
    onchange: (valeur: T | null) => void;
    /** Texte à signaler ; null quand il est corrigé ou que la case disparaît. */
    onsignal: (texte: string | null, annuler: () => void) => void;
    rang: number;
    date: string;
    /** Étape de la touche Tab. */
    etape?: boolean;
    attendue?: boolean;
    decritPar: string;
  }
  let { nom, valeur, lire, ecrire, onchange, onsignal, rang, date, etape = false, attendue = false, decritPar }: Props = $props();
  const s = creerSaisie<T>(() => ({ valeur: () => valeur, lire, ecrire, onchange, onincompris: undefined }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });

  function annuler(): void { s.annuler(); entree?.focus(); void tick().then(() => entree?.select()); }
  $effect(() => {
    const texte = s.signale ? s.texte : null;
    if (texte === null) return;
    untrack(() => onsignal(texte, annuler));
    return () => untrack(() => onsignal(null, annuler));
  });

  function clavier(e: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
    const el = e.currentTarget, tout = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    if (e.key === "Escape") { if (s.annuler()) { e.preventDefault(); void tick().then(() => el.select()); } return; }
    // Au milieu d'un texte, les flèches gauche et droite déplacent le curseur.
    if (e.key === "ArrowLeft" && !tout && el.selectionStart !== 0) { e.stopPropagation(); return; }
    if (e.key === "ArrowRight" && !tout && el.selectionEnd !== el.value.length) { e.stopPropagation(); return; }
    // Le tableau déplace ensuite le foyer. Seule la touche Tab quitte une case incomprise, qui reste signalée.
    if ((e.key === "Enter" || e.key.startsWith("Arrow")) && !s.valider()) { e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "Tab") s.valider();
  }
</script>

<input bind:this={entree} type="text" class="nombre" autocomplete="off" spellcheck="false" tabindex="-1" data-rang={rang} data-date={date} data-etape={etape || undefined}
  aria-label={nom} aria-invalid={s.signale || undefined} aria-describedby={s.signale ? decritPar : undefined} data-incompris={s.incompris || undefined}
  placeholder={attendue ? "?" : undefined} value={s.texte}
  onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={clavier} />

<style>
  input{ display: block; width: 100%; height: 100%; min-width: 0; padding: 0; border: 0; border-radius: 0; background: transparent; text-align: center; font-size: inherit; font-weight: inherit; cursor: cell; }
  input:hover{ background: var(--survol); }
  /* L'anneau est à l'intérieur : dehors, les cases voisines le couvriraient. */
  input:focus{ outline: 3px solid var(--foyer); outline-offset: -3px; box-shadow: none; background: var(--papier); cursor: text; }
  input::placeholder{ color: var(--alerte); font-size: 1.2rem; font-weight: 800; opacity: 1; }
  input[aria-invalid]{ background: var(--papier); color: var(--alerte); font-weight: 800; text-decoration: underline wavy; text-underline-offset: .2em; box-shadow: inset 0 0 0 3px var(--alerte); }
</style>
