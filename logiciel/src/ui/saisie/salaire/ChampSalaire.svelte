<script lang="ts">
  /**
   * Comme ChampMontant (en grand), avec un plafond : un montant que le stockage refuserait est retenu comme un texte incompris,
   * au lieu d'être perdu en changeant d'écran.
   */
  import type { Centimes } from "../../../core/types.ts";
  import { BORNES } from "../../../stockage/contrat.ts";
  import Champ from "../../composants/Champ.svelte";
  import { creerSaisie } from "../../composants/saisie.svelte.ts";
  import { lireMontant, montantNu, type Lecture } from "../../formats.ts";

  interface Props { etiquette: string; aide: string; valeur: Centimes | null; onchange: (valeur: Centimes | null) => void }
  const { etiquette, aide, valeur, onchange }: Props = $props();
  const tropGrand = (l: Lecture<Centimes>): boolean => l.etat === "ok" && l.valeur > BORNES.montant[1];
  const lire = (t: string): Lecture<Centimes> => { const l = lireMontant(t); return tropGrand(l) ? { etat: "incompris" } : l; };
  const s = creerSaisie<Centimes>(() => ({ valeur: () => valeur, lire, ecrire: montantNu, onchange, onincompris: undefined }));
  let entree: HTMLInputElement | undefined = $state();
  $effect(() => { void valeur; s.suivre(document.activeElement === entree && s.enCours); });
  const erreur = $derived(!s.signale ? undefined : tropGrand(lireMontant(s.texte)) ? "Montant trop élevé, non enregistré. La virgule est-elle bien placée ?" : "Montant non compris. Exemple : 1 850,40.");
</script>

<Champ {etiquette} {aide} {erreur} onretablir={s.signale ? () => { s.annuler(); entree?.focus(); } : undefined}>
  {#snippet children(lien)}
    <div class={["cadre", { faux: lien["aria-invalid"] }]}>
      <input {...lien} data-incompris={s.incompris || undefined} bind:this={entree} type="text" inputmode="decimal" autocomplete="off" class="nombre" value={s.texte}
        onfocus={(e) => e.currentTarget.select()} oninput={(e) => s.frapper(e.currentTarget.value)} onblur={() => s.valider()} onkeydown={(e) => s.clavier(e)} />
      <span aria-hidden="true">€</span>
    </div>
  {/snippet}
</Champ>

<style>
  .cadre { display: flex; align-items: center; min-height: var(--cible); padding-right: .8rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  .cadre:focus-within { outline: 3px solid var(--foyer); outline-offset: 2px; }
  .faux { border: 2px solid var(--alerte); }
  input { flex: 1; width: 100%; min-width: 0; min-height: 3.4rem; padding: .45rem .75rem; border: 0; border-radius: inherit; background: transparent; font-size: 1.4rem; font-weight: 800; }
  input:focus-visible { outline: none; box-shadow: none; }
  span { color: var(--doux); font-weight: 650; }
</style>
