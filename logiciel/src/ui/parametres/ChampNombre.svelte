<script lang="ts">
  /** Nombre de jours, demi-journées comprises. Même comportement que ChampMontant : un texte incompris reste affiché. */
  import Champ from "../composants/Champ.svelte";
  import { creerSaisie } from "../composants/saisie.svelte.ts";
  import { ecrireNombre, lireNombre } from "./nombre.ts";
  const { etiquette, valeur, onchange, max }: { etiquette: string; valeur: number | null; onchange: (n: number | null) => void; max: number } = $props();
  const s = creerSaisie<number>(() => ({ valeur: () => valeur, lire: (t) => lireNombre(t, max), ecrire: ecrireNombre, onchange, onincompris: undefined }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });
</script>

<Champ {etiquette} erreur={s.signale ? `Nombre non compris. Exemple : 10. ${max} au plus.` : undefined} onretablir={s.signale ? () => { s.annuler(); entree?.focus(); } : undefined}>
  {#snippet children(lien)}
    <input {...lien} bind:this={entree} data-incompris={s.incompris || undefined} type="text" inputmode="decimal" autocomplete="off" class="nombre" value={s.texte}
      onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={(e) => s.clavier(e)} />
  {/snippet}
</Champ>

<style>
  input{ width: 100%; min-width: 0; min-height: var(--cible); padding: .45rem .75rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  input[aria-invalid]{ border: 2px solid var(--alerte); }
</style>
