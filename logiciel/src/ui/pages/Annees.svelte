<script lang="ts">
  /** Une année à la fois, en trois parties : ses mois, sa déclaration, ses justificatifs. */
  import { Segment, TitrePage, Transition } from "../composants/index.ts";
  import type { Etat, PartieAnnee } from "../etat.svelte.ts";
  import ChoixAnnee from "../annees/ChoixAnnee.svelte";
  import Declaration from "../annees/Declaration.svelte";
  import Justificatifs from "../annees/Justificatifs.svelte";
  import MoisDeLAnnee from "../annees/MoisDeLAnnee.svelte";
  import { anneeUtile, bilanDe, DOUZE } from "../annees/lecture.ts";

  const { etat }: { etat: Etat } = $props();
  // Fixée en arrivant : clôturer le dernier mois ou déclarer l'année ne doit pas en faire apparaître une autre.
  $effect.pre(() => { if (!etat.annees.annee) etat.annees = { ...etat.annees, annee: anneeUtile(etat) }; });
  const annee = $derived(etat.annees.annee || anneeUtile(etat)), partie = $derived(etat.annees.partie);
  const clotures = $derived(bilanDe(etat, annee, true).clotures);
  const PARTIES: readonly { valeur: PartieAnnee; texte: string }[] = [{ valeur: "mois", texte: "Mois" }, { valeur: "declaration", texte: "Déclaration" }, { valeur: "justificatifs", texte: "Justificatifs" }];
</script>

<TitrePage page="annees" titre="Années" clotures={DOUZE.map((n) => clotures.includes(n))} />
<div class="contenu">
  <ChoixAnnee {etat} {annee} onchoisir={(a) => { etat.annees = { annee: a, partie }; }} />
  <Segment legende={`Que voir en ${annee}`} options={PARTIES} valeur={partie} onchange={(p) => { etat.annees = { annee, partie: p }; }} />
  <Transition cle={`${annee}-${partie}`}>
    <div class="pile">
      {#key annee}
        {#if partie === "declaration"}<Declaration {etat} {annee} />
        {:else if partie === "justificatifs"}<Justificatifs {etat} {annee} />
        {:else}<MoisDeLAnnee {etat} {annee} />{/if}
      {/key}
    </div>
  </Transition>
</div>

<style>
  .pile { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-4); }
</style>
