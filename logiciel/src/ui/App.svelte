<script lang="ts">
  import { onMount } from "svelte";
  import type { Reglages } from "../core/modele.ts";
  import { appliquerAffichage, appliquerPage } from "./affichage.ts";
  import { Bouton, Carte, EnTete, Fenetre, Message, Segment, Transition, peutQuitter } from "./composants/index.ts";
  import type { Etat } from "./etat.svelte.ts";
  import Accueil from "./pages/Accueil.svelte";
  import Parametres from "./pages/Parametres.svelte";
  import Saisie from "./pages/Saisie.svelte";
  import EnConstruction from "./pages/EnConstruction.svelte";

  const { etat }: { etat: Etat } = $props();
  let affichage = $state(false), sauvegarde = $state(false), aide = $state(false), zero = $state(false);
  const reglages = $derived(etat.dossier.reglages);

  $effect.pre(() => { appliquerPage(etat.page); });
  $effect.pre(() => { appliquerAffichage(reglages); });
  onMount(() => {
    void etat.ouvrir();
    const minute = setInterval(() => { etat.relireHeure(); }, 60_000);
    return () => clearInterval(minute);
  });

  // Écran d'arrêt, puis retour : le bouton pressé a disparu, le clavier et la lecture repartent du titre.
  let arretee = false;
  $effect(() => {
    if (etat.phase === "ouverture" || (etat.phase === "pret" && !arretee)) return;
    arretee = etat.phase === "bloque";
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  });

  function regler(r: Partial<Reglages>): void {
    const n = { ...etat.dossier.reglages, ...r };
    void etat.enregistrer({ ...etat.dossier, reglages: n }, (s) => s.ecrireReglages(n));
  }
</script>

{#if etat.phase === "pret"}
  <EnTete page={etat.page} onaller={(p) => { if (peutQuitter()) etat.aller(p); }} onsauvegarde={() => { sauvegarde = true; }} onaffichage={() => { affichage = true; }} onaide={() => { aide = true; }} />
  <Transition cle={etat.page} page={etat.page}>
    {#if etat.page === "accueil"}<Accueil {etat} />
    {:else if etat.page === "saisie"}<Saisie {etat} />
    {:else if etat.page === "parametres"}<Parametres {etat} />
    {:else}<EnConstruction page={etat.page} />{/if}
  </Transition>
{:else if etat.phase === "bloque" && etat.blocage}
  <main class="arret">
    <Carte niveau={1} titre="Les données n'ont pas pu être ouvertes">
      <p role="alert">{etat.blocage.message}</p>
      <div class="choix">
        <Bouton genre="principal" onclick={() => { void etat.ouvrir(); }}>Réessayer</Bouton>
        {#if etat.blocage.code === "donnees-disparues"}<Bouton onclick={() => { zero = true; }}>Repartir de zéro</Bouton>{/if}
      </div>
    </Carte>
  </main>
{:else}
  <main class="arret" aria-busy="true"><h1 class="lecteur">AB’assmat</h1><p>Ouverture…</p></main>
{/if}

<Fenetre ouverte={affichage} titre="Affichage" onfermer={() => { affichage = false; }}>
  <Segment legende="Taille du texte" legendeVisible valeur={reglages.tailleTexte} onchange={(v) => regler({ tailleTexte: v })}
    options={[{ valeur: "normale", texte: "Normale" }, { valeur: "grande", texte: "Grande" }, { valeur: "tres-grande", texte: "Très grande" }]} />
  <Segment legende="Animations" legendeVisible valeur={reglages.animations ? "oui" : "non"} onchange={(v) => regler({ animations: v === "oui" })}
    options={[{ valeur: "oui", texte: "Oui" }, { valeur: "non", texte: "Non" }]} />
</Fenetre>
<Fenetre ouverte={sauvegarde} titre="Sauvegarde" onfermer={() => { sauvegarde = false; }}>
  <p>Tout est enregistré sur cet ordinateur.</p>
  <p>Les copies ne sont pas encore disponibles dans cette version.</p>
</Fenetre>
<Fenetre ouverte={aide} titre="Aide" onfermer={() => { aide = false; }}>
  <p>L'aide n'est pas encore disponible dans cette version.</p>
</Fenetre>
<Fenetre ouverte={zero} titre="Repartir de zéro ?" onfermer={() => { zero = false; }}>
  <p>Le logiciel s'ouvrira sans aucune saisie. Si les anciennes données sont retrouvées plus tard, elles ne seront pas ajoutées toutes seules.</p>
  {#snippet pied()}
    <Bouton onclick={() => { zero = false; }}>Annuler</Bouton>
    <Bouton genre="principal" onclick={() => { zero = false; void etat.repartirDeZero(); }}>Repartir de zéro</Bouton>
  {/snippet}
</Fenetre>
<Message message={etat.message} onfini={() => { etat.message = null; }} />

<style>
  .arret { min-height: 100vh; display: grid; place-content: center; padding: 1.5rem; }
  .choix { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1rem; }
</style>
