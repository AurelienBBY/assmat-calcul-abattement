//! Pannes, refus et montées de version, directement sur la base.
#![allow(clippy::unwrap_used)]

mod commun;

use std::fs;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use abassmat_lib::base::modele::*;
use abassmat_lib::base::{insister, Base, Code, Erreur, Resultat, FICHIER, MONTEES, PHOTO_MAX};
use commun::pareil;
use rusqlite::Connection;
use serde_json::{json, Value};

fn gros_dossier() -> Dossier {
    serde_json::from_str(include_str!("jeux/gros-dossier.json")).unwrap()
}

/// Un autre essai qui lance un programme à cet instant lui prête le verrou un court moment : seul ce refus-là fait patienter.
fn ouvrir(dossier: &Path) -> Base {
    ouvrir_apres_arret(dossier).unwrap()
}
fn code<T>(r: Resultat<T>) -> Code {
    let e = r.err().expect("une erreur était attendue");
    for interdit in ["/", "\\", "SQL", "sqlite", ".rs"] {
        assert!(
            !e.message.contains(interdit),
            "message non affichable : {}",
            e.message
        );
    }
    e.code
}
fn cle(annee: i64, mois: i64, face: Face) -> ReferencePhoto {
    ReferencePhoto {
        annee: annee.try_into().unwrap(),
        mois: mois.try_into().unwrap(),
        face,
        modifie_le: "2026-12-26T08:00:00.000Z".to_owned().try_into().unwrap(),
    }
}
/// Octets variés : une troncature ou un mélange se verrait.
fn photo(octets: usize) -> Vec<u8> {
    let mut x = 12345u32;
    let suite = std::iter::repeat_with(move || {
        x = x.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        x.to_be_bytes()[0]
    });
    b"\xff\xd8\xff"
        .iter()
        .copied()
        .chain(suite)
        .take(octets)
        .collect()
}
fn lire_photo(b: &Base) -> Vec<u8> {
    b.lire_photo(2026.try_into().unwrap(), 1.try_into().unwrap(), Face::Recto)
        .unwrap()
}
/// Le même dossier, presque tout changé.
fn autre_dossier(d: &Dossier) -> Dossier {
    let mut v = serde_json::to_value(d).unwrap();
    v["prenom"] = json!("Autre");
    v["employeur"] = json!("Autre");
    for m in v["mois"].as_array_mut().unwrap() {
        m["netImposable"] = json!(123_456);
        for j in m["jours"].as_array_mut().unwrap() {
            j["reunions"] = json!([{ "arrivee": 1, "depart": 2 }]);
        }
    }
    serde_json::from_value(v).unwrap()
}
fn fichiers(dossier: &Path) -> Vec<(String, Vec<u8>)> {
    let mut l: Vec<_> = fs::read_dir(dossier)
        .unwrap()
        .map(|f| f.unwrap())
        .map(|f| {
            (
                f.file_name().into_string().unwrap(),
                fs::read(f.path()).unwrap(),
            )
        })
        // À côté de la base, lire peut créer un index provisoire (« -shm ») et un journal vide : sans contenu à protéger.
        .filter(|(nom, contenu)| {
            !["donnees.verrou", "donnees.temoin"].contains(&nom.as_str())
                && !nom.ends_with("-shm")
                && !(nom.ends_with("-wal") && contenu.is_empty())
        })
        .collect();
    l.sort();
    l
}

#[test]
fn gros_dossier_identique_apres_fermeture() {
    let t = tempfile::tempdir().unwrap();
    let d = gros_dossier();
    let p = photo(PHOTO_MAX);
    {
        let mut b = ouvrir(t.path());
        b.remplacer_dossier(&d).unwrap();
        assert_eq!(
            b.ecrire_photo(cle(2026, 1, Face::Recto), &p)
                .unwrap()
                .octets,
            12 * 1024 * 1024
        );
        assert_eq!(b.lire_dossier().unwrap(), d);
    }
    let b = ouvrir(t.path());
    let lu = b.lire_dossier().unwrap();
    assert_eq!(lu, d);
    let origine: Value = serde_json::from_str(include_str!("jeux/gros-dossier.json")).unwrap();
    assert!(pareil(&serde_json::to_value(lu).unwrap(), &origine));
    assert!(lire_photo(&b) == p);
}

