<script lang="ts">
  import { Segment } from "../../ui/composants/index.ts";
  import type { Etat } from "../../ui/etat.svelte.ts";
  import { lireReglages } from "./calcul.ts";
  const { etat }: { etat: Etat } = $props();
  const r = $derived(lireReglages(etat.modules.reglages("IDENTIFIANT")));
</script>

<div data-module="IDENTIFIANT">
  <Segment legende="Longue journée à partir de" legendeVisible valeur={String(r.heures)} onchange={(v) => { void etat.modules.regler("IDENTIFIANT", { heures: Number(v) }); }}
    options={["8", "9", "10"].map((h) => ({ valeur: h, texte: `${h} heures` }))} />
</div>
