<script lang="ts">
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  const { ouvert }: { ouvert: MoisOuvert } = $props();
</script>

<p>{ouvert.cle} : à construire (lot 4).</p>
