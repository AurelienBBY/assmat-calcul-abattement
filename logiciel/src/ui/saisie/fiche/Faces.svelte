<script lang="ts">
  import { tick } from "svelte";
  import { bornesMois } from "../../../core/calendrier.ts";
  import { estDeclaree } from "../../../core/contexte.ts";
  import type { Face } from "../../../stockage/contrat.ts";
  import { Bouton, Icone } from "../../composants/index.ts";
  import { majuscule } from "../../formats.ts";
  import type { MoisOuvert } from "../ouvert.svelte.ts";
  import { suivrePhoto } from "./adresse.svelte.ts";
  import { PhotoRefusee, pivoter, preparer } from "./photo.ts";
  import Visionneuse from "./Visionneuse.svelte";

  let { ouvert, agrandie = $bindable() }: { ouvert: MoisOuvert; agrandie: Face | null } = $props();
  const FACES = ["recto", "verso"] as const;
  // La fenêtre est refermée avant tout changement de mois : ces valeurs ne changent pas sous les gestes en cours.
  const etat = $derived(ouvert.etat), annee = $derived(ouvert.annee), numero = $derived(ouvert.numero);
  /** Un mois clôturé accepte encore sa photo : elle ne change aucun montant, et l'accueil la réclame. Une année déclarée ne bouge plus. */
  const fige = $derived(ouvert.verrou === "annee-declaree");
  const infoDe = (f: Face) => ouvert.etat.photos.find((p) => p.annee === ouvert.annee && p.mois === ouvert.numero && p.face === f) ?? null;
  const infos = $derived({ recto: infoDe("recto"), verso: infoDe("verso") });
  // svelte-ignore state_referenced_locally (l'état partagé ne change jamais d'objet)
  const adresses = { recto: suivrePhoto(ouvert.etat, () => infos.recto), verso: suivrePhoto(ouvert.etat, () => infos.verso) };
  const jours = $derived({ recto: "du 1er au 15", verso: `du 16 au ${Number(bornesMois(annee, numero).dernier.slice(8))}` });
  const resume = $derived(infos.recto && infos.verso ? "Les deux faces sont enregistrées." : infos.recto ? "Recto enregistré. Il reste le verso." : infos.verso ? "Verso enregistré. Il reste le recto." : fige ? "Aucune photo pour ce mois." : "Une photo par face, gardée avec le mois comme justificatif. Facultatif : le mois peut être clôturé sans elle.");

  let occupe = $state<Face | null>(null), survol = $state<Face | null>(null);
  let refus = $state<Record<Face, string>>({ recto: "", verso: "" });
  let zone: HTMLElement | undefined = $state();
  const entrees: Partial<Record<Face, HTMLInputElement>> = $state({});
  const viser = async (quoi: string): Promise<void> => { await tick(); zone?.querySelector<HTMLElement>(quoi)?.focus(); };

  // Retour de la vue agrandie, par n'importe quel chemin : le clavier retrouve la vignette quittée.
  let quittee: Face | null = null;
  $effect(() => {
    const f = agrandie;
    if (!f && quittee) void viser(`[data-face=${quittee}] .vignette`);
    quittee = f;
  });

  /** Un geste à la fois. Une photo refusée s'explique à sa place ; un échec d'enregistrement est affiché par `etat`. */
  async function faire(face: Face, geste: () => Promise<void>): Promise<void> {
    if (occupe) return;
    occupe = face; refus[face] = "";
    try { await geste(); } catch (e) { if (!(e instanceof PhotoRefusee)) throw e; refus[face] = e.message; } finally { occupe = null; }
  }
  /** Remet l'ancienne photo, sauf si une autre a pris sa place entre-temps. `actuelle` : celle qu'elle avait remplacée. */
  function annulation(face: Face, avant: Uint8Array): (() => void) {
    const [e, a, n] = [etat, annee, numero], ici = () => e.photos.find((p) => p.annee === a && p.mois === n && p.face === face)?.modifieLe, laissee = ici();
    return () => {
      if (estDeclaree(e.dossier.annees, a) || ici() !== laissee) { e.message = { texte: "La fiche a changé depuis : photo non remise." }; return; }
      void e.ecrirePhoto(a, n, face, avant).then((ok) => { if (ok) e.message = { texte: `${majuscule(face)} remis.` }; });
    };
  }
  /** Contenu actuel, pour pouvoir annuler. « impossible » : lisible tout à l'heure, plus maintenant ; on n'efface pas. */
  async function garder(face: Face): Promise<Uint8Array | null | "impossible"> {
    if (!infos[face] || adresses[face].illisible) return null;
    return await etat.lirePhoto(annee, numero, face) ?? "impossible";
  }
  const ajouter = (face: Face, fichiers: FileList | null | undefined): Promise<void> => faire(face, async () => {
    const f = fichiers?.[0]; if (!f) return;
    if (fichiers.length > 1) throw new PhotoRefusee("Une seule photo par face : choisir un seul fichier.");
    const [e, a, n] = [etat, annee, numero], contenu = await preparer(f), avant = await garder(face);
    if (avant === "impossible" || !await e.ecrirePhoto(a, n, face, contenu)) return;
    e.message = avant ? { texte: `${majuscule(face)} remplacé.`, action: { texte: "Annuler", faire: annulation(face, avant) } } : { texte: `${majuscule(face)} ajouté.` };
    if (!avant && !agrandie) void viser(`[data-face=${face}] .rangee button`); // « Ajouter » a disparu
  });
  const tourner = (face: Face): Promise<void> => faire(face, async () => {
    const i = infos[face], [e, a, n] = [etat, annee, numero], o = i && await e.lirePhoto(a, n, face);
    if (i && o) await e.ecrirePhoto(a, n, face, await pivoter(o, i.type));
  });
  const supprimer = (face: Face): Promise<void> => faire(face, async () => {
    const [e, a, n] = [etat, annee, numero], avant = await garder(face);
    if (avant === "impossible" || !await e.supprimerPhoto(a, n, face)) return;
    e.message = { texte: `${majuscule(face)} supprimé.`, ...(avant ? { action: { texte: "Annuler", faire: annulation(face, avant) } } : {}) };
    void viser(`[data-face=${face}] .poser`);
  });
  const choisir = (face: Face): void => { const x = entrees[face]; if (!x || occupe) return; x.value = ""; x.click(); };
  function deposer(e: DragEvent, face: Face | null): void {
    e.preventDefault(); e.stopPropagation(); survol = null;
    if (face && !fige) void ajouter(face, e.dataTransfer?.files);
  }
