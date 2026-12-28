//! Bases écrites par les versions déjà données : gardées telles quelles, elles doivent toujours s'ouvrir.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::path::Path;

use abassmat_lib::base::modele::*;
use abassmat_lib::base::{Base, Erreur, FICHIER, MONTEES};
use rusqlite::Connection;
use serde::Deserialize;
use serde_json::Value;

const VERSION_2: &[u8] = include_bytes!("jeux/version-2.sqlite");
const VERSION_3: &[u8] = include_bytes!("jeux/version-3.sqlite");

#[derive(Deserialize)]
struct Contenu<D> {
    dossier: D,
    base_reprise: Value,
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
fn version(fichier: &Path) -> i64 {
    ouvrir(fichier)
        .pragma_query_value(None, "user_version", |l| l.get(0))
        .unwrap()
}

/// Échoue dès qu'une montée déjà donnée ne donne plus la structure de sa version : ajouter une montée, ne pas la changer.
#[test]
fn structures_gelees() {
    for (n, octets) in [(2, VERSION_2), (3, VERSION_3)] {
        let t = tempfile::tempdir().unwrap();
        let fichier = t.path().join(FICHIER);
        fs::write(&fichier, octets).unwrap();
        assert_eq!(version(&fichier), n as i64);
        let neuve = Connection::open_in_memory().unwrap();
        for m in &MONTEES[..n] {
            neuve.execute_batch(m).unwrap();
        }
        assert_eq!(
            structure(&ouvrir(&fichier)),
            structure(&neuve),
            "version {n}"
        );
    }
}

#[test]
fn vraie_base_de_la_version_2() {
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join(FICHIER), VERSION_2).unwrap();
    // Calculé par src/core/versions.ts : la montée de la base et celle des dossiers font la même chose.
    let attendu: Dossier =
        serde_json::from_str(include_str!("jeux/version-2-montee.json")).unwrap();
    let origine: Contenu<Value> =
        serde_json::from_str(include_str!("jeux/version-2.json")).unwrap();
    assert!(attendu.annees.iter().any(|a| a.forfait_repas.is_some()));
    assert!(!attendu.modules.is_empty() && attendu.reglages.vue_saisie.as_str() == "jour");
    for _ in 0..2 {
        let b = Base::ouvrir(t.path()).unwrap();
        assert_eq!(b.lire_dossier().unwrap(), attendu);
        // La base de reprise reste dans sa forme d'origine : ce sont les écrans qui la lisent.
        assert_eq!(origine.base_reprise["version"], 1);
        assert_eq!(
            b.lire_base_reprise().unwrap().unwrap(),
            origine.base_reprise
        );
        assert_eq!(b.lire_photos_reprises().unwrap(), origine.photos_reprises);
        assert_eq!(
            b.lire_photo(2025.try_into().unwrap(), 1.try_into().unwrap(), Face::Recto)
                .unwrap(),
            b"\xff\xd8\xffphoto de la version 2"
        );
    }
    // Une nouvelle reprise sans base garde l'ancienne, au même octet près.
    let mut b = Base::ouvrir(t.path()).unwrap();
    b.enregistrer_reprise(&attendu, None, &[]).unwrap();
    assert_eq!(
        b.lire_base_reprise().unwrap().unwrap(),
        origine.base_reprise
    );
}

#[test]
fn vraie_base_de_la_version_3() {
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join(FICHIER), VERSION_3).unwrap();
    let attendu: Contenu<Dossier> =
        serde_json::from_str(include_str!("jeux/version-3.json")).unwrap();
    let b = Base::ouvrir(t.path()).unwrap();
    assert_eq!(b.lire_dossier().unwrap(), attendu.dossier);
    assert_eq!(
        b.lire_base_reprise().unwrap().unwrap(),
        attendu.base_reprise
    );
    assert_eq!(b.lire_photos_reprises().unwrap(), attendu.photos_reprises);
}