#[test]
fn reglages_de_surete_en_place() {
    let t = tempfile::tempdir().unwrap();
    let mut b = ouvrir(t.path());
    b.ecrire_identite(&Identite {
        prenom: texte("A"),
        nom: texte(""),
        employeur: texte(""),
    })
    .unwrap();
    assert!(t.path().join("donnees.sqlite-wal").exists(), "journal WAL");
    drop(b);
    assert_eq!(
        fichiers(t.path()).len(),
        1,
        "fermé, tout tient dans un seul fichier"
    );
    let cx = Connection::open(t.path().join(FICHIER)).unwrap();
    assert_eq!(
        cx.pragma_query_value(None, "user_version", |l| l.get::<_, i64>(0))
            .unwrap(),
        3
    );
    // La base se défend aussi seule, si un autre programme l'ouvre un jour.
    for sql in [
        "INSERT INTO smic_ajoute VALUES (0, '2026-02-30', 1000)",
        "INSERT INTO mois VALUES (2026, 13, 0, NULL, NULL, 0, 0, 'x', NULL)",
        "INSERT INTO mois VALUES (2026, 1, 0, -1, NULL, 0, 0, 'x', NULL)",
        "INSERT INTO mois VALUES (2026, 1, 0, 'mille', NULL, 0, 0, 'x', NULL)",
        "INSERT INTO assistante (id, prenom, nom, employeur) VALUES (2, '', '', '')",
        "UPDATE assistante SET employeur_type = 'mairie'",
        "UPDATE reglages SET declarant = 3",
        "UPDATE reglages SET enfants_max = 0",
        "INSERT INTO module VALUES ('m', 0, 1, 'pas du json')",
        "INSERT INTO module_donnee VALUES ('m', 'c', 0, 'null', 'x')",
    ] {
        assert!(cx.execute(sql, []).is_err(), "{sql}");
    }
}
fn texte(t: &str) -> Libelle {
    t.to_owned().try_into().unwrap()
}

#[test]
fn constantes_egales_a_celles_des_ecrans() {
    let lire = |f: &str| {
        fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(f)).unwrap()
    };
    assert!(lire("src/core/modele.ts").contains(&format!("VERSION_DONNEES = {VERSION_DONNEES};")));
    let contrat = lire("src/stockage/contrat.ts");
    assert!(
        contrat.contains("json: 100_000, jsonNiveaux: 50")
            && contrat.contains("enfantsMax: [1, 12]")
    );
    assert!(contrat.contains("PHOTO_MAX = 12 * 1024 * 1024;"));
    assert_eq!(PHOTO_MAX, 12 * 1024 * 1024);
}

#[test]
fn donnee_invalide_refusee_a_la_reception() {
    let origine = serde_json::to_value(gros_dossier()).unwrap();
    let mois = json!({ "annee": 2026, "mois": 2, "netImposable": null, "indemnites": 0, "presencesValidees": false, "semainesRelues": [], "cloture": false,
        "jours": [{ "date": "2026-02-02", "sansAccueil": null, "confirme": false, "reunions": [], "presences": [
            { "qui": { "type": "relais", "prenom": "", "ancienId": null }, "absent": false, "creneaux": [{ "arrivee": 0, "depart": 1439 }] },
            { "qui": { "type": "enfant", "enfant": "e" }, "absent": true, "motif": "malade" }] }],
        "modifieLe": "x", "supprimeLe": null });
    serde_json::from_value::<Mois>(mois.clone()).unwrap();
    for (chemin, valeur) in [
        ("/annee", json!(1999)),
        ("/mois", json!(0)),
        ("/mois", json!(13)),
        ("/netImposable", json!(-1)),
        ("/netImposable", json!(10.5)),
        ("/netImposable", json!("10")),
        ("/netImposable", json!(1e18)),
        ("/semainesRelues", json!(null)),
        ("/semainesRelues", json!(["2026-02-29"])),
        ("/cloture", json!(1)),
        ("/modifieLe", json!("")),
        ("/jours/0/date", json!("2026-2-2")),
        ("/jours/0/date", json!("2026-02-é")),
        ("/jours/0/sansAccueil", json!("vacances")),
        ("/jours/0/presences/0/creneaux/0/arrivee", json!(1440)),
        ("/jours/0/presences/0/creneaux/0/arrivee", json!(-1)),
        ("/jours/0/presences/0/creneaux/0", json!({ "arrivee": 1 })),
        ("/jours/0/presences/0/creneaux", json!(null)),
        ("/jours/0/presences/0/absent", json!(true)),
        ("/jours/0/presences/1/motif", json!(null)),
        ("/jours/0/presences/1/qui/type", json!("voisin")),
        (
            "/jours/0/presences/1/qui",
            json!({ "type": "enfant", "enfant": "e", "prenom": "x" }),
        ),
        ("/jours/0/presences/1/qui/enfant", json!("")),
    ] {
        let mut m = mois.clone();
        *m.pointer_mut(chemin).unwrap() = valeur.clone();
        assert!(
            serde_json::from_value::<Mois>(m).is_err(),
            "{chemin} = {valeur}"
        );
    }
    // Champ inconnu ou champ absent : refusés aussi, à tous les étages.
    for chemin in [
        "",
        "/reglages",
        "/ficheEmployeur",
        "/modules/0",
        "/donneesModules/0",
        "/enfants/0",
        "/annees/0",
        "/mois/0",
    ] {
        let mut d = origine.clone();
        d.pointer_mut(chemin).unwrap()["nouveau"] = json!(1);
        assert!(
            serde_json::from_value::<Dossier>(d).is_err(),
            "champ en trop : {chemin}"
        );
        for champ in origine.pointer(chemin).unwrap().as_object().unwrap().keys() {
            let mut d = origine.clone();
            d.pointer_mut(chemin)
                .unwrap()
                .as_object_mut()
                .unwrap()
                .remove(champ);
            assert!(
                serde_json::from_value::<Dossier>(d).is_err(),
                "champ absent : {chemin}/{champ}"
            );
        }
    }
}

