<script lang="ts">
  import type { Identite } from "../../stockage/contrat.ts";
  import { Carte, ChampTexte, TitrePage } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  const { etat }: { etat: Etat } = $props();
  const d = $derived(etat.dossier);

  function changer(i: Partial<Identite>): void {
    const { prenom, nom, employeur } = etat.dossier, n: Identite = { prenom, nom, employeur, ...i };
    void etat.enregistrer({ ...etat.dossier, ...n }, (s) => s.ecrireIdentite(n)).then((ok) => { if (ok) etat.message = { texte: "Enregistré." }; });
  }
</script>

<TitrePage page="parametres" titre="Paramètres" />
<div class="contenu">
  <Carte titre="Assistante maternelle">
    <div class="champs">
      <ChampTexte etiquette="Prénom" valeur={d.prenom} onchange={(v) => changer({ prenom: v.trim() })} longueurMax={100} />
      <ChampTexte etiquette="Nom" valeur={d.nom} onchange={(v) => changer({ nom: v.trim() })} longueurMax={100} />
      <ChampTexte etiquette="Employeur" exemple="Exemple : CCAS" valeur={d.employeur} onchange={(v) => changer({ employeur: v.trim() })} longueurMax={100} />
    </div>
  </Carte>
</div>

<style>
  .champs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: 1rem; }
</style>
