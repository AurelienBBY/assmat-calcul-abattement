<script lang="ts">
  /** Grande case à choisir, avec une image si besoin. Un vrai bouton radio ou une vraie case : clavier et lecture à voix haute viennent du navigateur. */
  import { tick } from "svelte";
  interface Props { titre: string; detail: string; choisi: boolean; onchange: (choisi: boolean) => void; /** Nom du groupe : un seul choix. Absent : case à cocher. */ groupe?: string | undefined; image?: string | null | undefined; toujours?: boolean }
  const { titre, detail, choisi, onchange, groupe, image, toujours = false }: Props = $props();
</script>

<label class={{ toujours }}>
  {#if image}<img src={image} alt="" />{/if}
  <span class="ligne">
    <input type={groupe ? "radio" : "checkbox"} name={groupe} checked={choisi} disabled={toujours} onchange={async (e) => { const el = e.currentTarget; onchange(el.checked); await tick(); el.checked = choisi; }} />
    <span class="textes"><b>{titre}</b><span class="petit doux">{detail}</span></span>
  </span>
</label>

<style>
  label{ display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: .6rem; min-width: 0; padding: .85rem 1rem; border: 2px solid var(--trait-champ); border-radius: 1.05rem; background: var(--surface); cursor: pointer; }
  label:hover{ background: var(--survol); }
  label:has(input:checked){ border-color: var(--encre); background: var(--surface-2); }
  label:has(input:focus-visible){ outline: 3px solid var(--foyer); outline-offset: 3px; }
  .toujours{ cursor: default; }
  .toujours:hover{ background: var(--surface-2); }
  .ligne{ display: flex; align-items: flex-start; gap: .75rem; }
  .textes{ display: grid; grid-template-columns: minmax(0, 1fr); gap: .15rem; min-width: 0; }
  b{ font-family: var(--police-titre); font-size: 1.06rem; line-height: 1.25; }
  input{ flex: none; width: 1.35rem; height: 1.35rem; margin: 0; accent-color: var(--encre); }
  input:focus-visible{ outline: none; box-shadow: none; }
  img{ display: block; width: 100%; aspect-ratio: 1.6; object-fit: cover; object-position: top left; border: 1px solid var(--trait); border-radius: .6rem; background: #fff; }
</style>
