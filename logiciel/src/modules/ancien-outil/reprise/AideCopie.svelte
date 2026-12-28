<script lang="ts">
  /** Jouée en entier dans le vrai ancien outil par tests-ui/lot9-ancien-outil.test.ts : garder les deux d'accord. */
  import { Repliable } from "../../../ui/composants/index.ts";
</script>

<div class="aide">
  <Repliable titre="Où trouver ces fichiers ?" resume="La marche à suivre, en 4 étapes">
    <ol>
      <li>Dans l'ancien outil, ouvrir <b>Mon année</b>.<br />Cliquer sur une année.</li>
      <li>Cliquer sur la pastille de copie, en haut.<br />Cliquer sur <b>Enregistrer une copie (fichier)</b>.<br />Refaire les étapes 1 et 2 pour chaque année.</li>
      <li>Revenir ici et cliquer sur <b>Choisir les fichiers</b>.<br />Dans le dossier Téléchargements, prendre tous les fichiers « abattement-assmat-… ».</li>
      <li>Cliquer sur <b>Continuer</b>.<br />Vérifier les montants, puis confirmer.</li>
    </ol>
  </Repliable>
</div>

<style>
  .aide { border: 1px solid var(--trait); border-radius: var(--r-carte); }
  ol { margin: 0; padding-left: 1.6rem; display: grid; gap: .6rem; }
</style>
