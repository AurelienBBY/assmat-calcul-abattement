//! Bases écrites par les versions déjà données : gardées telles quelles, elles doivent toujours s'ouvrir.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::path::Path;

use abassmat_lib::base::modele::*;
use abassmat_lib::base::{Base, FICHIER, MONTEES};
use rusqlite::Connection;
use serde::Deserialize;

const VERSION_2: &[u8] = include_bytes!("jeux/version-2.sqlite");

#[derive(Deserialize)]
struct Contenu {
    dossier: Dossier,
    base_reprise: Dossier,
    photos_reprises: Vec<PhotoReprise>,
}

/// Ce que SQLite garde de chaque table et de chaque index.
fn structure(cx: &Connection) -> Vec<(String, String, String, Option<String>)> {
    cx.prepare("SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name")
        .unwrap()
        .query_map([], |l| Ok((l.get(0)?, l.get(1)?, l.get(2)?, l.get(3)?)))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap()
}
fn ouvrir(fichier: &Path) -> Connection {
    Connection::open(fichier).unwrap()
}

/// Échoue dès que 001.sql ou 002.sql ne donne plus la structure de la version 2 : ajouter une montée, ne pas les changer.
#[test]
fn structure_de_la_version_2_gelee() {
    let t = tempfile::tempdir().unwrap();
    let fichier = t.path().join(FICHIER);
    fs::write(&fichier, VERSION_2).unwrap();
    let vieille = ouvrir(&fichier);
    assert_eq!(
        vieille
            .pragma_query_value(None, "user_version", |l| l.get::<_, i64>(0))
            .unwrap(),
        2
    );
    let neuve = Connection::open_in_memory().unwrap();
    for m in &MONTEES[..2] {
        neuve.execute_batch(m).unwrap();
    }
    assert_eq!(structure(&vieille), structure(&neuve));
}

#[test]
fn vraie_base_de_la_version_2() {
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join(FICHIER), VERSION_2).unwrap();
    let attendu: Contenu = serde_json::from_str(include_str!("jeux/version-2.json")).unwrap();
    assert!(attendu
        .dossier
        .annees
        .iter()
        .any(|a| a.forfait_repas.is_some()));
    for _ in 0..2 {
        let b = Base::ouvrir(t.path()).unwrap();
        assert_eq!(b.lire_dossier().unwrap(), attendu.dossier);
        assert_eq!(
            b.lire_base_reprise().unwrap().unwrap(),
            attendu.base_reprise
        );
        assert_eq!(b.lire_photos_reprises().unwrap(), attendu.photos_reprises);
        assert_eq!(
            b.lire_photo(2025.try_into().unwrap(), 1.try_into().unwrap(), Face::Recto)
                .unwrap(),
            b"\xff\xd8\xffphoto de la version 2"
        );
    }
}