#[test]
fn ecriture_refusee_en_bloc() {
    let t = tempfile::tempdir().unwrap();
    let mut b = ouvrir(t.path());
    let d = gros_dossier();
    b.remplacer_dossier(&d).unwrap();
    let change = autre_dossier(&d);
    let avec_jours = change.mois.iter().position(|m| m.jours.len() > 1).unwrap();
    let dernier = change
        .mois
        .iter()
        .rposition(|m| m.jours.iter().any(|j| !j.presences.is_empty()))
        .unwrap();

    let mut inconnu = change.clone();
    let presence = inconnu.mois[dernier]
        .jours
        .iter_mut()
        .find_map(|j| j.presences.last_mut())
        .unwrap();
    presence.qui = QuiEstLa::Enfant {
        enfant: "personne".to_owned().try_into().unwrap(),
    };
    let mut jour_double = change.clone();
    let jour = jour_double.mois[avec_jours].jours[0].clone();
    jour_double.mois[avec_jours].jours.push(jour);
    let mut mauvais_mois = change.clone();
    mauvais_mois.mois[avec_jours].jours[0].date = "2010-01-01".to_owned().try_into().unwrap();
    let mut enfant_double = change.clone();
    enfant_double.enfants.push(change.enfants[0].clone());
    let mut mois_double = change.clone();
    mois_double.mois.push(change.mois[0].clone());
    let mut ancienne = change.clone();
    ancienne.version = 0;

    for (nom, faux) in [
        ("enfant inconnu", &inconnu),
        ("jour en double", &jour_double),
        ("jour hors du mois", &mauvais_mois),
    ] {
        assert_eq!(code(b.remplacer_dossier(faux)), Code::Autre, "{nom}");
        assert_eq!(b.lire_dossier().unwrap(), d, "{nom}");
        let ensemble = Ensemble {
            enfants: faux.enfants.clone(),
            mois: faux.mois.clone(),
            ..Ensemble::default()
        };
        assert_eq!(code(b.ecrire_ensemble(&ensemble)), Code::Autre, "{nom}");
        assert_eq!(b.lire_dossier().unwrap(), d, "{nom}");
    }
    for faux in [&enfant_double, &mois_double, &ancienne] {
        assert_eq!(code(b.remplacer_dossier(faux)), Code::Autre);
    }
    let mut future = change.clone();
    future.version = VERSION_DONNEES + 1;
    assert_eq!(code(b.remplacer_dossier(&future)), Code::VersionRecente);
    assert_eq!(b.lire_dossier().unwrap(), d);
    b.remplacer_dossier(&change).unwrap();
    assert_eq!(b.lire_dossier().unwrap(), change);
}

#[test]
fn photos_refusees() {
    let t = tempfile::tempdir().unwrap();
    let mut b = ouvrir(t.path());
    let bonne = photo(1000);
    b.ecrire_photo(cle(2026, 1, Face::Recto), &bonne).unwrap();
    let trop = photo(PHOTO_MAX + 1);
    for mauvaise in [
        &b""[..],
        b"GIF89a",
        b"\xff\xd8",
        b"\x89PNG\r\n",
        b" \xff\xd8\xff",
        &trop,
    ] {
        assert_eq!(
            code(b.ecrire_photo(cle(2026, 1, Face::Recto), mauvaise)),
            Code::PhotoRefusee
        );
    }
    assert_eq!(lire_photo(&b), bonne);
    assert_eq!(
        code(b.lire_photo(2026.try_into().unwrap(), 1.try_into().unwrap(), Face::Verso)),
        Code::Introuvable
    );
}

#[test]
fn deuxieme_ouverture_refusee_puis_permise() {
    let t = tempfile::tempdir().unwrap();
    let b = ouvrir(t.path());
    assert_eq!(code(Base::ouvrir(t.path())), Code::DejaOuvert);
    drop(b);
    ouvrir(t.path());
}

#[test]
fn base_abimee_signalee_et_laissee_intacte() {
    let modele = tempfile::tempdir().unwrap();
    {
        let mut b = ouvrir(modele.path());
        b.remplacer_dossier(&gros_dossier()).unwrap();
        b.ecrire_photo(cle(2026, 1, Face::Recto), &photo(200_000))
            .unwrap();
    }
    let sain = fs::read(modele.path().join(FICHIER)).unwrap();
    let mut troue = sain.clone();
    let milieu = troue.len() / 4096 / 3 * 4096;
    troue[milieu..milieu + 4096].fill(0xa5);
    let mut sans_entete = sain.clone();
    sans_entete[..100].fill(0);
    let mut sans_version = sain.clone();
    sans_version[60..64].fill(0);
    for (nom, contenu) in [
        ("vide", vec![]),
        ("coupé à la moitié", sain[..sain.len() / 2].to_vec()),
        ("coupé en pleine page", sain[..sain.len() - 1000].to_vec()),
        ("quelques octets", sain[..50].to_vec()),
        ("page illisible", troue),
        ("en-tête effacé", sans_entete),
        ("sans version", sans_version),
        (
            "autre chose",
            b"Ceci n'est pas une base, mais un texte assez long pour en avoir l'air. ".repeat(100),
        ),
    ] {
        let t = tempfile::tempdir().unwrap();
        fs::write(t.path().join(FICHIER), &contenu).unwrap();
        for _ in 0..2 {
            let r = Base::ouvrir(t.path());
            assert!(r.is_err(), "{nom} : non détecté");
            assert_eq!(code(r), Code::FichierAbime, "{nom}");
        }
        assert!(
            fichiers(t.path()) == [(FICHIER.to_owned(), contenu)],
            "{nom} : fichier modifié"
        );
    }
}

