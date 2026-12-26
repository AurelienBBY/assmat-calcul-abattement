<script lang="ts">
  import type { DateIso } from "../../../core/types.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  /** `large` : plein écran (vue jour par jour), avec la frise horizontale. Sinon colonne de droite de la semaine. */
  const { ouvert, date, large = false }: { ouvert: MoisOuvert; date: DateIso; large?: boolean } = $props();
</script>

<p>{ouvert.cle} {date} {large} : à construire (lot 4).</p>
