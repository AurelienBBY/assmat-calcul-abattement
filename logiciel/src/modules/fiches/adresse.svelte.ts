/** Adresse d'affichage (« blob: ») d'une photo enregistrée : relue quand la photo change, libérée quand elle ne sert plus. */
import { untrack } from "svelte";
import type { InfoPhoto } from "../../stockage/contrat.ts";
import type { Etat } from "../../ui/etat.svelte.ts";

export interface Adresse { readonly url: string | null; readonly illisible: boolean }
/** À appeler pendant la création d'un composant : l'adresse est libérée avec lui. */
export function suivrePhoto(etat: Etat, info: () => InfoPhoto | null): Adresse {
  let url = $state<string | null>(null), illisible = $state(false);
  // L'ancienne image reste affichée jusqu'à l'arrivée de la nouvelle : pas de vide pendant une rotation.
  const poser = (neuve: string | null): void => { if (url) URL.revokeObjectURL(url); url = neuve; };
  // Le contenu, pas l'objet : après un échec de lecture la liste est relue, et la même photo serait redemandée sans fin.
  const version = $derived.by(() => { const i = info(); return i && `${i.annee}-${i.mois}-${i.face} ${i.modifieLe} ${i.octets}`; });
  $effect(() => {
    void version;
    const i = untrack(info);
    let utile = true;
    untrack(() => {
      illisible = false;
      if (!i) { poser(null); return; }
      void etat.lirePhoto(i.annee, i.mois, i.face).then((o) => {
        if (!utile) return;
        poser(o ? URL.createObjectURL(new Blob([o.slice()], { type: i.type })) : null);
        illisible = !o;
      });
    });
    return () => { utile = false; };
  });
  $effect(() => () => untrack(() => poser(null)));
  return { get url() { return url; }, get illisible() { return illisible; } };
}
