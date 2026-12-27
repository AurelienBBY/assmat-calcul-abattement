<script lang="ts">
  import { onMount } from "svelte";
  import type { Reglages } from "../core/modele.ts";
  import { appliquerAffichage, appliquerPage } from "./affichage.ts";
  import { Bouton, Carte, EnTete, Fenetre, Message, Segment, Transition, peutQuitter } from "./composants/index.ts";
  import type { Etat } from "./etat.svelte.ts";
  import BarreFenetre from "./composants/BarreFenetre.svelte";
  import Accueil from "./pages/Accueil.svelte";
  import Parametres from "./pages/Parametres.svelte";
  import Saisie from "./pages/Saisie.svelte";
  import Annees from "./pages/Annees.svelte";
  import OuvrirCopie from "./copies/OuvrirCopie.svelte";
  import FenetreReprise from "./copies/FenetreReprise.svelte";
  import FenetreSauvegarde from "./copies/FenetreSauvegarde.svelte";
  import BandeauExemple from "./ouverture/BandeauExemple.svelte";
  import PremiereOuverture from "./ouverture/PremiereOuverture.svelte";

  const { etat }: { etat: Etat } = $props();
  let zero = $state(false);
  const fermer = (): void => { etat.fenetre = null; };
  /** Rien n'est saisi : seule la première ouverture s'affiche, sans menu. */
  const ouverture = $derived(etat.vide), page = $derived(ouverture ? "accueil" : etat.page);
  const reglages = $derived(etat.dossier.reglages);

  $effect.pre(() => { appliquerPage(page); });
  $effect.pre(() => { appliquerAffichage(reglages); });
  onMount(() => {
    void etat.ouvrir();
    const minute = setInterval(() => { etat.relireHeure(); }, 60_000);
    // Un fichier lâché à côté d'une zone prévue remplacerait la page.
    const bloquer = (e: DragEvent): void => { if (!e.defaultPrevented) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "none"; } };
    window.addEventListener("dragover", bloquer); window.addEventListener("drop", bloquer);
    return () => { clearInterval(minute); window.removeEventListener("dragover", bloquer); window.removeEventListener("drop", bloquer); };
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

<BarreFenetre sur={etat.phase === "pret" ? "en-tete" : "page"} />
{#if etat.phase === "pret"}
  <EnTete {page} menu={!ouverture} onaller={(p) => { if (peutQuitter()) etat.aller(p); }} onsauvegarde={() => { etat.fenetre = "sauvegarde"; }} onaffichage={() => { etat.fenetre = "affichage"; }} onaide={() => { etat.fenetre = "aide"; }} />
  {#if etat.exemple}<BandeauExemple {etat} />{/if}
  <Transition cle={ouverture ? "ouverture" : page} {page}>
    {#if ouverture}<PremiereOuverture {etat} />
    {:else if etat.page === "accueil"}<Accueil {etat} />
    {:else if etat.page === "saisie"}<Saisie {etat} />
    {:else if etat.page === "parametres"}<Parametres {etat} />
    {:else}<Annees {etat} />{/if}
  </Transition>
{:else if etat.phase === "bloque" && etat.blocage}
  <main class="arret">
    <Carte niveau={1} titre="Les données n'ont pas pu être ouvertes">
      <p role="alert">{etat.blocage.message}</p>
      <div class="choix">
        <Bouton genre="principal" onclick={() => { void etat.ouvrir(); }}>Réessayer</Bouton>
        {#if etat.blocage.code === "donnees-disparues"}<Bouton onclick={() => { zero = true; }}>Repartir de zéro</Bouton>{/if}
        <OuvrirCopie {etat} />
      </div>
    </Carte>
  </main>
{:else}
  <main class="arret" aria-busy="true"><h1 class="lecteur">AB’assmat</h1><p>Ouverture…</p></main>
{/if}

<Fenetre ouverte={etat.fenetre === "affichage"} titre="Affichage" onfermer={fermer}>
  <Segment legende="Taille du texte" legendeVisible valeur={reglages.tailleTexte} onchange={(v) => regler({ tailleTexte: v })}
    options={[{ valeur: "normale", texte: "Normale" }, { valeur: "grande", texte: "Grande" }, { valeur: "tres-grande", texte: "Très grande" }]} />
  <Segment legende="Animations" legendeVisible valeur={reglages.animations ? "oui" : "non"} onchange={(v) => regler({ animations: v === "oui" })}
    options={[{ valeur: "oui", texte: "Oui" }, { valeur: "non", texte: "Non" }]} />
</Fenetre>
<FenetreSauvegarde {etat} ouverte={etat.fenetre === "sauvegarde"} onfermer={fermer} />
<FenetreReprise {etat} ouverte={etat.fenetre === "reprise"} onfermer={fermer} />
<Fenetre ouverte={etat.fenetre === "aide"} titre="Aide" onfermer={fermer}>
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
