<script lang="ts">
  /** Captures d'un module ; chacune s'agrandit. */
  import type { Module } from "../../modules/contrat.ts";
  import { Fenetre } from "../composants/index.ts";
  import { imageDe } from "./images.ts";
  const { m }: { m: Module } = $props();
  const l = $derived(m.presentation.captures.flatMap((c) => { const image = imageDe(m.id, c.nom); return image ? [{ ...c, image }] : []; }));
  let agrandie = $state.raw<{ readonly legende: string; readonly image: string } | null>(null);
</script>

<div class={["galerie", { seule: l.length < 2 }]} role="group" aria-label="Captures">
  {#each l as c (c.nom)}
    <figure><button type="button" aria-haspopup="dialog" aria-label={`Agrandir : ${c.legende}`} onclick={() => { agrandie = c; }}><img src={c.image} alt="" /></button><figcaption class="petit doux">{c.legende}</figcaption></figure>
  {/each}
</div>
<p class="petit doux">Toucher une image pour l'agrandir. Les prénoms et les montants sont inventés.</p>
<Fenetre ouverte={agrandie !== null} titre={agrandie?.legende ?? ""} large onfermer={() => { agrandie = null; }}>
  {#if agrandie}<img class="agrandie" src={agrandie.image} alt={agrandie.legende} />{/if}
</Fenetre>

<style>
  .galerie{ display: grid; grid-auto-flow: column; justify-content: start; grid-auto-columns: max-content; gap: .9rem; overflow-x: auto; scroll-snap-type: x proximity; padding: 6px 6px 10px; margin: 0 -6px; }
  figure{ display: grid; grid-template-columns: min-content; gap: .4rem; margin: 0; min-width: 0; scroll-snap-align: start; align-content: start; }
  button{ display: block; padding: 0; border: 1px solid var(--trait); border-radius: var(--r-moyen); background: #fff; overflow: hidden; cursor: zoom-in; }
  button:hover{ border-color: var(--encre); }
  .galerie img{ display: block; width: auto; height: 17rem; max-width: 46rem; }
  .seule figure{ grid-template-columns: minmax(0, max-content); }
  .seule img{ height: auto; max-width: 100%; max-height: 24rem; }
  .agrandie{ display: block; width: 100%; max-width: max-content; margin: 0 auto; border: 1px solid var(--trait); border-radius: var(--r-petit); }
  /* Plus large que la fenêtre commune : une capture se lit à sa vraie taille. */
  :global(dialog[open].large:has(> .corps > .agrandie)){ width: min(72rem, calc(100vw - 2rem)); }
</style>
