//! Ce que la fenêtre peut demander. Chaque commande reçoit des données déjà contrôlées par leur type,
//! appelle la base et rend sa réponse ; rien d'autre.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock, PoisonError};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

use crate::base::modele::*;
use crate::base::{noter, Base, Code, Erreur, Resultat};

/// La base s'ouvre à la première demande, hors du fil de la fenêtre. Si l'ouverture échoue, la demande
/// rend l'erreur et la suivante réessaie : l'autre fenêtre a pu être fermée entre-temps.
#[derive(Default)]
pub struct Etat {
    dossier: OnceLock<Option<PathBuf>>,
    base: Mutex<Option<Base>>,
}

impl Etat {
    /// À appeler une fois au démarrage ; une demande arrivée plus tôt attend. `None` : emplacement introuvable.
    pub fn placer(&self, dossier: Option<PathBuf>) {
        self.dossier.get_or_init(|| dossier);
    }

    pub(crate) fn avec<T>(
        &self,
        commande: &str,
        f: impl FnOnce(&mut Base) -> Resultat<T>,
    ) -> Resultat<T> {
        self.agir(commande, |base, dossier| {
            f(match base {
                Some(base) => base,
                vide => vide.insert(Base::ouvrir(dossier)?),
            })
        })
    }

    pub(crate) fn agir<T>(
        &self,
        commande: &str,
        f: impl FnOnce(&mut Option<Base>, &Path) -> Resultat<T>,
    ) -> Resultat<T> {
        // Une panique passée n'a rien laissé à moitié : la base annule ce qui n'est pas terminé.
        let mut garde = self.base.lock().unwrap_or_else(PoisonError::into_inner);
        let dossier = self.dossier()?;
        signaler(dossier, commande, f(&mut garde, dossier))
    }

    pub(crate) fn dossier(&self) -> Resultat<&Path> {
        self.dossier
            .wait()
            .as_deref()
            .ok_or_else(|| Erreur::autre("dossier de données inconnu"))
    }

    /// Fermeture propre : tout revient dans un seul fichier.
    pub fn fermer(&self) {
        self.base
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take();
    }
}

/// Garde la trace d'un échec dans le journal technique.
pub(crate) fn signaler<T>(dossier: &Path, commande: &str, r: Resultat<T>) -> Resultat<T> {
    if let Err(e) = &r {
        // Ces deux-là font partie de l'usage normal.
        if !matches!(e.code, Code::Introuvable | Code::PhotoRefusee) {
            noter(dossier, &format!("{commande} : {:?}, {}", e.code, e.cause));
        }
    }
    r
}

#[tauri::command(async)]
pub fn lire_dossier(etat: State<'_, Etat>) -> Resultat<Dossier> {
    etat.avec("lire_dossier", |b| b.lire_dossier())
}

/// Seulement si la base a disparu : la base elle-même le vérifie.
#[tauri::command(async)]
pub fn repartir_de_zero(etat: State<'_, Etat>) -> Resultat<()> {
    etat.agir("repartir_de_zero", |base, dossier| {
        if base.is_some() {
            return Err(Erreur::toujours_la());
        }
        *base = Some(Base::repartir_de_zero(dossier)?);
        Ok(())
    })
}

#[tauri::command(async)]
pub fn ecrire_identite(etat: State<'_, Etat>, identite: Identite) -> Resultat<()> {
    etat.avec("ecrire_identite", |b| b.ecrire_identite(&identite))
}

#[tauri::command(async)]
pub fn ecrire_reglages(etat: State<'_, Etat>, reglages: Reglages) -> Resultat<()> {
    etat.avec("ecrire_reglages", |b| b.ecrire_reglages(&reglages))
}

#[tauri::command(async)]
pub fn ecrire_employeur(etat: State<'_, Etat>, employeur: Employeur) -> Resultat<()> {
    etat.avec("ecrire_employeur", |b| b.ecrire_employeur(&employeur))
}