</script>

<!-- À côté des cadres, un fichier lâché remplacerait la page du logiciel. -->
<svelte:window ondragover={(e) => e.preventDefault()} ondrop={(e) => deposer(e, null)} />

{#if agrandie && adresses[agrandie].url}
  {const face = $derived(agrandie)}
  <Visionneuse url={adresses[face].url ?? ""} nom={`${majuscule(face)} de la fiche`} onpivoter={fige ? undefined : () => { void tourner(face); }} onretour={() => { agrandie = null; }} />
{:else}
  <p class="doux" role="status">{resume}</p>
  <div class="faces" bind:this={zone}>
    {#each FACES as face (face)}
      {const url = $derived(adresses[face].url)} {const nom = $derived(majuscule(face))}
      <!-- svelte-ignore a11y_no_static_element_interactions (le dépôt double le bouton, accessible au clavier) -->
      <figure data-face={face} class={{ survol: survol === face }} aria-busy={occupe === face}
        ondragenter={() => { if (!fige) survol = face; }} ondragover={(e) => { e.preventDefault(); if (!fige) survol = face; }}
        ondragleave={(e) => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) survol = null; }} ondrop={(e) => deposer(e, face)}>
        <figcaption><b>{nom}</b>, {jours[face]}</figcaption>
        {#if infos[face]}
          {#if url}
            <button type="button" class="vignette" aria-label={`Agrandir : ${nom}`} onclick={() => { agrandie = face; }}><img src={url} alt="" /></button>
          {:else}<p class="cadre">{adresses[face].illisible ? "Cette photo n'a pas pu être affichée." : "Ouverture…"}</p>{/if}
          {#if !fige}
            <div class="rangee">
              {#if url}<Bouton aria-label={`Pivoter : ${nom}`} onclick={() => { void tourner(face); }}>Pivoter</Bouton>{/if}
              <Bouton aria-label={`Remplacer : ${nom}`} onclick={() => choisir(face)}>Remplacer</Bouton>
              <Bouton aria-label={`Supprimer : ${nom}`} onclick={() => { void supprimer(face); }}>Supprimer</Bouton>
            </div>
          {/if}
        {:else if fige}<p class="cadre">Pas de photo</p>
        {:else}
          <button type="button" class="cadre poser" onclick={() => choisir(face)}>
            <Icone nom="ajouter" taille="1.9rem" /><b>{occupe === face ? "Enregistrement…" : `Ajouter le ${face}`}</b><span class="petit">Choisir une photo ou la glisser ici</span>
          </button>
        {/if}
        <p class="refus" role="alert">{refus[face]}</p>
        <input bind:this={entrees[face]} type="file" hidden accept="image/*,.heic,.heif" onchange={(e) => { void ajouter(face, e.currentTarget.files); }} />
      </figure>
    {/each}
  </div>
  {#if fige}<p class="petit doux">Année {annee} déclarée : ces photos ne peuvent plus changer.</p>
  {:else}<p class="petit doux">La fiche papier reste l'original : la garder.</p>{/if}
{/if}

<style>
  .faces { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: var(--e-4); }
  figure { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--e-2); align-content: start; min-width: 0; padding: .6rem; border: 2px solid transparent; border-radius: var(--r-moyen); }
  .survol { border-color: var(--encre); background: var(--survol); }
  .cadre, .vignette { width: 100%; height: 15rem; border-radius: var(--r-petit); }
  .cadre { display: grid; place-content: center; justify-items: center; gap: .3rem; padding: 1rem; border: 2px dashed var(--trait-champ); background: var(--surface-2); text-align: center; }
  .poser:hover { background: var(--survol); }
  .vignette { padding: 0; border: 1px solid var(--trait-champ); background: var(--surface-2); overflow: hidden; cursor: zoom-in; }
  .vignette:hover { border-color: var(--encre); }
  img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .refus { color: var(--alerte); font-weight: 700; font-size: var(--t-petit); }
</style>
