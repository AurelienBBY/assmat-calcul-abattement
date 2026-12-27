//! Date de la dernière copie faite sur cet ordinateur. À côté de la base, et non dedans : une copie restaurée n'y
//! change rien.

use std::fs;
use std::path::Path;

use super::ouverture::insister;
use super::{CopieFaite, Resultat};

const DERNIERE: &str = "copies.json";

pub fn derniere_copie(dossier: &Path) -> Option<CopieFaite> {
    fs::read(dossier.join(DERNIERE))
        .ok()
        .and_then(|t| serde_json::from_slice(&t).ok())
}

pub fn noter_copie(dossier: &Path, faite: &CopieFaite) -> Resultat<()> {
    let partiel = dossier.join("copies.partiel");
    fs::write(&partiel, serde_json::to_vec(faite).unwrap_or_default())?;
    insister(|| fs::rename(&partiel, dossier.join(DERNIERE)))?;
    Ok(())
}