#[test]
fn base_disparue_mais_journal_present() {
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join("donnees.sqlite-wal"), "reste d'une base").unwrap();
    disparue_puis_de_zero(t.path());
    assert!(fichiers(t.path())
        .iter()
        .any(|(nom, c)| nom.starts_with("donnees-journal-ecarte-") && c == b"reste d'une base"));
}

/// Rien n'est créé sans demande ; à la demande, une base neuve, et une seule fois.
fn disparue_puis_de_zero(dossier: &Path) {
    for _ in 0..2 {
        assert_eq!(code(Base::ouvrir(dossier)), Code::DonneesDisparues);
        assert!(!dossier.join(FICHIER).exists());
    }
    assert!(Base::repartir_de_zero(dossier)
        .unwrap()
        .lire_dossier()
        .unwrap()
        .mois
        .is_empty());
    assert_eq!(code(Base::repartir_de_zero(dossier)), Code::Autre);
    ouvrir(dossier);
}

#[test]
fn base_disparue_jamais_recreee_sans_demande() {
    let t = tempfile::tempdir().unwrap();
    assert_eq!(
        code(Base::repartir_de_zero(t.path())),
        Code::Autre,
        "jamais ouverte : rien n'a disparu"
    );
    assert!(!t.path().join(FICHIER).exists());
    let mut b = ouvrir(t.path());
    b.remplacer_dossier(&gros_dossier()).unwrap();
    assert_eq!(code(Base::repartir_de_zero(t.path())), Code::DejaOuvert);
    drop(b);
    assert_eq!(code(Base::repartir_de_zero(t.path())), Code::Autre);
    assert_eq!(ouvrir(t.path()).lire_dossier().unwrap(), gros_dossier());
    fs::remove_file(t.path().join(FICHIER)).unwrap();
    disparue_puis_de_zero(t.path());

    // Seule une copie de montée reste : elle suffit à le savoir, et n'est jamais perdue.
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join("donnees-avant-montee-v1.sqlite"), "copie").unwrap();
    disparue_puis_de_zero(t.path());
    assert!(fichiers(t.path())
        .iter()
        .any(|(nom, c)| nom.starts_with("donnees-perdues-") && c == b"copie"));
}

fn net(m: &Mois, centimes: i64) -> Mois {
    Mois {
        net_imposable: Some(centimes.try_into().unwrap()),
        ..m.clone()
    }
}

/// Une coupure laisse un journal, puis quelqu'un remet à la main une base prise à un autre moment.
#[test]
fn journal_jamais_melange_a_une_autre_base() {
    let t = tempfile::tempdir().unwrap();
    let d = gros_dossier();
    let mut versions = Vec::new();
    // Trois moments de la même base : après une première fermeture, une deuxième, et en cours de route.
    for n in 1..=2 {
        let mut b = ouvrir(t.path());
        b.remplacer_dossier(&d).unwrap();
        b.ecrire_ensemble(&Ensemble {
            mois: d.mois.iter().map(|m| net(m, n)).collect(),
            ..Ensemble::default()
        })
        .unwrap();
        let etat = b.lire_dossier().unwrap();
        drop(b);
        versions.push((fs::read(t.path().join(FICHIER)).unwrap(), etat));
    }
    let mut b = ouvrir(t.path());
    let etat = b.lire_dossier().unwrap();
    versions.push((fs::read(t.path().join(FICHIER)).unwrap(), etat));
    b.ecrire_photo(cle(2026, 1, Face::Recto), &photo(5_000_000))
        .unwrap(); // Fait verser le journal.
    b.ecrire_ensemble(&Ensemble {
        mois: vec![net(&d.mois[0], 888)],
        ..Ensemble::default()
    })
    .unwrap();
    let journal = fs::read(t.path().join("donnees.sqlite-wal")).unwrap();
    assert!(journal.len() > 4096);
    let base = fs::read(t.path().join(FICHIER)).unwrap();
    let attendu = b.lire_dossier().unwrap();

    for (n, (vieille, etat)) in versions.iter().enumerate() {
        let r = tempfile::tempdir().unwrap();
        fs::write(r.path().join(FICHIER), vieille).unwrap();
        fs::write(r.path().join("donnees.sqlite-wal"), &journal).unwrap();
        assert!(
            ouvrir(r.path()).lire_dossier().unwrap() == *etat,
            "base {n} mélangée"
        );
        assert!(fichiers(r.path())
            .iter()
            .any(|(nom, c)| nom.starts_with("donnees-journal-ecarte-") && *c == journal));
    }
    // Avec sa vraie base, le journal est repris.
    let r = tempfile::tempdir().unwrap();
    fs::write(r.path().join(FICHIER), &base).unwrap();
    fs::write(r.path().join("donnees.sqlite-wal"), &journal).unwrap();
    assert!(ouvrir(r.path()).lire_dossier().unwrap() == attendu);
}

