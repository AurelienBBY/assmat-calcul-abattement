<script lang="ts" generics="T extends string">
  import { tick } from "svelte";
  import { glisser } from "../affichage.ts";

  /** Boutons radio natifs : flèches du clavier et lecture à voix haute viennent du navigateur. */
  interface Props {
    legende: string;
    legendeVisible?: boolean;
    options: readonly { readonly valeur: T; readonly texte: string; readonly desactive?: boolean }[];
    valeur: T;
    onchange: (valeur: T) => void;
    desactive?: boolean;
  }
  let { legende, legendeVisible = false, options, valeur, onchange, desactive = false }: Props = $props();
  const id = $props.id();
  let groupe: HTMLElement | undefined = $state();
  const actif = (): HTMLElement | null => groupe?.querySelector<HTMLElement>("input:checked + span") ?? null;
  let place: HTMLElement | null = null;

  async function choisir(e: Event & { currentTarget: HTMLInputElement }, v: T): Promise<void> {
    onchange(v);
    await tick();
    // Le choix affiché reste celui de l'appelant, même s'il a refusé.
    const juste = groupe?.querySelector<HTMLInputElement>(`input[data-rang="${options.findIndex((o) => o.valeur === valeur)}"]`);
    if (juste && juste !== e.target) juste.checked = true;
  }
  $effect(() => {
    void valeur;
    const vers = actif();
    glisser(place, vers);
    place = vers;
  });
</script>

<fieldset disabled={desactive} bind:this={groupe}>
  <legend class={{ lecteur: !legendeVisible }}>{legende}</legend>
  <div class="choix">
    {#each options as o, k (o.valeur)}
      <label>
        <input type="radio" class="lecteur" name={id} value={o.valeur} data-rang={k} checked={o.valeur === valeur} disabled={o.desactive} onchange={(e) => choisir(e, o.valeur)} />
        <span>{o.texte}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset{ border: 0; margin: 0; padding: 0; min-width: 0; justify-self: start; }
  legend{ padding: 0 0 .35rem; font-weight: 700; }
  legend.lecteur{ padding: 0; }
  .choix{ display: inline-flex; flex-wrap: wrap; max-width: 100%; padding: .25rem; border-radius: 1.6rem; background: var(--surface-2); position: relative; isolation: isolate; }
  label{ position: relative; display: block; cursor: pointer; }
  label span{ position: relative; display: grid; place-content: center; min-height: var(--cible); padding: .2rem .95rem; border-radius: var(--r-rond); color: var(--doux); font-weight: 650; text-align: center; transition: background-color .18s, color .18s; }
  label:hover input:enabled:not(:checked) + span{ background: var(--survol); color: var(--encre); }
  input:checked + span{ background: var(--encre); color: var(--sur-encre); }
  input:disabled + span{ opacity: .45; cursor: not-allowed; }
  input:focus-visible + span{ outline: 3px solid var(--foyer); outline-offset: 2px; box-shadow: 0 0 0 2px var(--papier), 0 0 0 7px var(--papier); z-index: 1; }
  span::before{ content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: -1; }
  input:checked + span:global(.glisse){ background: transparent; transition: none; }
  span:global(.glisse)::before{ background: var(--encre); }
  @media (forced-colors: active){ input:checked + span{ forced-color-adjust: none; background: Highlight; color: HighlightText; } }
</style>
