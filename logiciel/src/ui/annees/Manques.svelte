<script lang="ts">
  /** Ce qui manque avant de déclarer, chaque ligne avec le bouton qui mène au bon endroit. */
  import type { ManqueAnnee } from "../../core/bilan.ts";
  import { moisEnCours } from "../../core/mois.ts";
  import { Bouton, Carte, Fenetre } from "../composants/index.ts";
  import type { Etat } from "../etat.svelte.ts";
  import { majuscule, nomMois } from "../formats.ts";
  import { bouleverser } from "../saisie/jour/clics.ts";
  import { cloturerSansActivite } from "./ecrire.ts";
  import { moisDe, etapeUtile, etiquette, lignes, listeMois, moisSansActivite } from "./lecture.ts";

  /** `onfini` : la ligne pressée a disparu, le clavier doit reprendre ailleurs. */
  const { etat, annee, manque, onfini }: { etat: Etat; annee: number; manque: readonly ManqueAnnee[]; onfini: (reussi: boolean) => void } = $props();
  interface Ligne { cle: string; titre: string; detail: string; bouton?: string; nom?: string; aller?: () => void; second?: { texte: string; aller: () => void } }
  /** Au-delà, une seule ligne et un bouton pour le premier mois. */
  const LIGNES_MAX = 4;
  let demande = $state(false), attente = $state(false);

  const l = $derived(lignes(etat, annee)), saisie = $derived(l.some((x) => !x.vide));
  const sansActivite = $derived(saisie ? moisSansActivite(etat, annee).map((m) => m.mois) : []);
  const sujet = (n: readonly number[]): string => majuscule(listeMois(n));
  const vers = (n: number, etape: "presences" | "salaire" | "bilan") => (): void => etat.versMois(annee, n, etape);

  const points = $derived.by((): Ligne[] => {
    const out: Ligne[] = [];
    const ouverts = new Set(manque.flatMap((m) => (m.type === "mois-a-cloturer" ? m.mois : [])));
    const attendre = l.filter((x) => ouverts.has(x.n) && x.temps !== "passe" && (x.temps === "futur" || moisEnCours(moisDe(etat, annee, x.n), etat.contexte))).map((x) => x.n);
    const restants = l.filter((x) => ouverts.has(x.n) && !attendre.includes(x.n) && !sansActivite.includes(x.n));
    const commences = restants.filter((x) => !x.vide), vides = restants.filter((x) => x.vide).map((x) => x.n);
    if (commences.length > LIGNES_MAX) { const p = commences[0]; if (p) out.push({ cle: "mois", titre: sujet(commences.map((x) => x.n)), detail: "Ces mois sont commencés et pas clôturés.", bouton: `Terminer ${nomMois(p.n)}`, aller: vers(p.n, etapeUtile(p.etape)) }); }
    else for (const x of commences) out.push({ cle: `mois-${x.n}`, titre: majuscule(nomMois(x.n)), detail: `${etiquette(x).texte ?? (x.etape === "a-cloturer" ? "À clôturer" : "Mois commencé, à clôturer")}.`, bouton: "Terminer", nom: `Terminer ${nomMois(x.n)}`, aller: vers(x.n, etapeUtile(x.etape)) });
    const v = vides[0];
    if (v !== undefined) {
      out.push({ cle: "vides", titre: sujet(vides), detail: saisie ? "Rien n'est noté, alors que des enfants étaient attendus. Remplir ces mois, ou indiquer dans les Paramètres le vrai premier jour d'accueil de chaque enfant." : "Aucune saisie pour l'instant.", bouton: `Remplir ${nomMois(v)}`, aller: vers(v, "presences"), ...(saisie ? { second: { texte: "Voir les enfants", aller: () => etat.versParametres("enfants") } } : {}) });
    }
    if (sansActivite.length) {
      const premier = sansActivite[0] ?? 1;
      out.push({ cle: "sans", titre: sujet(sansActivite), detail: "Rien n'est noté et aucun enfant n'était attendu. S'il n'y a eu ni accueil ni salaire (activité commencée plus tard, par exemple), tout peut être clôturé à 0 € en une fois.", bouton: sansActivite.length > 1 ? `Clôturer ces ${sansActivite.length} mois` : "Clôturer ce mois", aller: () => { bouleverser(); demande = true; }, second: { texte: `Ouvrir ${nomMois(premier)}`, aller: vers(premier, "presences") } });
    }
    for (const m of manque) {
      if (m.type === "horaires-incomplets" || m.type === "salaire-a-saisir") {
        const salaire = m.type === "salaire-a-saisir", n = m.mois.filter((x) => !ouverts.has(x)), p = n[0]; if (p === undefined) continue;
        out.push({ cle: m.type, titre: sujet(n), detail: salaire ? "Un montant de la fiche de paie n'est pas saisi. Rouvrir le mois pour le compléter." : "Un horaire est incomplet. Rouvrir le mois pour le compléter.", bouton: `Ouvrir ${nomMois(p)}`, aller: vers(p, "bilan") });
      } else if (m.type === "smic-manquant" || m.type === "smic-a-verifier")
        out.push({ cle: "smic", titre: `SMIC ${annee}`, detail: m.type === "smic-manquant" ? "Non connu pour certains jours : l'abattement ne peut pas être calculé." : "À vérifier : le dernier montant connu a servi, il a pu changer en janvier.", bouton: "Ouvrir les Paramètres", nom: "Ouvrir les Paramètres, SMIC", aller: () => etat.versParametres("smic") });
    }
    if (attendre.length) out.push({ cle: "attendre", titre: sujet(attendre), detail: attendre.length > 1 ? "À clôturer après le dernier accueil de chaque mois. Rien à faire pour l'instant." : "À clôturer après le dernier accueil du mois. Rien à faire pour l'instant." });
    return out;
  });

  async function clore(): Promise<void> {
    if (attente) return;
    attente = true; bouleverser();
    const n = await cloturerSansActivite(etat, annee);
    attente = false; demande = false;
    onfini(n > 0);
    if (!n) return;
    etat.message = { texte: n > 1 ? `${n} mois clôturés à 0 €. Chacun peut être rouvert.` : "Mois clôturé à 0 €. Il peut être rouvert." };
  }
