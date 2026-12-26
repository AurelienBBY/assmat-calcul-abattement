<script lang="ts" module>
  import type { Snippet } from "svelte";
  /** Ce que les trois champs ont en commun. */
  export interface ProprietesChamp {
    etiquette: string;
    /** L'étiquette reste lue à voix haute, mais n'est pas affichée. */
    etiquetteCachee?: boolean;
    aide?: string | undefined;
    erreur?: string | undefined;
    desactive?: boolean;
  }
</script>

<script lang="ts">
  /** Étiquette, aide et erreur autour d'un champ. Usage interne : ChampTexte, ChampMontant, ChampHeure. */
  interface Props extends ProprietesChamp {
    centre?: boolean;
    /** Texte incompris : propose de revenir à la valeur enregistrée. */
    onretablir?: (() => void) | undefined;
    children: Snippet<[{ id: string; "aria-describedby": string | undefined; "aria-invalid": "true" | undefined }]>;
  }
  let { etiquette, etiquetteCachee = false, aide, erreur, centre = false, onretablir, children }: Props = $props();
  const id = $props.id();
  const decrit = $derived([erreur ? `${id}-e` : "", aide ? `${id}-a` : ""].filter(Boolean).join(" ") || undefined);
</script>

<div class={["champ", { centre }]}>
  <label for={id} class={{ lecteur: etiquetteCachee }}>{etiquette}</label>
  {@render children({ id, "aria-describedby": decrit, "aria-invalid": erreur ? "true" : undefined })}
  <p class="erreur" id={`${id}-e`} aria-live="assertive">{erreur ?? ""}</p>
  {#if onretablir}<button type="button" aria-label={`Annuler la frappe : ${etiquette}`} onclick={onretablir}>Annuler la frappe</button>{/if}
  {#if aide}<p class="aide" id={`${id}-a`}>{aide}</p>{/if}
</div>

<style>
  .champ{ display: block; min-width: 0; }
  label:not(.lecteur){ display: block; margin-bottom: .3rem; font-weight: 650; font-size: var(--t-petit); }
  .centre label{ text-align: center; }
  .erreur, .aide{ font-size: var(--t-petit); }
  .erreur{ color: var(--alerte); font-weight: 700; }
  .erreur:not(:empty), .aide{ margin-top: .3rem; }
  .aide{ color: var(--doux); }
  button{ min-height: 44px; padding: 0 .6rem; margin-left: -.6rem; border: 0; border-radius: var(--r-petit); background: transparent; font-size: var(--t-petit); font-weight: 700; text-decoration: underline; text-underline-offset: .2em; }
  button:hover{ background: var(--survol); }
</style>
