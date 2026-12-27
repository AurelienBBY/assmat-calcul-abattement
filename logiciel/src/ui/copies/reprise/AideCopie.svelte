<script lang="ts">
  /** Marche à suivre jouée en entier dans le vrai ancien outil par tests-ui/lot9-ancien-outil.test.ts : garder les deux d'accord. */
  import { nomAnnee, nomPhotos } from "../../../bascule/fichiers.ts";
  import { Bouton, Repliable, Segment } from "../../composants/index.ts";
  import type { RepriseEnCours } from "./reprise.svelte.ts";
  const { annee, r }: { annee: number; r: RepriseEnCours } = $props();
  let appareil = $state<"ordinateur" | "iphone">("ordinateur");
</script>

<div class="aide">
  <Repliable titre="Où trouver ces fichiers ?" resume="Faire écrire à l'ancien outil toutes ses années et ses photos" bind:ouvert={r.aide}>
    <Segment legende="L'ancien outil est utilisé" legendeVisible valeur={appareil} onchange={(v) => { appareil = v; }}
      options={[{ valeur: "ordinateur", texte: "Sur cet ordinateur" }, { valeur: "iphone", texte: "Sur un iPhone" }]} />
    {#if appareil === "ordinateur"}
      <p>Avec Chrome ou Edge. Avec Safari ou Firefox, suivre « Sur un iPhone ».</p>
      <ol>
        <li>Dans l'ancien outil, en haut, cliquer sur la pastille <b>Copie de secours</b>. Si le bouton <b>Choisir le dossier</b> est proposé, cliquer dessus et choisir un dossier. Sinon, le dossier est déjà choisi. Si <b>Réactiver la copie</b> est proposé, cliquer dessus.</li>
        <li>Ici, cliquer sur <b>Préparer le dossier</b> et choisir ce même dossier.
          <div class="faire"><Bouton disabled={r.travail !== ""} onclick={() => { void r.preparer(); }}>Préparer le dossier</Bouton>
            {#if r.prepare}<span class="ok" role="status">« {r.prepare} » est prêt. Continuer à l'étape 3.</span>{/if}</div></li>
        <li>Dans l'ancien outil, cliquer de nouveau sur la pastille, puis sur <b>Reprendre une copie (fichier)</b>. Ouvrir ce dossier, sélectionner <b>tous</b> les fichiers (Ctrl + A, ou Cmd + A sur Mac) et valider. Rien n'est effacé : l'ancien outil écrit alors toutes ses années et toutes ses photos dans le dossier.</li>
        <li>Revenir ici, cliquer sur <b>Choisir les fichiers</b> et prendre tous les fichiers du dossier.</li>
      </ol>
    {:else}
      <p>L'iPhone n'envoie les photos d'une année que si l'une d'elles vient de changer. Il faut donc le provoquer, sans toucher aux vraies photos.</p>
      <ol>
        <li>Dans l'ancien outil, ouvrir <b>Mon année</b>, choisir une année, puis un mois <b>sans photo de fiche</b>.</li>
        <li>Toucher <b>Prendre la photo</b>, photographier n'importe quoi, puis toucher <b>Supprimer</b> sous cette photo.</li>
        <li>Recommencer pour chaque année, même celles sans photos.</li>
        <li>Toucher la pastille de copie, en haut, puis <b>Envoyer ma copie</b> et <b>Envoyer</b>. Choisir <b>Enregistrer dans Fichiers</b>, puis <b>iCloud Drive</b>.</li>
        <li>Sur l'ordinateur, retrouver ces fichiers dans iCloud Drive et les choisir ici.</li>
      </ol>
    {/if}
    <p class="petit doux">Fichiers attendus pour chaque année : <span class="fichier">{nomAnnee(annee)}</span> et <span class="fichier">{nomPhotos(annee)}</span> pour les photos.</p>
  </Repliable>
</div>

<style>
  .aide { border: 1px solid var(--trait); border-radius: var(--r-carte); }
  ol { margin: 0; padding-left: 1.4rem; display: grid; gap: .6rem; }
  .faire { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2); margin-top: .4rem; }
  .ok { color: var(--ok); font-weight: 700; overflow-wrap: anywhere; }
  .fichier { overflow-wrap: anywhere; font-weight: 700; }
</style>
