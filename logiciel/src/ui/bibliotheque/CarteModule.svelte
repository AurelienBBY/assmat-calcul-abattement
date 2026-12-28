<script lang="ts">
  import type { Module } from "../../modules/contrat.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { basculer, phraseEffet, phraseUtilise } from "./gestes.ts";
  import Interrupteur from "./Interrupteur.svelte";
  import { pageModule } from "./page.svelte.ts";
  import Picto from "./Picto.svelte";
  const { etat, m }: { etat: Etat; m: Module } = $props();
  const id = $props.id(), p = $derived(m.presentation), retenu = $derived(etat.modules.retenu(m.id));
</script>

<article class="module" aria-labelledby="{id}-nom" data-carte-module={m.id}>
  <button type="button" class="ouvrir" aria-haspopup="dialog" aria-labelledby="{id}-nom {id}-plus" aria-describedby="{id}-resume {id}-effet" onclick={() => pageModule.ouvrir(m.id)}>
    <span class="image ilot" style:background={p.couleur}><Picto traces={p.picto} /></span>
    <span class="texte">
      <span class="nom" id="{id}-nom">{m.nom}</span>
      <span class="doux" id="{id}-resume">{p.resume}</span>
      <span class={["effet", { oui: m.famille === "situation" || p.effet }]} id="{id}-effet">{phraseEffet(m)}</span>
      <span class="plus" id="{id}-plus">En savoir plus</span>
    </span>
  </button>
  <div class="pied">
    <Interrupteur nom={m.nom} actif={etat.modules.actif(m.id)} decrit={retenu === null ? undefined : `${id}-retenu`} onchange={(v) => { void basculer(etat, m, v); }} />
    {#if retenu !== null}<p class="petit doux" id="{id}-retenu">{phraseUtilise(retenu)}</p>{/if}
  </div>
</article>

<style>
  .module{ display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr auto; border: 0 solid; border-radius: 1.3rem; background: var(--surface); overflow: hidden; transition: transform .18s; }
  .module:hover{ transform: translateY(-3px); }
  .module:has(.ouvrir:focus-visible){ outline: 3px solid var(--foyer); outline-offset: 3px; }
  .ouvrir{ display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 6.8rem 1fr; padding: 0; border: 0; background: none; text-align: left; }
  .ouvrir:focus-visible{ outline: none; box-shadow: none; }
  .image{ display: grid; place-items: center; }
  .texte{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .35rem; align-content: start; padding: .95rem 1.05rem .35rem; }
  .nom{ font-family: var(--police-titre); font-weight: 700; font-size: 1.18rem; line-height: 1.15; }
  .plus{ font-size: var(--t-petit); font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  .effet{ color: var(--doux); font-size: var(--t-petit); font-weight: 650; }
  .oui{ display: flex; align-items: center; gap: .4rem; color: var(--encre); }
  .oui::before{ content: "€" / ""; flex: none; display: grid; place-content: center; width: 1.3rem; height: 1.3rem; border-radius: 50%; background: #ffc93c; color: #201b2e; font-weight: 800; }
  .pied{ padding: .2rem .85rem .8rem; }
  .pied p{ padding: 0 .2rem; }
  @media (forced-colors: active){ .module{ border-width: 1px; } }
</style>
