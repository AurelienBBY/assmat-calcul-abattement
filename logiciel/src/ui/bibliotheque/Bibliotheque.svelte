<script lang="ts">
  /** Tous les modules livrés avec le logiciel, rangés par famille. */
  import { FAMILLES, type Famille } from "../../modules/contrat.ts";
  import { Icone, TitrePage, peutQuitter } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import Apercu from "./Apercu.svelte";
  import CarteModule from "./CarteModule.svelte";
  const { etat, onretour }: { etat: Etat; onretour: () => void } = $props();
  const familles = $derived((Object.keys(FAMILLES) as Famille[]).map((f) => ({ f, ...FAMILLES[f], l: etat.modules.liste.filter((m) => m.famille === f) })).filter((x) => x.l.length));
</script>

<TitrePage page="parametres" titre="Bibliothèque">
  <p class="phrase">Le logiciel fait l'essentiel dès le départ. Ajoutez ici ce qui vous est utile.</p>
  <button type="button" class="retour" onclick={() => { if (peutQuitter()) onretour(); }}><Icone nom="precedent" taille="1rem" /> Paramètres</button>
</TitrePage>
<div class="contenu" data-partie="modules">
  <Apercu {etat} />
  <div class="familles">
    {#each familles as { f, nom, resume, l } (f)}
      <section aria-labelledby={`famille-${f}`} style:--n={Math.min(l.length, 4)}>
        <div class="tete"><h2 id={`famille-${f}`}>{nom}</h2><p class="doux">{resume}</p></div>
        <div class="cartes">{#each l as m (m.id)}<CarteModule {etat} {m} />{/each}</div>
      </section>
    {/each}
  </div>
</div>

<style>
  .phrase{ max-width: 34rem; font-size: var(--t-moyen); }
  .retour{ display: inline-flex; align-items: center; gap: .3rem; min-height: var(--cible); padding: 0 .5rem; border: 0; background: none; font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  .familles{ display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .8rem 1rem; padding-top: 1rem; }
  section{ grid-column: span var(--n); grid-row: span 2; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: subgrid; }
  .cartes{ margin-bottom: 1.4rem; }
  .tete{ display: grid; gap: .3rem; align-content: start; }
  .cartes{ display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 1rem; }
  /* Selon la largeur et la taille du texte : deux colonnes, puis une. */
  @media (max-width: 62rem){ .familles{ grid-template-columns: minmax(0, 1fr); } section{ grid-column: auto; } .cartes{ grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr)); } }
</style>
