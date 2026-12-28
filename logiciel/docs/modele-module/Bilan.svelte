<script lang="ts">
  import { Carte } from "../../ui/composants/index.ts";
  import { pluriel } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import { lireReglages, longuesJournees } from "./calcul.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
  const r = $derived(lireReglages(ouvert.etat.modules.reglages("IDENTIFIANT")));
  const c = $derived(longuesJournees(ouvert.mois, r, ouvert.ctx.aujourdhui));
</script>

<Carte titre="NOM">
  <div data-module="IDENTIFIANT">
    <p><b class="nombre">{pluriel(c.longues.length, "jour")}</b> à partir de {r.heures} heures.</p>
    {#if c.incomplets.length}<p>{pluriel(c.incomplets.length, "jour")} à compléter, pas encore {c.incomplets.length > 1 ? "comptés" : "compté"}.</p>{/if}
  </div>
</Carte>
