<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import Icone from "./Icone.svelte";
  import type { NomIcone } from "./icones.ts";

  /** `nom` est lu à voix haute et affiché au survol. `signal` ajoute un point et complète le nom. */
  interface Props extends Omit<HTMLButtonAttributes, "aria-label" | "title" | "children"> {
    nom: string;
    icone?: NomIcone | undefined;
    texte?: string | undefined;
    signal?: string | undefined;
  }
  let { nom, icone, texte, signal, class: classe, ...reste }: Props = $props();
  const complet = $derived(signal ? `${nom}, ${signal}` : nom);
</script>

<button {...reste} type="button" class={["rond", classe]} aria-label={complet} title={complet}>
  {#if icone}<Icone nom={icone} taille="1.35rem" />{:else}<span aria-hidden="true">{texte}</span>{/if}
  {#if signal}<i aria-hidden="true"></i>{/if}
</button>

<style>
  .rond{ position: relative; flex: none; width: var(--cible); height: var(--cible); padding: 0; border: 1px solid var(--trait-champ); border-radius: 50%; background: var(--surface); color: var(--encre); display: inline-grid; place-items: center; font-weight: 800; transition: background-color .18s, transform .18s; }
  .rond:hover:not(:disabled){ background: var(--surface-2); }
  .rond:active:not(:disabled){ transform: scale(.97); }
  .rond:disabled{ opacity: .35; cursor: not-allowed; }
  :global(.ilot) .rond{ border-color: transparent; background: rgb(255 255 255 / .42); }
  :global(.ilot) .rond:hover:not(:disabled){ background: rgb(255 255 255 / .7); }
  i{ position: absolute; top: 0; right: 0; width: .7rem; height: .7rem; border-radius: 50%; background: var(--alerte); border: 2px solid var(--papier); }
</style>
