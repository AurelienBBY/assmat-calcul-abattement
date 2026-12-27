<script lang="ts">
  /** Noms des boutons : reference/app/lib/render/backup.js. */
  import { nomAnnee, nomPhotos } from "../../../bascule/fichiers.ts";
  import { Repliable } from "../../composants/index.ts";
  const { annee }: { annee: number } = $props();
</script>

<div class="aide">
  <Repliable titre="Où trouver ces fichiers ?" resume="Faire la copie dans l'ancien outil">
    <h4>Sur l'ordinateur</h4>
    <ol>
      <li>Ouvrir l'ancien outil sur l'année à reprendre.</li>
      <li>En haut, cliquer sur la pastille <b>Copie de secours</b>.</li>
      <li>Cliquer sur <b>Enregistrer une copie (fichier)</b>. Le fichier <span class="fichier">{nomAnnee(annee)}</span> arrive dans les téléchargements.</li>
      <li>Recommencer pour chaque année.</li>
    </ol>
    <h4>Les photos des fiches</h4>
    <p>Elles sont dans un fichier à part, <span class="fichier">{nomPhotos(annee)}</span>, rangé dans le dossier choisi pour la copie de secours. Sans photo dans l'ancien outil, ce fichier n'existe pas.</p>
    <h4>Sur l'iPhone</h4>
    <ol>
      <li>Toucher la pastille de copie, en haut, puis <b>Envoyer ma copie</b>.</li>
      <li>Toucher <b>Envoyer</b>, puis <b>Enregistrer dans Fichiers</b>.</li>
      <li>Retrouver ensuite les fichiers sur l'ordinateur, dans le même dossier.</li>
    </ol>
  </Repliable>
</div>

<style>
  .aide { border: 1px solid var(--trait); border-radius: var(--r-carte); }
  h4 { font-family: var(--police-titre); }
  ol { margin: 0; padding-left: 1.4rem; display: grid; gap: .35rem; }
  .fichier { overflow-wrap: anywhere; font-weight: 700; }
</style>
