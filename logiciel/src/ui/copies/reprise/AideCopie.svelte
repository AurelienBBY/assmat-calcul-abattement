<script lang="ts">
  /**
   * Marche à suivre jouée en entier dans le vrai ancien outil par tests-ui/lot9-ancien-outil.test.ts : garder les deux d'accord.
   * Rien de ce qui est demandé ici ne supprime, ne date de nouveau ni ne remplace par plus ancien quoi que ce soit dans l'ancien outil.
   * Sur l'iPhone, aucun geste sûr ne fait renvoyer d'anciennes photos : même tourner une photo la date d'aujourd'hui, et elle
   * remplacerait une photo plus récente de l'ordinateur.
   */
  import { Bouton, Repliable, Segment } from "../../composants/index.ts";
  import AnneeOubliee from "./AnneeOubliee.svelte";
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { annee, r }: { annee: number; r: RepriseEnCours } = $props();
  const id = $props.id();
  let appareil = $state<"ordinateur" | "deux" | "iphone">("ordinateur");
  const premieres = $derived(Array.from({ length: annee - 2014 }, (_, i) => annee - i));
</script>

{#snippet envoyer()}
  <h4>Sur l'iPhone</h4>
  <ol>
    <li>Ouvrir l'ancien outil.</li>
    <li>Toucher la pastille de copie, en haut.</li>
    <li>Toucher <b>Envoyer ma copie</b>, puis <b>Envoyer</b>.</li>
    <li>Choisir <b>Enregistrer dans Fichiers</b>, puis le dossier habituel d'iCloud Drive.</li>
  </ol>
{/snippet}

<div class="aide" data-aide>
  <Repliable titre="Où trouver ces fichiers ?" resume="La marche à suivre, étape par étape" bind:ouvert={r.aide}>
    <Segment legende="L'ancien outil est utilisé sur" legendeVisible valeur={appareil} onchange={(v) => { appareil = v; }}
      options={[{ valeur: "ordinateur", texte: "Un ordinateur" }, { valeur: "deux", texte: "Les deux" }, { valeur: "iphone", texte: "Un iPhone" }]} />
    {#if appareil !== "ordinateur"}{@render envoyer()}{/if}
    {#if appareil !== "iphone"}
      <h4>{appareil === "deux" ? "Ensuite, sur l'ordinateur" : "Sur l'ordinateur"}</h4>
      <p>Si deux appareils ont modifié le même mois, l'ancien outil gardera le plus récent.</p>
      <ol>
        <li>Ouvrir l'ancien outil dans Chrome ou Edge, comme d'habitude.</li>
        <li>Cliquer sur la pastille <b>Copie de secours</b>, en haut.</li>
        <li>Cliquer sur <b>Choisir le dossier</b> ou <b>Réactiver la copie</b>, si l'un des deux est proposé.</li>
        <li>Revenir ici. Indiquer la première année saisie dans l'ancien outil :
          <span class="champ"><label for={id}>Première année</label><select {id} bind:value={r.premiereAnnee} onchange={() => { r.prepare = null; }}>{#each premieres as a (a)}<option value={a}>{a}</option>{/each}</select></span></li>
        <li>Cliquer sur <b>Préparer le dossier</b> et choisir le même dossier. Il contient des fichiers « abattement-assmat-… ».
          <div class="faire"><Bouton disabled={r.travail !== ""} onclick={() => { void r.preparer(); }}>Préparer le dossier</Bouton></div>
          <div role="status">
            <AnneeOubliee {r} premiere={r.premiereAnnee} />
            {#if r.prepare?.aTelecharger.length}
              <p class="alerte">Ces fichiers ne sont pas encore sur cet ordinateur. Dans le dossier « {r.prepare.nom} », faire un clic droit sur chacun, puis <b>Télécharger maintenant</b> (Mac) ou <b>Toujours conserver sur cet appareil</b> (Windows). Attendre la fin, puis cliquer de nouveau sur « Préparer le dossier » :</p>
              <ul>{#each r.prepare.aTelecharger as n (n)}<li>{n}</li>{/each}</ul>
            {:else if r.prepare?.aRetirer.length}
              <p class="alerte">D'autres fichiers bloqueraient l'ancien outil. Les déplacer hors du dossier « {r.prepare.nom} », puis cliquer de nouveau sur « Préparer le dossier » :</p>
              <ul>{#each r.prepare.aRetirer as n (n)}<li>{n}</li>{/each}</ul>
            {:else if r.prepare}
              <p class="ok">Le dossier « {r.prepare.nom} » est prêt.</p>
              {#if r.prepare.dejaLa.length}<p>Il contient déjà {r.prepare.dejaLa.join(", ")}. Si l'une de ces années a été effacée exprès dans l'ancien outil, sortir d'abord ses fichiers du dossier : sinon, elle y reviendrait.</p>{/if}
            {/if}
          </div></li>
        <li>Retourner dans l'ancien outil. Cliquer sur la pastille, puis sur <b>Reprendre une copie (fichier)</b>.</li>
        <li>Ouvrir le même dossier.</li>
        <li>Appuyer sur <b>Ctrl + A</b> (<b>Cmd + A</b> sur Mac) pour prendre tous les fichiers.</li>
        <li>Cliquer sur <b>Ouvrir</b>.</li>
        <li>Attendre une minute, sans fermer l'ancien outil : il écrit les années et les photos.</li>
        <li>Revenir ici. Cliquer sur <b>Choisir les fichiers</b>.</li>
        <li>Prendre de nouveau tous les fichiers du dossier.</li>
      </ol>
    {:else}
      <h4>Ensuite, sur l'ordinateur</h4>
      <ol>
        <li>Ouvrir ce dossier d'iCloud Drive.</li>
        <li>Cliquer ici sur <b>Choisir les fichiers</b> et prendre tous les fichiers « abattement-assmat-… ».</li>
      </ol>
      <p>Les photos sont dans les fichiers qui finissent par « -fiches ». S'il en manque un, ajouter ces photos à la main dans ce logiciel, page Saisie, bouton « Fiche de présence » : à la question des photos, répondre <b>Continuer sans ces photos</b>. Ne rien supprimer sur l'iPhone.</p>
    {/if}
  </Repliable>
</div>

<style>
  .aide { border: 1px solid var(--trait); border-radius: var(--r-carte); /* Sous le titre fixe de la fenêtre. */ scroll-margin-top: 6rem; }
  h4 { font-family: var(--police-titre); }
  ol { margin: 0; padding-left: 1.6rem; display: grid; gap: .6rem; }
  ul { margin: .2rem 0 0; padding-left: 1.2rem; overflow-wrap: anywhere; }
  .champ { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2); margin-top: .3rem; }
  select { min-height: var(--cible); padding: 0 .8rem; border: 1px solid var(--trait-champ); border-radius: var(--r-petit); background: var(--papier); }
  .faire { margin: .4rem 0; }
  .ok { color: var(--ok); font-weight: 700; overflow-wrap: anywhere; }
  .alerte { color: var(--alerte); font-weight: 700; overflow-wrap: anywhere; }
</style>
