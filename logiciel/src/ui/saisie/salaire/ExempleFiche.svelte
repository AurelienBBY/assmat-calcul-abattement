<script lang="ts">
  /** Fiche de paie d'exemple : quels montants recopier, lesquels ne pas prendre. `actif` : le champ en cours de saisie. `net`, `indemnites` : les lignes, avec les mots de l'employeur ; aucune ligne d'indemnités si elles sont déjà dans le net imposable. */
  const { actif, net, indemnites }: { actif: 1 | 2 | null; net: string; indemnites: readonly string[] } = $props();
  type Ligne = { readonly nom: string; readonly montant: string; readonly rang?: 1 | 2 | "non" };
  const LIGNES = $derived<readonly Ligne[]>([
    { nom: "Salaire brut", montant: "1 580,00" }, { nom: "Cotisations", montant: "− 345,44" },
    { nom: net, montant: "1 234,56", rang: 1 }, ...indemnites.map((nom, i): Ligne => ({ nom, montant: indemnites.length === 1 ? "123,45" : ["73,45", "50,00"][i] ?? "0,00", rang: 2 })),
    { nom: "Net payé", montant: "1 311,20", rang: "non" }, { nom: `${net} cumulé`, montant: "7 407,36", rang: "non" }
  ]);
  const cites = $derived(indemnites.map((n) => `« ${n} »`).join(" et ")), plusieurs = $derived(indemnites.length > 1), seul = $derived(!indemnites.length);
</script>

<figure>
  <figcaption>{seul ? "Où le trouver" : "Où les trouver"} sur la fiche de paie</figcaption>
  <div class="fiche nombre" role="img" aria-label={`Exemple de fiche de paie. ${seul ? `Montant à recopier : la ligne « ${net} ».` : `Montant 1 : la ligne « ${net} ». Montant 2 : ${plusieurs ? `les lignes ${cites}, additionnées` : `la ligne ${cites}`}.`} Ne pas prendre le net payé, ni le net imposable cumulé.`}>
    {#each LIGNES as l (l.nom)}
      <p class={{ ilot: l.rang === 1 || l.rang === 2, bon: l.rang === 1 || l.rang === 2, actif: actif !== null && l.rang === actif, retrait: actif !== null && (l.rang === 1 || l.rang === 2) && l.rang !== actif, non: l.rang === "non" }}><span>{l.nom}</span><b>{l.montant}</b><i>{l.rang ?? ""}</i></p>
    {/each}
  </div>
  <p class="petit doux">Exemple. Les noms peuvent varier un peu.{plusieurs ? " Les deux indemnités s'additionnent." : ""}</p>
</figure>

<style>
  figure { --marque: #ffe9a8; margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-3); padding: 1rem; border-radius: var(--r-moyen); background: var(--surface-2); }
  figcaption { font-weight: 800; }
  .fiche { padding: .5rem .7rem; border: 1px solid var(--trait); border-radius: .4rem; background: var(--surface); }
  .fiche p { display: grid; grid-template-columns: minmax(0, 1fr) auto 2.2rem; gap: .6rem; align-items: center; min-height: 2.1rem; padding: .25rem .5rem; border-bottom: 1px solid var(--trait); font-size: .93rem; transition: background-color .2s, box-shadow .2s; }
  .fiche p:last-child { border: 0; }
  .fiche b { white-space: nowrap; }
  i { justify-self: end; font-style: normal; font-weight: 800; font-size: var(--t-note); }
  .fiche .bon { background: var(--marque); font-weight: 700; }
  .fiche .retrait { background: transparent; color: inherit; }
  .fiche .actif { box-shadow: inset 0 0 0 3px var(--encre); border-color: transparent; border-radius: .3rem; }
  .bon i { display: grid; place-content: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--encre); color: var(--sur-encre); }
  .non { color: var(--doux); }
  .non b { font-weight: 500; text-decoration: line-through; }
  @media (forced-colors: active) { .actif { outline: 3px solid Highlight; outline-offset: -3px; } }
</style>