</script>

<Carte titre="Ce qui manque">
  <ul>
    {#each points as p (p.cle)}
      <li>
        <div><h3>{p.titre}</h3><p class="doux">{p.detail}</p></div>
        {#if p.aller}<div class="rangee">
          {#if p.second}<Bouton onclick={p.second.aller}>{p.second.texte}</Bouton>{/if}
          <Bouton aria-label={p.nom} data-geste={p.cle === "sans" || undefined} onclick={p.aller}>{p.bouton}</Bouton>
        </div>{/if}
      </li>
    {/each}
  </ul>
</Carte>
<Fenetre ouverte={demande} titre={`Clôturer ${sansActivite.length > 1 ? `${sansActivite.length} mois` : "ce mois"} à 0 € ?`} onfermer={() => { demande = false; }}>
  <p><b>{sujet(sansActivite)} {annee}</b></p>
  <p>À confirmer seulement s'il n'y a eu ni accueil, ni salaire, ni indemnité pendant {sansActivite.length > 1 ? "ces mois" : "ce mois"}. Chaque mois pourra être rouvert.</p>
  {#snippet pied()}
    <Bouton onclick={() => { demande = false; }}>Annuler</Bouton>
    <Bouton genre="principal" disabled={attente} onclick={() => { void clore(); }}>Clôturer à 0 €</Bouton>
  {/snippet}
</Fenetre>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--e-2) var(--e-4); align-items: center; padding: .8rem 0; border-top: 1px solid var(--trait); }
  li > .rangee { justify-content: flex-end; }
  @media (max-width: 58rem) { li { grid-template-columns: minmax(0, 1fr); } li > .rangee { justify-content: flex-start; } }
</style>