#[tauri::command(async)]
pub fn ecrire_modules(etat: State<'_, Etat>, modules: Vec<ModuleRegle>) -> Resultat<()> {
    etat.avec("ecrire_modules", |b| b.ecrire_modules(&modules))
}

#[tauri::command(async)]
pub fn ecrire_donnee_module(etat: State<'_, Etat>, donnee: DonneeModule) -> Resultat<()> {
    etat.avec("ecrire_donnee_module", |b| b.ecrire_donnee_module(&donnee))
}

#[tauri::command(async)]
pub fn ecrire_smic_ajoutes(etat: State<'_, Etat>, liste: Vec<SmicAjoute>) -> Resultat<()> {
    etat.avec("ecrire_smic_ajoutes", |b| b.ecrire_smic_ajoutes(&liste))
}

#[tauri::command(async)]
pub fn ecrire_ensemble(etat: State<'_, Etat>, ensemble: Ensemble) -> Resultat<()> {
    etat.avec("ecrire_ensemble", |b| b.ecrire_ensemble(&ensemble))
}

#[tauri::command(async)]
pub fn remplacer_dossier(etat: State<'_, Etat>, dossier: Dossier) -> Resultat<()> {
    etat.avec("remplacer_dossier", |b| b.remplacer_dossier(&dossier))
}

/// Le corps de la demande est la photo elle-même ; ce qui la désigne est dans l'en-tête « x-photo ».
#[tauri::command(async)]
pub fn ecrire_photo(etat: State<'_, Etat>, demande: Request<'_>) -> Resultat<InfoPhoto> {
    let reference = demande
        .headers()
        .get("x-photo")
        .ok_or_else(|| Erreur::refusee("en-tête absent"))?;
    let reference: ReferencePhoto = serde_json::from_slice(reference.as_bytes())
        .map_err(|_| Erreur::refusee("en-tête illisible"))?;
    let secours: Vec<u8>;
    let contenu = match demande.body() {
        InvokeBody::Raw(octets) => octets,
        // Voie de secours de Tauri quand la page ne peut pas envoyer d'octets bruts.
        InvokeBody::Json(v) => {
            secours = serde_json::from_value(v.clone())
                .map_err(|_| Erreur::refusee("photo illisible"))?;
            &secours
        }
    };
    etat.avec("ecrire_photo", |b| b.ecrire_photo(reference, contenu))
}

#[tauri::command(async)]
pub fn lire_photo(
    etat: State<'_, Etat>,
    annee: NumeroAnnee,
    mois: NumeroMois,
    face: Face,
) -> Resultat<Response> {
    etat.avec("lire_photo", |b| b.lire_photo(annee, mois, face))
        .map(Response::new)
}

#[tauri::command(async)]
pub fn supprimer_photo(
    etat: State<'_, Etat>,
    annee: NumeroAnnee,
    mois: NumeroMois,
    face: Face,
) -> Resultat<()> {
    etat.avec("supprimer_photo", |b| b.supprimer_photo(annee, mois, face))
}

#[tauri::command(async)]
pub fn lister_photos(etat: State<'_, Etat>) -> Resultat<Vec<InfoPhoto>> {
    etat.avec("lister_photos", |b| b.lister_photos())
}

#[tauri::command(async)]
pub fn lire_base_reprise(etat: State<'_, Etat>) -> Resultat<Option<serde_json::Value>> {
    etat.avec("lire_base_reprise", |b| b.lire_base_reprise())
}

#[tauri::command(async)]
pub fn enregistrer_reprise(
    etat: State<'_, Etat>,
    dossier: Dossier,
    base: Option<Dossier>,
    photos: Vec<PhotoReprise>,
) -> Resultat<()> {
    etat.avec("enregistrer_reprise", |b| {
        b.enregistrer_reprise(&dossier, base.as_ref(), &photos)
    })
}

#[tauri::command(async)]
pub fn lire_photos_reprises(etat: State<'_, Etat>) -> Resultat<Vec<PhotoReprise>> {
    etat.avec("lire_photos_reprises", |b| b.lire_photos_reprises())
}