#[test]
fn base_trop_courte_meme_avec_un_journal() {
    let t = tempfile::tempdir().unwrap();
    ouvrir(t.path())
        .ecrire_photo(cle(2026, 1, Face::Recto), &photo(400_000))
        .unwrap();
    let mut b = ouvrir(t.path());
    b.ecrire_identite(&Identite {
        prenom: texte("A"),
        nom: texte(""),
        employeur: texte(""),
    })
    .unwrap();
    let base = fs::read(t.path().join(FICHIER)).unwrap();
    let r = tempfile::tempdir().unwrap();
    fs::write(r.path().join(FICHIER), &base[..base.len() - 200_000]).unwrap();
    fs::copy(
        t.path().join("donnees.sqlite-wal"),
        r.path().join("donnees.sqlite-wal"),
    )
    .unwrap();
    for _ in 0..2 {
        assert_eq!(code(Base::ouvrir(r.path())), Code::FichierAbime);
    }
}

#[test]
fn photo_alteree_reconnue_sans_bloquer_le_reste() {
    let t = tempfile::tempdir().unwrap();
    let saine = photo(400_000);
    {
        let mut b = ouvrir(t.path());
        b.ecrire_photo(cle(2026, 1, Face::Verso), &photo(1000))
            .unwrap();
        b.ecrire_photo(cle(2026, 1, Face::Recto), &saine).unwrap();
    }
    let mut base = fs::read(t.path().join(FICHIER)).unwrap();
    let morceau = &saine[200_000..200_020];
    let place = base.windows(20).position(|f| f == morceau).unwrap();
    base[place] ^= 1;
    fs::write(t.path().join(FICHIER), base).unwrap();
    let mut b = ouvrir(t.path());
    let e = b
        .lire_photo(2026.try_into().unwrap(), 1.try_into().unwrap(), Face::Recto)
        .unwrap_err();
    assert_eq!(e.code, Code::FichierAbime);
    assert!(e.message.starts_with("Cette photo"));
    assert_eq!(b.lister_photos().unwrap().len(), 2);
    b.lire_photo(2026.try_into().unwrap(), 1.try_into().unwrap(), Face::Verso)
        .unwrap();
    b.ecrire_photo(cle(2026, 1, Face::Recto), &saine).unwrap();
    assert!(lire_photo(&b) == saine);
}

#[test]
fn lecture_seule_signalee_a_l_ouverture() {
    let t = tempfile::tempdir().unwrap();
    drop(ouvrir(t.path()));
    let fichier = t.path().join(FICHIER);
    let droits = fs::metadata(&fichier).unwrap().permissions();
    let mut proteges = droits.clone();
    proteges.set_readonly(true);
    fs::set_permissions(&fichier, proteges).unwrap();
    let avant = fichiers(t.path());
    assert_eq!(code(Base::ouvrir(t.path())), Code::LectureSeule);
    assert!(fichiers(t.path()) == avant);
    fs::set_permissions(&fichier, droits).unwrap();
    ouvrir(t.path());
}

#[test]
fn disque_plein_a_l_ouverture_sans_parler_d_un_changement() {
    let t = tempfile::tempdir().unwrap();
    ouvrir(t.path()).remplacer_dossier(&gros_dossier()).unwrap();
    // Une montée qui n'a plus une seule page de libre.
    let montee = "PRAGMA max_page_count = 1; CREATE TABLE a (x) STRICT;".replace("(x)", "(x BLOB)")
        + "INSERT INTO a VALUES (zeroblob(9000000));";
    let e = Base::ouvrir_avec(t.path(), &avec(&[&montee]))
        .err()
        .unwrap();
    assert_eq!(e.code, Code::DisquePlein);
    assert!(
        !e.message.contains("changement") && e.message.contains("ouvrir"),
        "{}",
        e.message
    );
    assert_eq!(ouvrir(t.path()).lire_dossier().unwrap(), gros_dossier());
}

#[test]
fn fichier_tenu_un_instant_nouvel_essai() {
    use std::io::{Error, ErrorKind};
    let essais = |rates: u32, sorte: ErrorKind| {
        let mut n = 0;
        let r = insister(|| {
            n += 1;
            if n <= rates {
                Err(Error::from(sorte))
            } else {
                Ok(())
            }
        });
        (r.is_ok(), n)
    };
    assert_eq!(essais(3, ErrorKind::PermissionDenied), (true, 4));
    assert_eq!(essais(99, ErrorKind::PermissionDenied), (false, 6));
    assert_eq!(
        essais(1, ErrorKind::NotFound),
        (false, 1),
        "attendre n'y changerait rien"
    );
}

