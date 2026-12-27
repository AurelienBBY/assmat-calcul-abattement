//! Ce que cet ordinateur sait des copies : la dernière faite, et le contenu de celles qu'il a faites ou ouvertes.
//! À côté de la base, et non dedans : une copie restaurée n'y change rien. Perdu, ce fichier fait seulement garder
//! plus d'états d'avant restauration.

use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::ouverture::insister;
use super::{CopieFaite, Resultat};

pub(super) const SUIVI: &str = "copies.json";
const CONNUES_MAX: usize = 500;

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Suivi {
    pub derniere: Option<CopieFaite>,
    pub(super) connues: Vec<String>,
}

impl Suivi {
    pub fn lire(dossier: &Path) -> Self {
        fs::read(dossier.join(SUIVI)).ok().and_then(|t| serde_json::from_slice(&t).ok()).unwrap_or_default()
    }

    /// `faite` : une nouvelle copie ; sans elle, une copie ouverte ici.
    pub fn noter(dossier: &Path, contenu: &str, faite: Option<&CopieFaite>) -> Resultat<()> {
        let mut s = Self::lire(dossier);
        s.connues.retain(|c| c != contenu);
        s.connues.push(contenu.to_owned());
        let trop = s.connues.len().saturating_sub(CONNUES_MAX);
        s.connues.drain(..trop);
        if let Some(f) = faite {
            s.derniere = Some(f.clone());
        }
        let partiel = dossier.join("copies.partiel");
        fs::write(&partiel, serde_json::to_vec(&s).unwrap_or_default())?;
        insister(|| fs::rename(&partiel, dossier.join(SUIVI)))?;
        Ok(())
    }
}
