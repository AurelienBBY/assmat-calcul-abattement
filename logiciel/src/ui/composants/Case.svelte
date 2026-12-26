<script lang="ts">
  import { tick } from "svelte";
  let { texte, aide, cochee, onchange, desactive = false }: { texte: string; aide?: string | undefined; cochee: boolean; onchange: (cochee: boolean) => void; desactive?: boolean } = $props();
  const id = $props.id();
</script>

<div class={{ desactive }}>
  <label>
    <input type="checkbox" checked={cochee} disabled={desactive} aria-describedby={aide ? id : undefined}
      onchange={async (e) => { const el = e.currentTarget; onchange(el.checked); await tick(); el.checked = cochee; }} />
    <span>{texte}</span>
  </label>
  {#if aide}<p {id} class="petit doux">{aide}</p>{/if}
</div>

<style>
  label{ display: flex; align-items: center; gap: .65rem; min-height: var(--cible); cursor: pointer; }
  input{ flex: none; position: relative; width: 1.5rem; height: 1.5rem; margin: 0; appearance: none; border: 2px solid var(--trait-champ); border-radius: .4rem; background: var(--papier); cursor: inherit; }
  input:checked{ background: var(--encre); border-color: var(--encre); }
  input:checked::after{ content: ""; position: absolute; left: 50%; top: 44%; width: .4rem; height: .75rem; border: solid var(--sur-encre); border-width: 0 .17rem .17rem 0; transform: translate(-50%, -50%) rotate(45deg); }
  @media (forced-colors: active){ input{ appearance: auto; } input:checked::after{ content: none; } }
  p{ padding-left: 2.05rem; margin-top: -.3rem; }
  .desactive{ opacity: .55; }
  .desactive label{ cursor: not-allowed; }
</style>