/// Base vide d'une version ancienne : départ normal, comme une base neuve ; l'affichage choisi reste.
/// Un seul enfant, ou un seul mois, suffit pour garder tout ce qui était visible.
#[test]
fn base_ancienne_vide_ou_presque() {
    let monter = |n: usize, sql: &str| -> Dossier {
        let t = tempfile::tempdir().unwrap();
        let cx = ouvrir(&t.path().join(FICHIER));
        for m in &MONTEES[..n] {
            cx.execute_batch(m).unwrap();
        }
        cx.pragma_update(None, "user_version", n as i64).unwrap();
        cx.execute_batch(sql).unwrap();
        drop(cx);
        Base::ouvrir(t.path()).unwrap().lire_dossier().unwrap()
    };
    let t = tempfile::tempdir().unwrap();
    let neuf = Base::ouvrir(t.path()).unwrap().lire_dossier().unwrap();
    assert_eq!(neuf.reglages.vue_saisie.as_str(), "tableau");
    assert!(neuf.modules.is_empty() && neuf.fiche_employeur.type_.is_none());
    for n in [1, 2] {
        assert_eq!(monter(n, ""), neuf, "version {n}");
        let mut grand = neuf.clone();
        grand.reglages.taille_texte = TailleTexte::Grande;
        grand.reglages.animations = false;
        assert_eq!(
            monter(
                n,
                "UPDATE reglages SET taille_texte = 'grande', animations = 0, vue_saisie = 'jour'"
            ),
            grand
        );
        for sql in [
            "INSERT INTO enfant (id, rang, prenom, modifie_le) VALUES ('e', 0, 'Eli', 'x')",
            "INSERT INTO mois (annee, mois, rang, presences_validees, cloture, modifie_le) VALUES (2026, 1, 0, 0, 0, 'x')",
        ] {
            let d = monter(n, sql);
            assert_eq!(d.modules.len(), 6, "{sql}");
            assert_eq!(d.fiche_employeur.fiche.unwrap().as_str(), "ccas-grenoble");
            assert_eq!(d.reglages.vue_saisie.as_str(), "semaine");
            assert_eq!((d.reglages.declarant.valeur(), d.reglages.enfants_max.map(|n| n.valeur())), (1, Some(4)));
        }
        // Une année déjà déclarée l'a été pour un organisme : sa case ne changera plus.
        let d = monter(n, "INSERT INTO annee (annee, rang, declaree, regle_smic, modifie_le) VALUES (2024, 0, 1, 'jour', 'x'), (2025, 1, 0, 'jour', 'x')");
        assert_eq!(
            d.annees
                .iter()
                .map(|a| a.employeur_declare)
                .collect::<Vec<_>>(),
            [Some(TypeEmployeur::Collectivite), None]
        );
    }
}

/// Un état mis de côté par une version plus ancienne se résume et se remet ; son fichier n'est pas changé avant.
#[test]
fn etat_garde_par_une_version_ancienne() -> Result<(), Erreur> {
    let t = tempfile::tempdir().unwrap();
    let garde = t.path().join("donnees-avant-restauration-000007.sqlite");
    let mut b = Some(Base::ouvrir(t.path())?);
    fs::write(&garde, VERSION_2).unwrap();
    let etats = Base::etats_gardes(b.as_ref(), t.path())?;
    let r = etats[0].resume.clone().expect("lisible");
    let attendu: Dossier =
        serde_json::from_str(include_str!("jeux/version-2-montee.json")).unwrap();
    assert_eq!(
        (r.prenom.as_str(), r.annees, r.photos),
        (attendu.prenom.as_str(), vec![2025], 1)
    );
    assert_eq!(fs::read(&garde).unwrap(), VERSION_2);
    let travail = t.path().join("travail");
    fs::create_dir(&travail).unwrap();
    Base::remettre_etat(&mut b, t.path(), &travail, "7")?;
    assert_eq!(b.unwrap().lire_dossier()?, attendu);
    Ok(())
}

/// À lancer une seule fois, quand une version est donnée : `cargo test fabriquer -- --ignored`.
#[test]
#[ignore = "écrit jeux/version-3.sqlite"]
fn fabriquer_la_version_3() {
    let t = tempfile::tempdir().unwrap();
    let c: Contenu<Dossier> = serde_json::from_str(include_str!("jeux/version-3.json")).unwrap();
    // Base passée par une vraie montée depuis la version 2 : elle porte une base de reprise de ce temps-là.
    fs::write(t.path().join(FICHIER), VERSION_2).unwrap();
    let mut b = Base::ouvrir(t.path()).unwrap();
    b.enregistrer_reprise(&c.dossier, None, &c.photos_reprises)
        .unwrap();
    drop(b);
    assert_eq!(MONTEES.len(), 3);
    fs::copy(
        t.path().join(FICHIER),
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/jeux/version-3.sqlite"),
    )
    .unwrap();
}
