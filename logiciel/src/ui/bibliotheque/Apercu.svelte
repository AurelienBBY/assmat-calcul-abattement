<script lang="ts">
  /** « Ce que vous verrez » : change à chaque module activé ou désactivé. */
  import { Carte } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { rangDe, type Rang } from "./gestes.ts";
  const { etat }: { etat: Etat } = $props();
  const BASE: readonly { readonly rang: Rang; readonly nom: string; readonly base: readonly string[] }[] = [
    { rang: "saisie", nom: "Saisie", base: ["Tableau"] }, { rang: "bilan", nom: "Bilan du mois", base: ["Abattement"] },
    { rang: "parametres", nom: "Paramètres", base: [] }
  ];
  const rangs = $derived(BASE.map((r) => ({ ...r, plus: etat.modules.actifs.filter((m) => rangDe(m) === r.rang) })).filter((r) => r.base.length || r.plus.length));
</script>

<Carte>
  <div class="deux">
    <div class="texte"><h2>Ce que vous verrez</h2><p class="doux">La base reste simple. Chaque module activé ajoute sa partie. Un module désactivé disparaît, sans rien effacer.</p></div>
    <div class="mini ilot" aria-live="polite"><div class="int">
      {#each rangs as r (r.rang)}
        <div><b>{r.nom}</b><ul>{#each r.base as t (t)}<li class="base">{t}</li>{/each}{#each r.plus as m (m.id)}<li>{m.nom}</li>{/each}</ul></div>
      {/each}
    </div></div>
  </div>
</Carte>

<style>
  .deux{ display: grid; grid-template-columns: repeat(auto-fit, minmax(min(22rem, 100%), 1fr)); gap: 1.4rem; align-items: center; }
  .texte{ display: grid; gap: .5rem; }
  .mini{ padding: .7rem; border-radius: 1.05rem; background: #5aa9ff; font-size: var(--t-petit); }
  .int{ display: grid; gap: .7rem; padding: .8rem; border-radius: .7rem; background: var(--surface); }
  ul{ display: flex; flex-wrap: wrap; gap: .35rem; margin: .3rem 0 0; padding: 0; list-style: none; }
  li{ padding: .2rem .75rem; border-radius: var(--r-petit); background: #ffe9ab; font-weight: 600; animation: arrive .25s var(--courbe); }
  .base{ background: var(--encre); color: var(--sur-encre); }
  @keyframes arrive{ from{ opacity: 0; transform: scale(.8); } }
  @media (forced-colors: active){ li{ border: 1px solid; } }
</style>