#[test]
fn deux_dernieres_copies_de_montee_gardees() {
    let t = tempfile::tempdir().unwrap();
    drop(ouvrir(t.path()));
    let tables: Vec<_> = (4..=13)
        .map(|n| format!("CREATE TABLE t{n} (x TEXT) STRICT;"))
        .collect();
    let montees: Vec<_> = MONTEES
        .iter()
        .copied()
        .chain(tables.iter().map(String::as_str))
        .collect();
    for n in MONTEES.len()..=montees.len() {
        drop(Base::ouvrir_avec(t.path(), &montees[..n]).unwrap());
    }
    let copies: Vec<_> = fichiers(t.path())
        .into_iter()
        .map(|f| f.0)
        .filter(|n| n.starts_with("donnees-avant"))
        .collect();
    assert_eq!(
        copies,
        [
            "donnees-avant-montee-v11.sqlite",
            "donnees-avant-montee-v12.sqlite"
        ]
    );
}

#[test]
fn creation_interrompue_reprise() {
    let t = tempfile::tempdir().unwrap();
    fs::write(t.path().join("donnees-nouvelles.partiel"), "début").unwrap();
    let b = ouvrir(t.path());
    assert!(b.lire_dossier().unwrap().mois.is_empty());
    assert!(!t.path().join("donnees-nouvelles.partiel").exists());
}

const OUVRE: &str = "ABASSMAT_ESSAI_OUVRE";
/// Rôle joué par le programme fils de l'essai suivant.
#[test]
fn fils_qui_ouvre() {
    if let Some(dossier) = std::env::var_os(OUVRE) {
        println!("\nPRET");
        drop(Base::ouvrir(Path::new(&dossier)));
    }
}
/// Première ouverture tuée à des moments différents : la suivante réussit toujours. Un passage en WAL fait après le changement de
/// nom laissait un journal que le contrôle en lecture seule ne peut pas rejouer : base dite protégée à chaque ouverture.
#[test]
fn logiciel_tue_pendant_la_premiere_ouverture() {
    for essai in 0..25u64 {
        let t = tempfile::tempdir().unwrap();
        let mut fils = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "fils_qui_ouvre", "--nocapture"])
            .env(OUVRE, t.path())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let mut sortie = BufReader::new(fils.stdout.take().unwrap()).lines();
        assert!(sortie.any(|l| l.unwrap() == "PRET"), "pas démarré");
        std::thread::sleep(Duration::from_micros(essai * 800));
        fils.kill().unwrap();
        fils.wait().unwrap();
        let d = ouvrir(t.path()).lire_dossier().unwrap();
        assert!(d.mois.is_empty() && d.modules.is_empty(), "essai {essai}");
    }
}

#[test]
fn version_future_laissee_intacte() {
    let t = tempfile::tempdir().unwrap();
    drop(ouvrir(t.path()));
    // Un arrêt brutal de la version récente peut avoir laissé un journal : on n'y touche pas non plus.
    let cx = Connection::open(t.path().join(FICHIER)).unwrap();
    cx.pragma_update(None, "wal_autocheckpoint", 0).unwrap();
    cx.execute_batch("PRAGMA user_version = 4; ALTER TABLE annee ADD COLUMN futur TEXT;")
        .unwrap();
    let copie = tempfile::tempdir().unwrap();
    for nom in [FICHIER, "donnees.sqlite-wal"] {
        fs::copy(t.path().join(nom), copie.path().join(nom)).unwrap();
    }
    let avant = fichiers(copie.path());
    assert!(avant.len() == 2 && !avant[1].1.is_empty());
    assert_eq!(code(Base::ouvrir(copie.path())), Code::VersionRecente);
    assert!(fichiers(copie.path()) == avant);
}

#[test]
fn disque_plein_rien_de_change_puis_tout_repart() {
    let t = tempfile::tempdir().unwrap();
    let mut b = ouvrir(t.path());
    let d = gros_dossier();
    let petite = photo(1000);
    b.remplacer_dossier(&d).unwrap();
    b.ecrire_photo(cle(2026, 1, Face::Recto), &petite).unwrap();
    b.limiter(20).unwrap();
    assert_eq!(
        code(b.ecrire_photo(cle(2026, 1, Face::Recto), &photo(1_000_000))),
        Code::DisquePlein
    );
    assert_eq!(lire_photo(&b), petite);
    let mut gros = d.clone();
    for i in 0..200 {
        let mut e = d.enfants[0].clone();
        e.id = format!("nouveau-{i}").try_into().unwrap();
        e.prenom = texte(&"x".repeat(1000));
        gros.enfants.push(e);
    }
    assert_eq!(code(b.remplacer_dossier(&gros)), Code::DisquePlein);
    assert_eq!(b.lire_dossier().unwrap(), d);
    b.limiter(100_000).unwrap();
    b.remplacer_dossier(&gros).unwrap();
    drop(b);
    assert_eq!(ouvrir(t.path()).lire_dossier().unwrap(), gros);
}

/// Refait une table liée à d'autres : le cas le plus risqué d'une montée de version.
const MONTEE_SUIVANTE: &str = "
    CREATE TABLE enfant_neuf (id TEXT NOT NULL PRIMARY KEY, rang INTEGER NOT NULL, prenom TEXT NOT NULL, premier_jour TEXT, dernier_jour TEXT, ancien_id TEXT, modifie_le TEXT NOT NULL, supprime_le TEXT, surnom TEXT) STRICT;
    INSERT INTO enfant_neuf SELECT *, NULL FROM enfant;
    DROP TABLE enfant;
    ALTER TABLE enfant_neuf RENAME TO enfant;";

