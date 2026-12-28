<script lang="ts">
  /** Un module qui plante ne casse ni la page ni les autres : une phrase prend sa place. */
  import type { Snippet } from "svelte";
  import type { Etat } from "../etat.svelte.ts";
  const { etat, id, nom, sinon, children }: { etat: Etat; id: string; nom: string; /** À montrer aussi quand il a planté (le tableau, pour une vue). */ sinon?: Snippet; children: Snippet } = $props();
</script>

<svelte:boundary onerror={(e) => etat.modules.signaler(id, e)}>
  {@render children()}
  {#snippet failed()}<p class="panne" role="alert">« {nom} » n'a pas pu s'afficher. Le reste n'est pas touché.</p>{@render sinon?.()}{/snippet}
</svelte:boundary>

<style>.panne{ color: var(--alerte); font-weight: 700; }</style>
