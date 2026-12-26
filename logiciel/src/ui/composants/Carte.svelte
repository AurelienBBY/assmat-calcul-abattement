<script lang="ts">
  import type { Snippet } from "svelte";
  import TitreAide from "./TitreAide.svelte";
  interface Props { titre?: string | undefined; niveau?: 1 | 2 | 3; aide?: string | undefined; actions?: Snippet | undefined; children: Snippet }
  let { titre, niveau = 2, aide, actions, children }: Props = $props();
</script>

<section class="carte" aria-label={titre}>
  {#if titre || actions}
    <div class="tete">
      {#if titre}<div class="titre"><TitreAide {titre} {niveau} {aide} /></div>{/if}
      {#if actions}<div class="rangee">{@render actions()}</div>{/if}
    </div>
  {/if}
  {@render children()}
</section>

<style>
  .carte{ background: var(--surface); border: 0 solid transparent; border-radius: var(--r-carte); padding: 1.2rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: .8rem; align-content: start; min-width: 0; }
  .tete{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-2) var(--e-4); }
  .titre{ min-width: 0; }
  @media (forced-colors: active){ .carte{ border-width: 1px; } }
</style>
