<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import Champ, { type ProprietesChamp } from "./Champ.svelte";
  import { creerSaisie } from "./saisie.svelte.ts";

  interface Props extends ProprietesChamp {
    valeur: string;
    /** En quittant le champ ou avec Entrée, sans les espaces du début et de la fin. */
    onchange: (valeur: string) => void;
    /** À chaque touche, si besoin. */
    onfrappe?: ((valeur: string) => void) | undefined;
    exemple?: string | undefined;
    longueurMax?: number | undefined;
    autocomplete?: HTMLInputAttributes["autocomplete"];
  }
  let { valeur, onchange, onfrappe, exemple, longueurMax, autocomplete = "off", desactive = false, ...champ }: Props = $props();
  const s = creerSaisie<string>(() => ({ valeur: () => valeur || null, lire: (t) => (t.trim() ? { etat: "ok", valeur: t.trim() } : { etat: "vide" }), ecrire: (t) => t, onchange: (v) => onchange(v ?? ""), onincompris: undefined }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });
</script>

<Champ {...champ}>
  {#snippet children(lien)}
    <input {...lien} bind:this={entree} type="text" {autocomplete} placeholder={exemple} maxlength={longueurMax} disabled={desactive} value={s.texte}
      oninput={(e) => { s.frapper(e.currentTarget.value); onfrappe?.(e.currentTarget.value); }} onblur={() => s.valider()} onkeydown={(e) => s.clavier(e)} />
  {/snippet}
</Champ>

<style>
  input{ width: 100%; min-width: 0; min-height: var(--cible); padding: .45rem .75rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  input[aria-invalid]{ border: 2px solid var(--alerte); }
  input:disabled{ opacity: .55; }
  input::placeholder{ color: var(--doux); opacity: 1; }
</style>