/// Les montées publiées, puis celles de l'essai.
fn avec<'a>(suite: &[&'a str]) -> Vec<&'a str> {
    MONTEES
        .iter()
        .copied()
        .chain(suite.iter().copied())
        .collect()
}

fn version(fichier: &Path) -> i64 {
    Connection::open(fichier)
        .unwrap()
        .pragma_query_value(None, "user_version", |l| l.get(0))
        .unwrap()
}

#[test]
fn montee_de_version_avec_copie() {
    let t = tempfile::tempdir().unwrap();
    let d = gros_dossier();
    ouvrir(t.path()).remplacer_dossier(&d).unwrap();
    let copie = t.path().join("donnees-avant-montee-v3.sqlite");
    assert!(!copie.exists(), "pas de montée, pas de copie");

    // Ratée : la base reste à sa version, entière ; la copie est là.
    let ratee = format!("{MONTEE_SUIVANTE} INSERT INTO table_absente VALUES (1);");
    assert_eq!(
        code(Base::ouvrir_avec(t.path(), &avec(&[&ratee]))),
        Code::Autre
    );
    let rompue = "DELETE FROM enfant;";
    assert_eq!(
        code(Base::ouvrir_avec(t.path(), &avec(&[rompue]))),
        Code::Autre
    );
    assert!(copie.exists());
    assert_eq!(ouvrir(t.path()).lire_dossier().unwrap(), d);

    // Réussie : deux montées d'un coup, données et liens gardés.
    let montees = avec(&[MONTEE_SUIVANTE, "ALTER TABLE annee ADD COLUMN note TEXT;"]);
    assert_eq!(
        Base::ouvrir_avec(t.path(), &montees)
            .unwrap()
            .lire_dossier()
            .unwrap(),
        d
    );
    assert_eq!(version(&t.path().join(FICHIER)), 5);
    assert_eq!(code(Base::ouvrir(t.path())), Code::VersionRecente);

    // La copie est une base complète, utilisable telle quelle.
    assert_eq!(version(&copie), 3);
    let secours = tempfile::tempdir().unwrap();
    fs::copy(&copie, secours.path().join(FICHIER)).unwrap();
    assert_eq!(ouvrir(secours.path()).lire_dossier().unwrap(), d);
}

/// Base écrite par la vraie version 1, celle qui est déjà installée.
#[test]
fn vraie_base_de_la_version_1() {
    let t = tempfile::tempdir().unwrap();
    let vieille = include_bytes!("jeux/version-1.sqlite");
    fs::write(t.path().join(FICHIER), vieille).unwrap();
    assert_eq!(version(&t.path().join(FICHIER)), 1);
    let attendu: Dossier =
        serde_json::from_str(include_str!("jeux/version-1-montee.json")).unwrap();
    for _ in 0..2 {
        let b = ouvrir(t.path());
        assert_eq!(b.lire_dossier().unwrap(), attendu);
        assert_eq!(
            b.lire_photo(2025.try_into().unwrap(), 1.try_into().unwrap(), Face::Recto)
                .unwrap(),
            b"\xff\xd8\xffphoto de la version 1"
        );
        assert_eq!(b.lire_base_reprise().unwrap(), None);
    }
    assert_eq!(version(&t.path().join(FICHIER)), 3);
    assert!(
        fs::read(t.path().join("donnees-avant-montee-v1.sqlite"))
            .unwrap()
            .len()
            == vieille.len()
    );
    let mut b = ouvrir(t.path());
    b.enregistrer_reprise(&gros_dossier(), Some(&attendu), &[])
        .unwrap();
    assert_eq!(
        (b.lire_dossier().unwrap(), b.lire_base_reprise().unwrap()),
        (gros_dossier(), Some(serde_json::to_value(attendu).unwrap()))
    );
}

#[test]
fn reprise_tout_ou_rien() {
    let t = tempfile::tempdir().unwrap();
    let mut b = ouvrir(t.path());
    let (d, autre) = (gros_dossier(), autre_dossier(&gros_dossier()));
    b.enregistrer_reprise(&d, Some(&d), &[]).unwrap();
    // Un jour hors de son mois : refusé dans les données comme dans la base de reprise.
    let mut faux = autre.clone();
    faux.mois
        .iter_mut()
        .find_map(|m| m.jours.first_mut())
        .unwrap()
        .date = "2010-01-01".to_owned().try_into().unwrap();
    assert_eq!(
        code(b.enregistrer_reprise(&faux, Some(&autre), &[])),
        Code::Autre
    );
    assert_eq!(
        code(b.enregistrer_reprise(&autre, Some(&faux), &[])),
        Code::Autre
    );
    b.limiter(3).unwrap();
    let mut gros = autre.clone();
    gros.employeur = texte(&"x".repeat(1000));
    gros.enfants
        .iter_mut()
        .for_each(|e| e.prenom = texte(&"é".repeat(1000)));
    assert_eq!(
        code(b.enregistrer_reprise(&gros, Some(&gros), &[])),
        Code::DisquePlein
    );
    assert_eq!(
        (b.lire_dossier().unwrap(), b.lire_base_reprise().unwrap()),
        (d.clone(), Some(serde_json::to_value(d).unwrap()))
    );
}

