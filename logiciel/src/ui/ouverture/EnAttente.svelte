<script lang="ts">
  /** Première ouverture commencée, puis des données saisies ailleurs : ce qui avait été tapé est proposé, jamais effacé sans le dire. */
  import { tick } from "svelte";
  import type { Dossier } from "../../core/modele.ts";
  import { cleMois } from "../../core/modele.ts";
  import type { Id } from "../../core/types.ts";
  import { Bouton, Carte } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { texteSemaine } from "../parametres/enfant.ts";
  import { lireBrouillon, oublierBrouillon } from "./brouillon.ts";
  import { aReprendre } from "./terminer.ts";
  const { etat }: { etat: Etat } = $props();
  let oublie = $state(false);
  const x = $derived.by(() => { const b = (etat.vide && !etat.ouverturePassee) || oublie ? null : lireBrouillon(); return b && aReprendre(b, etat.dossier, etat.contexte, () => crypto.randomUUID() as Id); }), d = $derived(etat.dossier);
  const identite = $derived(x ? ([["Prénom", "prenom"], ["Nom", "nom"], ["Employeur", "employeur"]] as const).filter(([, k]) => x.identite[k] !== d[k]).map(([t, k]) => `${t} : ${x.identite[k]}`) : []);

  async function reprendre(): Promise<void> {
    if (!x) return;
    const { identite: i, enfants, mois, inacheve } = x, neufs = new Map(mois.map((m) => [cleMois(m.annee, m.mois), m]));
    const apres: Dossier = { ...d, ...i, enfants: [...d.enfants, ...enfants], mois: [...d.mois.filter((m) => !neufs.has(cleMois(m.annee, m.mois))), ...mois].sort((a, b) => a.annee - b.annee || a.mois - b.mois) };
    oublie = true;
    // Les enfants d'abord : si la suite échoue, une nouvelle demande ne les ajoute pas deux fois.
    if (await etat.enregistrer(apres, async (s) => { await s.ecrireEnsemble({ enfants, mois }); await s.ecrireIdentite(i); })) { oublierBrouillon(); etat.message = { texte: inacheve ? `Informations reprises. ${inacheve} reste à ajouter.` : "Informations reprises." }; }
    oublie = false; await garderFoyer();
  }
  function refuser(): void { oublierBrouillon(); oublie = true; etat.message = { texte: "Première ouverture abandonnée." }; void garderFoyer(); }
  /** La carte a disparu avec le bouton pressé : le clavier repart du titre. */
  async function garderFoyer(): Promise<void> { await tick(); if (document.activeElement === document.body) document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }); }
</script>

{#if x}
  <Carte titre="La première ouverture n'a pas été terminée">
    <p>Ces informations ont été tapées, mais ne sont pas enregistrées :</p>
    <ul>{#each identite as t (t)}<li>{t}</li>{/each}{#each x.enfants as e (e.id)}<li>{e.prenom}, {texteSemaine(e.horaires[0]?.semaine ?? [null, null, null, null, null])}</li>{/each}</ul>
    {#if x.inacheve && !etat.vide}<p>{x.inacheve} n'était pas terminé : à ajouter ensuite avec « Ajouter un enfant ».</p>{/if}
    <div class="rangee">
      {#if etat.vide}<Bouton genre="principal" onclick={() => { etat.ouverturePassee = false; etat.aller("accueil"); }}>Continuer la première ouverture</Bouton>
      {:else if x.enfants.length || identite.length}<Bouton genre="principal" onclick={() => { void reprendre(); }}>Reprendre ces informations</Bouton>{/if}
      <Bouton onclick={refuser}>Ne pas les garder</Bouton>
    </div>
  </Carte>
{/if}

<style>
  ul{ margin: 0; padding-left: 1.2rem; }
</style>
