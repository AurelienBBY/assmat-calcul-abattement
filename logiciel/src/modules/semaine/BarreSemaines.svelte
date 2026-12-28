<script lang="ts">
  /** Les semaines du mois : une pastille par jour, l'état écrit dans le nom lu à voix haute. */
  import type { SemaineAffichee } from "../../ui/saisie/jour/semaines.ts";
  import { nombreDeJours } from "../../core/mois.ts";
  import type { DateIso } from "../../core/types.ts";
  import { Icone } from "../../ui/composants/index.ts";
  import { pluriel } from "../../ui/formats.ts";
  import type { Genre } from "../../ui/saisie/jour/outils.ts";
  import { enCours, periode } from "./textes.ts";

  interface Props { semaines: readonly SemaineAffichee[]; courante: DateIso; aujourdhui: DateIso; genre: (d: DateIso) => Genre; onchoisir: (s: SemaineAffichee) => void }
  const { semaines, courante, aujourdhui, genre, onchoisir }: Props = $props();
  const jour = (d: DateIso | undefined): number => Number(d?.slice(8));
  const court = (s: SemaineAffichee): string => (s.dates.length > 1 ? `${jour(s.dates[0])}–${jour(s.dates.at(-1))}` : String(jour(s.dates[0])));
</script>

<ol aria-label="Semaines du mois">
  {#each semaines as s (s.lundi)}
    {const n = $derived(nombreDeJours(s.points))}
    <li>
      <button type="button" aria-current={s.lundi === courante ? "true" : undefined} aria-label={`${court(s)} : semaine ${periode(s.dates)}, ${s.sansRelecture ? "sans accueil" : s.relue ? "relue" : n ? `${pluriel(n, "jour")} à compléter` : enCours(s, aujourdhui) ? "en cours" : s.aVenir ? "à venir" : "à relire"}`} onclick={() => onchoisir(s)}>
        <span class="nombre">{court(s)}</span>
        <span class="points">{#each s.dates as d (d)}<i class={genre(d)}></i>{/each}</span>
        {#if s.relue && !s.sansRelecture}<span class="relue"><Icone nom="valide" /></span>{:else if n}<span class="manque">?</span>{/if}
      </button>
    </li>
  {/each}
</ol>

<style>
  ol{ list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: .5rem; }
  button{ width: 100%; height: 100%; min-height: 2.75rem; padding: .4rem .5rem; border: 0; border-radius: .75rem; background: var(--surface-2); font-weight: 700; display: flex; flex-wrap: wrap; gap: .3rem .5rem; align-items: center; justify-content: center; }
  button:hover{ background: var(--survol); }
  [aria-current]{ background: var(--encre); color: var(--sur-encre); }
  [aria-current]:hover{ background: var(--encre); }
  .points{ display: inline-flex; gap: 3px; }
  i{ width: .6rem; height: .85rem; border-radius: 3px; background: color-mix(in oklab, currentColor 38%, transparent); }
  .modifie{ background: currentColor; }
  .ferme, .a-venir{ background: transparent; box-shadow: inset 0 0 0 1.5px color-mix(in oklab, currentColor 62%, transparent); }
  .a-completer{ background: var(--papier); box-shadow: inset 0 0 0 3px var(--alerte); }
  .relue{ color: var(--ok); }
  [aria-current] .relue{ color: inherit; }
  .manque{ width: 1.45rem; height: 1.45rem; border-radius: 50%; display: grid; place-content: center; background: var(--alerte); color: var(--papier); font-weight: 800; }
  @container semaine (max-width: 47rem){ ol{ grid-auto-flow: row; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); } }
  @media (forced-colors: active){
    button{ border: 1px solid; } i{ border: 1px solid; forced-color-adjust: none; border-color: currentColor; } .manque{ border: 1px solid; background: Canvas; color: CanvasText; }
    [aria-current]{ forced-color-adjust: none; background: Highlight; color: HighlightText; }
  }
</style>
