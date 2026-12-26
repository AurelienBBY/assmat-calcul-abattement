//! Ce que la fenêtre peut demander. Chaque commande reçoit des données déjà contrôlées par leur type,
//! appelle la base et rend sa réponse ; rien d'autre.

use std::path::PathBuf;
use std::sync::{Mutex, OnceLock, PoisonError};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

use crate::base::modele::*;
use crate::base::{Base, Erreur, Resultat};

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

    fn avec<T>(&self, f: impl FnOnce(&mut Base) -> Resultat<T>) -> Resultat<T> {
        // Une panique passée n'a rien laissé à moitié : la base annule ce qui n'est pas terminé.
        let mut garde = self.base.lock().unwrap_or_else(PoisonError::into_inner);
        let base = match &mut *garde {
            Some(base) => base,
            vide => {
                let dossier = self.dossier.wait().as_ref().ok_or_else(|| Erreur::autre("dossier de données inconnu"))?;
                vide.insert(Base::ouvrir(dossier)?)
            }
        };
        f(base)
    }

    /// Fermeture propre : tout revient dans un seul fichier.
    pub fn fermer(&self) {
        self.base.lock().unwrap_or_else(PoisonError::into_inner).take();
    }
}

#[tauri::command(async)]
pub fn lire_dossier(etat: State<'_, Etat>) -> Resultat<Dossier> {
    etat.avec(|b| b.lire_dossier())
}

#[tauri::command(async)]
pub fn ecrire_identite(etat: State<'_, Etat>, identite: Identite) -> Resultat<()> {
    etat.avec(|b| b.ecrire_identite(&identite))
}

#[tauri::command(async)]
pub fn ecrire_reglages(etat: State<'_, Etat>, reglages: Reglages) -> Resultat<()> {
    etat.avec(|b| b.ecrire_reglages(&reglages))
}

#[tauri::command(async)]
pub fn ecrire_smic_ajoutes(etat: State<'_, Etat>, liste: Vec<SmicAjoute>) -> Resultat<()> {
    etat.avec(|b| b.ecrire_smic_ajoutes(&liste))
}

#[tauri::command(async)]
pub fn ecrire_ensemble(etat: State<'_, Etat>, ensemble: Ensemble) -> Resultat<()> {
    etat.avec(|b| b.ecrire_ensemble(&ensemble))
}

#[tauri::command(async)]
pub fn remplacer_dossier(etat: State<'_, Etat>, dossier: Dossier) -> Resultat<()> {
    etat.avec(|b| b.remplacer_dossier(&dossier))
}

/// Le corps de la demande est la photo elle-même ; ce qui la désigne est dans l'en-tête « x-photo ».
#[tauri::command(async)]
pub fn ecrire_photo(etat: State<'_, Etat>, demande: Request<'_>) -> Resultat<InfoPhoto> {
    let reference = demande.headers().get("x-photo").ok_or_else(|| Erreur::refusee("en-tête absent"))?;
    let reference: ReferencePhoto = serde_json::from_slice(reference.as_bytes()).map_err(Erreur::refusee)?;
    let secours: Vec<u8>;
    let contenu = match demande.body() {
        InvokeBody::Raw(octets) => octets,
        // Voie de secours de Tauri quand la page ne peut pas envoyer d'octets bruts.
        InvokeBody::Json(v) => {
            secours = serde_json::from_value(v.clone()).map_err(Erreur::refusee)?;
            &secours
        }
    };
    etat.avec(|b| b.ecrire_photo(reference, contenu))
}

#[tauri::command(async)]
pub fn lire_photo(etat: State<'_, Etat>, annee: NumeroAnnee, mois: NumeroMois, face: Face) -> Resultat<Response> {
    etat.avec(|b| b.lire_photo(annee, mois, face)).map(Response::new)
}

#[tauri::command(async)]
pub fn supprimer_photo(etat: State<'_, Etat>, annee: NumeroAnnee, mois: NumeroMois, face: Face) -> Resultat<()> {
    etat.avec(|b| b.supprimer_photo(annee, mois, face))
}

#[tauri::command(async)]
pub fn lister_photos(etat: State<'_, Etat>) -> Resultat<Vec<InfoPhoto>> {
    etat.avec(|b| b.lister_photos())
}
