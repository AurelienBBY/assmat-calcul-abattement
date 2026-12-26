<script lang="ts">
  import type { Snippet } from "svelte";
  let { titre, resume, etiquette, ouvert = $bindable(false), children }: { titre: string; resume?: string | undefined; etiquette?: Snippet | undefined; ouvert?: boolean; children: Snippet } = $props();
</script>

<details bind:open={ouvert}>
  <summary>
    <i aria-hidden="true"></i>
    <span class="textes"><span class="ligne"><span class="titre" role="heading" aria-level="2">{titre}</span>{#if etiquette}{@render etiquette()}{/if}</span>{#if resume}<span class="petit doux">{resume}</span>{/if}</span>
  </summary>
  <div class="corps">{@render children()}</div>
</details>

<style>
  details{ background: var(--surface); border-radius: var(--r-carte); min-width: 0; }
  summary{ display: flex; align-items: center; gap: var(--e-3); min-height: 5rem; padding: 1rem 1.4rem; border-radius: var(--r-carte); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker{ display: none; }
  summary:hover .titre{ text-decoration: underline; text-underline-offset: .2em; }
  i{ flex: none; width: .6rem; height: .6rem; border: solid var(--encre); border-width: 0 .15rem .15rem 0; transform: rotate(-45deg); transition: transform .2s; }
  details[open] i{ transform: rotate(45deg); }
  .textes{ flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); gap: .1rem; min-width: 0; }
  .ligne{ display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-1) var(--e-3); }
  .titre{ font-family: var(--police-titre); font-weight: 800; font-size: var(--t-carte); letter-spacing: -.02em; line-height: 1.2; }
  .corps{ display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); padding: .2rem 1.4rem 1.4rem; }
  /* Ouverture progressive là où le moteur sait le faire ; ailleurs, elle est immédiate. */
  @supports (interpolate-size: allow-keywords){
    details{ interpolate-size: allow-keywords; }
    details::details-content{ height: 0; overflow: clip; transition: height .32s var(--courbe), content-visibility .32s allow-discrete; }
    details[open]::details-content{ height: auto; }
    /* Une fois ouvert, l'anneau du clavier des champs ne doit pas être coupé. */
    details[open]:not(:has(:focus-visible))::details-content{ overflow: clip; overflow-clip-margin: 10px; }
    details[open]:has(:focus-visible)::details-content{ overflow: visible; }
  }
  .titre{ min-width: 0; }
  @media (forced-colors: active){ details{ border: 1px solid; } }
</style>
