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
  input{ flex: none; width: 1.4rem; height: 1.4rem; accent-color: var(--encre); }
  p{ padding-left: 2.05rem; margin-top: -.3rem; }
  .desactive{ opacity: .55; }
  .desactive label{ cursor: not-allowed; }
</style>
