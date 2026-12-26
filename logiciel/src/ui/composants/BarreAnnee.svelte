<script lang="ts" module>
  export interface MoisBarre { readonly etat: "cloture" | "a-completer" | "en-cours" | "a-venir" | "vide" }
</script>

<script lang="ts">
  import { majuscule, nomMois, nomMoisCourt } from "../formats.ts";
  /** Sans `onchoisir`, une image des douze mois. Avec, douze boutons. */
  interface Props {
    annee: number;
    mois: readonly MoisBarre[];
    /** Mois affiché, de 1 à 12. */
    ici?: number | undefined;
    onchoisir?: ((mois: number) => void) | undefined;
  }
  let { annee, mois, ici, onchoisir }: Props = $props();
  const TEXTES = { cloture: "clôturé", "a-completer": "à compléter", "en-cours": "en cours", "a-venir": "à venir", vide: "vide" } as const;
  const faits = $derived(mois.filter((m) => m.etat === "cloture").length);
</script>

{#if onchoisir}
  <nav aria-label={`Mois de ${annee}`} class="barre choix">
    {#each mois as m, k (k)}
      <button type="button" class={m.etat} aria-current={k + 1 === ici ? "page" : undefined} aria-label={`${majuscule(nomMois(k + 1))} ${annee}, ${TEXTES[m.etat]}`} disabled={m.etat === "vide"} onclick={() => onchoisir(k + 1)}>{majuscule(nomMoisCourt(k + 1))}</button>
    {/each}
  </nav>
{:else}
  <div class="barre" role="img" aria-label={`Année ${annee} : ${faits} mois ${faits > 1 ? "clôturés" : "clôturé"} sur 12`}>
    {#each mois as m, k (k)}<span class={[m.etat, { ici: k + 1 === ici }]}>{nomMois(k + 1).charAt(0).toUpperCase()}</span>{/each}
  </div>
{/if}

<style>
  .barre{ display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: .45rem; }
  .barre span{ height: 1.8rem; display: grid; place-items: center; border-radius: .35rem; background: var(--surface-2); color: var(--doux); font-size: .8rem; font-weight: 700; transition: background-color .4s; }
  .barre span.cloture{ background: var(--encre); color: var(--sur-encre); }
  .barre span.a-completer{ background: var(--papier); color: var(--alerte); box-shadow: inset 0 0 0 2px var(--alerte); }
  .barre span.ici{ outline: 3px solid var(--encre); outline-offset: 2px; }
  .choix{ grid-template-columns: repeat(auto-fit, minmax(4.4rem, 1fr)); }
  button{ min-height: var(--cible); min-width: 44px; padding: .2rem; border: 1px solid var(--trait-champ); border-radius: .6rem; background: var(--surface); color: var(--encre); font-weight: 700; font-size: var(--t-petit); }
  button:hover:enabled:not([aria-current]){ background: var(--survol); }
  button.cloture{ background: var(--ok-fond); color: var(--ok); border-color: currentColor; }
  button.a-completer{ color: var(--alerte); border: 2px solid var(--alerte); }
  button[aria-current]{ background: var(--encre); color: var(--sur-encre); border-color: transparent; }
  button:disabled{ opacity: .45; cursor: default; }
  @media (forced-colors: active){ span.cloture, [aria-current]{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
