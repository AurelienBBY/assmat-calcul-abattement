<script lang="ts">
  import { Fenetre } from "../../composants/index.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
</script>

<Fenetre {ouverte} titre="À construire" {onfermer}><p>{ouvert.cle}</p></Fenetre>
