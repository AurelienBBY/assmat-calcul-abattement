<script lang="ts">
  /**
   * Le vrai écran, avec l'exemple inventé. Un second `Etat`, sur un rangement en mémoire : il n'a aucun moyen d'atteindre les vraies données.
   * `inert` : à regarder seulement ; ni la souris, ni le clavier, ni un écran qui voudrait prendre le foyer n'y entrent.
   */
  import { untrack } from "svelte";
  import type { Capture, Module } from "../../modules/contrat.ts";
  import { stockageMemoire } from "../../stockage/memoire.ts";
  import { Etat } from "../etat.svelte.ts";
  import Accueil from "../pages/Accueil.svelte";
  import Annees from "../pages/Annees.svelte";
  import Saisie from "../pages/Saisie.svelte";
  import { dossierMontre } from "./demonstration.ts";
  const { m, ecran, jour }: { m: Module; ecran: Capture; jour: Date } = $props();
  const { exemple, pret } = untrack(() => {
    const vrai = new Etat(stockageMemoire(), () => jour), e = new Etat(stockageMemoire(dossierMontre(m.id, ecran.vue ?? "tableau", vrai.contexte.aujourdhui)), () => jour), etape = ecran.etape ?? "presences";
    return { exemple: e, pret: e.ouvrir().then(() => { e.aller(ecran.page); if (ecran.page === "saisie") e.versMois(e.saisie.annee, e.saisie.numero, etape); }) };
  });
</script>

<p>Voici le module en place, avec des prénoms et des montants inventés. C'est seulement à regarder : <b>vos données ne changent pas.</b></p>
{#await pret then}
  <div class="scene" inert data-page={ecran.page}>
    {#if ecran.page === "saisie"}<Saisie etat={exemple} />{:else if ecran.page === "annees"}<Annees etat={exemple} />{:else}<Accueil etat={exemple} />{/if}
  </div>
{/await}

<style>
  .scene{ min-width: 0; border: 1px solid var(--trait); border-radius: var(--r-moyen); background: var(--fond); color: var(--encre); overflow: hidden; }
  :global(dialog[open].large:has(> .corps > .scene)){ width: min(72rem, calc(100vw - 2rem)); }
</style>
