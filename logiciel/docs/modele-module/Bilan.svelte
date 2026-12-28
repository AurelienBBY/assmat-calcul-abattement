<script lang="ts">
  import { Carte } from "../../ui/composants/index.ts";
  import { pluriel } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { lireReglages, longuesJournees } from "./calcul.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const r = $derived(lireReglages(ouvert.etat.modules.reglages("IDENTIFIANT")));
  const jours = $derived(longuesJournees(ouvert.mois, r));
</script>

<Carte titre="NOM">
  <p data-module="IDENTIFIANT"><b class="nombre">{pluriel(jours.length, "jour")}</b> à partir de {r.heures} heures.</p>
</Carte>
