<script lang="ts">
  /** Les années les plus récentes en cartes ; toutes les autres, même très anciennes, dans une fenêtre. */
  import { tick } from "svelte";
  import { estPrete } from "../../core/bilan.ts";
  import { Bouton, Etiquette, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { montant, pluriel } from "../formats.ts";
  import { anneesJusqua, anneesPresentes, bilanDe, etatAnnee } from "./lecture.ts";

  const { etat, annee, onchoisir }: { etat: Etat; annee: number; onchoisir: (annee: number) => void } = $props();
  const CARTES = 3, PLUS = 5;
  let ouverte = $state(false), enPlus = $state(1), liste: HTMLElement | undefined = $state();

  const presentes = $derived(anneesPresentes(etat));
  /** L'année choisie est toujours visible, même ancienne. */
  const cartes = $derived.by(() => { const l = presentes.slice(0, CARTES); return l.includes(annee) ? l : [...l.slice(0, CARTES - 1), annee].sort((a, b) => b - a); });
  const toutes = $derived(ouverte ? anneesJusqua(etat, enPlus) : { annees: [], reste: false });

  function choisir(a: number): void { ouverte = false; if (a !== annee) onchoisir(a); }
  async function plusAnciennes(): Promise<void> {
    const n = toutes.annees.length;
    enPlus += PLUS; await tick();
    liste?.querySelectorAll<HTMLElement>("button")[n]?.focus();
  }
</script>

<div class="annees" role="group" aria-label="Choix de l'année">
  {#each cartes as a (a)}
    {const b = $derived(bilanDe(etat, a, true))} {const e = $derived(etatAnnee(etat, b))} {const n = $derived(b.clotures.length)}
    <button type="button" aria-pressed={a === annee} onclick={() => choisir(a)}>
      <span class="tete"><b>{a}</b><Etiquette etat={e.etat} texte={e.texte} /></span>
      <span class="ligne">{pluriel(n, "mois clôturé", "mois clôturés")} sur 12</span>
      <span class="ligne nombre">{#if !n && !b.declaree}Aucun montant pour l'instant{:else if b.smicManquant && !b.declaree}Abattement non calculé{:else if b.declaree && b.choix === "sans"}Sans abattement{:else}Abattement{!estPrete(b) ? " provisoire" : ""} : {montant(b.abattement)}{/if}</span>
    </button>
  {/each}
  <Bouton aria-haspopup="dialog" onclick={() => { enPlus = 1; ouverte = true; }}>Autres années</Bouton>
</div>

<Fenetre {ouverte} titre="Choisir une année" onfermer={() => { ouverte = false; }}>
  <p class="doux">Une année ancienne peut être ouverte pour y ajouter les mois qui manquent.</p>
  <div class="liste" bind:this={liste}>
    {#each toutes.annees as a (a)}
      {const b = $derived(bilanDe(etat, a, true))} {const e = $derived(etatAnnee(etat, b))}
      <button type="button" aria-pressed={a === annee} data-premier={a === annee || undefined} onclick={() => choisir(a)}>
        <b>{a}</b><Etiquette etat={e.etat} texte={e.texte} />
      </button>
    {/each}
  </div>
  {#if toutes.reste}<div><Bouton onclick={() => { void plusAnciennes(); }}>Années plus anciennes</Bouton></div>{/if}
</Fenetre>

<style>
  .annees{ display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: var(--e-3); align-items: stretch; }
  .annees > :global(.bouton){ align-self: end; justify-self: start; }
  .annees > button{ display: grid; align-content: start; gap: .15rem; min-height: var(--cible); padding: .85rem 1rem; border: 1px solid transparent; border-radius: var(--r-carte); background: var(--surface); color: var(--encre); text-align: left; transition: background-color .18s, transform .18s; }
  .annees > button:hover{ background: var(--survol); }
  .annees > button:active{ transform: scale(.98); }
  .annees > button[aria-pressed="true"]{ background: var(--plein); color: var(--sur-plein); }
  .tete{ display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--e-1) var(--e-2); }
  .tete b{ font-family: var(--police-titre); font-weight: 800; font-size: 1.45rem; }
  .ligne{ font-size: var(--t-petit); color: var(--doux); }
  [aria-pressed="true"] .ligne{ color: inherit; }
  .liste{ display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); gap: var(--e-2); }
  .liste button{ display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-1) var(--e-2); min-height: 3.4rem; padding: .5rem .9rem; border: 1px solid transparent; border-radius: .85rem; background: var(--surface-2); text-align: left; }
  .liste button:hover{ background: var(--survol); }
  .liste b{ font-family: var(--police-titre); font-size: 1.2rem; }
  .liste button[aria-pressed="true"]{ background: var(--plein); color: var(--sur-plein); }
  @media (max-width: 62rem){
    .annees{ grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .annees > :global(.bouton){ grid-column: 1 / -1; justify-self: start; }
    .annees .ligne{ display: none; }
    .annees > button{ padding: .7rem .8rem; }
  }
  @media (forced-colors: active){
    button{ border-color: ButtonBorder !important; }
    button[aria-pressed="true"]{ forced-color-adjust: none; background: Highlight !important; color: HighlightText !important; }
  }
</style>
