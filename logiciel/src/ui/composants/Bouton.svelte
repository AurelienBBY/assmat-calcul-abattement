<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import Icone from "./Icone.svelte";
  import type { NomIcone } from "./icones.ts";

  interface Props extends HTMLButtonAttributes {
    genre?: "principal" | "simple" | "discret";
    gros?: boolean;
    icone?: NomIcone | undefined;
    children: Snippet;
  }
  let { genre = "simple", gros = false, icone, children, class: classe, type = "button", ...reste }: Props = $props();
</script>

<button {...reste} {type} class={["bouton", genre, { gros }, classe]} data-genre={genre}>
  {#if icone}<Icone nom={icone} />{/if}{@render children()}
</button>

<style>
  .bouton{ display: inline-flex; align-items: center; justify-content: center; gap: var(--e-2); min-height: var(--cible); padding: .3rem 1.05rem; border: 1px solid var(--trait-champ); border-radius: var(--r-rond); background: var(--surface); color: var(--encre); font-family: var(--police-titre); font-weight: 650; font-size: .95rem; line-height: 1.2; text-align: center; transition: background-color .18s, box-shadow .18s, transform .18s; }
  .bouton:hover:not(:disabled){ background: var(--surface-2); }
  .bouton:active:not(:disabled){ transform: scale(.97); }
  .bouton:disabled{ opacity: .45; cursor: not-allowed; }
  .principal{ background: var(--encre); color: var(--sur-encre); border-color: transparent; }
  .principal:hover:not(:disabled){ background: var(--encre); transform: translateY(-1px); }
  .principal:hover:not(:disabled, :focus-visible){ box-shadow: 0 5px 14px rgb(32 27 46 / .28); }
  .discret{ border-color: transparent; background: transparent; padding-inline: .6rem; text-decoration: underline; text-underline-offset: .2em; }
  .discret:hover:not(:disabled){ background: var(--survol); }
  .gros{ min-height: 3.5rem; padding-inline: 1.9rem; font-size: 1.18rem; font-weight: 750; }
</style>
