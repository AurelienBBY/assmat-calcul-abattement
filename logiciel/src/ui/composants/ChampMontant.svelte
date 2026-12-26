<script lang="ts">
  import type { Centimes } from "../../core/types.ts";
  import { lireMontant, montantNu } from "../formats.ts";
  import Champ, { type ProprietesChamp } from "./Champ.svelte";
  import { creerSaisie } from "./saisie.svelte.ts";

  interface Props extends ProprietesChamp {
    /** null = pas encore saisi, différent de 0. */
    valeur: Centimes | null;
    /** Seulement pour un texte compris ; null si le champ est vidé. */
    onchange: (valeur: Centimes | null) => void;
    onincompris?: ((texte: string) => void) | undefined;
    grand?: boolean;
  }
  let { valeur, onchange, onincompris, grand = false, desactive = false, erreur, ...champ }: Props = $props();
  const s = creerSaisie<Centimes>(() => ({ valeur: () => valeur, lire: lireMontant, ecrire: montantNu, onchange, onincompris }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });

  function clavier(e: KeyboardEvent): void {
    if (e.key === "Enter") { if (!s.valider()) e.preventDefault(); }
    else if (e.key === "Escape" && s.annuler()) e.preventDefault();
  }
</script>

<Champ {...champ} erreur={s.incompris ? "Montant non compris. Exemple : 1 850,40." : erreur}>
  {#snippet children(lien)}
    <div class={["cadre", { grand, faux: lien["aria-invalid"], desactive }]}>
      <input {...lien} data-incompris={s.incompris || undefined} bind:this={entree} type="text" inputmode="decimal" autocomplete="off" class="nombre" disabled={desactive} value={s.texte}
        onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={clavier} />
      <span aria-hidden="true">€</span>
    </div>
  {/snippet}
</Champ>

<style>
  .cadre{ display: flex; align-items: center; min-height: var(--cible); padding-right: .8rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  .cadre:focus-within{ outline: 3px solid var(--foyer); outline-offset: 2px; }
  .faux{ border: 2px solid var(--alerte); }
  .desactive{ opacity: .55; }
  input{ flex: 1; width: 100%; min-width: 0; min-height: calc(var(--cible) - 4px); padding: .45rem .75rem; border: 0; border-radius: inherit; background: transparent; }
  input:focus-visible{ outline: none; box-shadow: none; }
  span{ color: var(--doux); font-weight: 650; }
  .grand input{ min-height: 3.4rem; font-size: 1.4rem; font-weight: 800; }
</style>
