<script lang="ts">
  /** Photos de la fiche de présence papier, recto et verso. Toujours facultatives. */
  import type { Face } from "../../stockage/contrat.ts";
  import { Fenetre } from "../../ui/composants/index.ts";
  import { majuscule, moisAnnee } from "../../ui/formats.ts";
  import type { MoisOuvert } from "../../ui/saisie/ouvert.svelte.ts";
  import Faces from "./Faces.svelte";

  const { ouvert, ouverte, onfermer }: { ouvert: MoisOuvert; ouverte: boolean; onfermer: () => void } = $props();
  let agrandie = $state<Face | null>(null);
  const nom = $derived(moisAnnee(ouvert.annee, ouvert.numero));
  const fermer = (): void => { agrandie = null; onfermer(); };
</script>

<Fenetre {ouverte} large titre={agrandie ? `${majuscule(agrandie)}, ${nom}` : `Fiche de présence, ${nom}`} onfermer={fermer} onretour={agrandie ? () => { agrandie = null; } : undefined}>
  <Faces {ouvert} bind:agrandie />
</Fenetre>