#[test]
fn debut_de_journal_seul() {
    let t = tempfile::tempdir().unwrap();
    drop(ouvrir(t.path()));
    fs::write(t.path().join("donnees.sqlite-wal"), [0; 28]).unwrap();
    ouvrir(t.path()).lire_dossier().unwrap();
}

/// Coupure de courant : le journal s'arrête à n'importe quel octet.
#[test]
fn journal_coupe_n_importe_ou() {
    let t = tempfile::tempdir().unwrap();
    let ancien = gros_dossier();
    let nouveau = autre_dossier(&ancien);
    ouvrir(t.path()).remplacer_dossier(&ancien).unwrap();
    let mut b = ouvrir(t.path());
    let base = fs::read(t.path().join(FICHIER)).unwrap();
    // Trois mois seulement : le journal ne doit pas être déjà reversé dans la base.
    let ensemble = Ensemble {
        mois: nouveau.mois[..3].to_vec(),
        ..Ensemble::default()
    };
    b.ecrire_ensemble(&ensemble).unwrap();
    let attendu = b.lire_dossier().unwrap();
    assert_ne!(attendu, ancien);
    let journal = fs::read(t.path().join("donnees.sqlite-wal")).unwrap();
    assert!(
        fs::read(t.path().join(FICHIER)).unwrap() == base,
        "la base seule n'a pas encore changé"
    );
    let (mut anciens, mut nouveaux) = (0, 0);
    for n in 0..=24 {
        let coupe = tempfile::tempdir().unwrap();
        fs::write(coupe.path().join(FICHIER), &base).unwrap();
        fs::write(
            coupe.path().join("donnees.sqlite-wal"),
            &journal[..journal.len() * n / 24],
        )
        .unwrap();
        let lu = ouvrir(coupe.path()).lire_dossier().unwrap();
        if lu == ancien {
            anciens += 1;
        } else {
            assert!(lu == attendu, "mélange après coupure {n}/24");
            nouveaux += 1;
        }
    }
    assert!(
        anciens > 0 && nouveaux > 0,
        "{anciens} anciens, {nouveaux} nouveaux"
    );
}

const FILS: &str = "ABASSMAT_ESSAI_FILS";

/// Processus fils de l'essai suivant : écrit sans fin, en alternant deux états. Seul, il ne fait rien.
#[test]
fn fils_qui_ecrit_sans_fin() {
    let Some(dossier) = std::env::var_os(FILS) else {
        return;
    };
    let mut b = ouvrir(Path::new(&dossier));
    let ancien = gros_dossier();
    let nouveau = autre_dossier(&ancien);
    println!("\nPRET");
    loop {
        b.remplacer_dossier(&nouveau).unwrap();
        b.remplacer_dossier(&ancien).unwrap();
    }
}

#[test]
fn logiciel_tue_pendant_une_ecriture() {
    let t = tempfile::tempdir().unwrap();
    let ancien = gros_dossier();
    let nouveau = autre_dossier(&ancien);
    ouvrir(t.path()).remplacer_dossier(&ancien).unwrap();
    for essai in 0..12u64 {
        let mut fils = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "fils_qui_ecrit_sans_fin", "--nocapture"])
            .env(FILS, t.path())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let mut sortie = BufReader::new(fils.stdout.take().unwrap()).lines();
        assert!(
            sortie.any(|l| l.unwrap() == "PRET"),
            "le fils n'a pas démarré"
        );
        std::thread::sleep(Duration::from_millis(5 + essai * 23));
        fils.kill().unwrap();
        fils.wait().unwrap();
        let lu = ouvrir_apres_arret(t.path())
            .unwrap()
            .lire_dossier()
            .unwrap();
        assert!(
            lu == ancien || lu == nouveau,
            "mélange des deux états, essai {essai}"
        );
    }
}

/// Windows peut rendre le verrou d'un programme tué avec un léger retard.
fn ouvrir_apres_arret(dossier: &Path) -> Result<Base, Erreur> {
    let debut = Instant::now();
    loop {
        match Base::ouvrir(dossier) {
            Err(e) if e.code == Code::DejaOuvert && debut.elapsed() < Duration::from_secs(5) => {
                std::thread::sleep(Duration::from_millis(50));
            }
            r => return r,
        }
    }
}

/// À la main, sur un vrai disque plein ou protégé : ABASSMAT_ESSAI_OU=dossier.
#[test]
fn ouvrir_un_dossier_donne() {
    let Some(ou) = std::env::var_os("ABASSMAT_ESSAI_OU") else {
        return;
    };
    match Base::ouvrir(Path::new(&ou)) {
        Ok(b) => println!("ouvert, {} mois", b.lire_dossier().unwrap().mois.len()),
        Err(e) => println!("{:?} | {} | {}", e.code, e.message, e.cause),
    }
}
