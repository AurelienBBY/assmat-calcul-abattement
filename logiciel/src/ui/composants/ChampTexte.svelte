<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import Champ, { type ProprietesChamp } from "./Champ.svelte";

  interface Props extends ProprietesChamp {
    valeur: string;
    /** En quittant le champ ou avec Entrée. */
    onchange: (valeur: string) => void;
    /** À chaque touche, si besoin. */
    onfrappe?: ((valeur: string) => void) | undefined;
    exemple?: string | undefined;
    longueurMax?: number | undefined;
    autocomplete?: HTMLInputAttributes["autocomplete"];
  }
  let { valeur, onchange, onfrappe, exemple, longueurMax, autocomplete = "off", desactive = false, ...champ }: Props = $props();
</script>

<Champ {...champ}>
  {#snippet children(lien)}
    <input {...lien} type="text" {autocomplete} placeholder={exemple} maxlength={longueurMax} disabled={desactive} value={valeur}
      oninput={(e) => onfrappe?.(e.currentTarget.value)} onchange={(e) => onchange(e.currentTarget.value)} />
  {/snippet}
</Champ>

<style>
  input{ width: 100%; min-width: 0; min-height: var(--cible); padding: .45rem .75rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  input[aria-invalid]{ border: 2px solid var(--alerte); }
  input:disabled{ opacity: .55; }
  input::placeholder{ color: var(--doux); opacity: 1; }
</style>
