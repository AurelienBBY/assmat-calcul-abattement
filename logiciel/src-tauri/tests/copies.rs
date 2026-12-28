//! Copies « .abbmat » : format, contrôle, pannes et restauration.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use abassmat_lib::base::modele::*;
use abassmat_lib::base::{
    controler, livrer, nom_propose, Base, Code, CopieFaite, EtatGarde, Resultat, FICHIER, MONTEES,
};
use rusqlite::Connection;
use serde::Deserialize;
use sha2::{Digest, Sha256};

fn dossier_a() -> Dossier {
    serde_json::from_str(include_str!("jeux/gros-dossier.json")).unwrap()
}
fn dossier_b() -> Dossier {
    serde_json::from_str(include_str!("jeux/version-1-montee.json")).unwrap()
}
fn cle(annee: i64, mois: i64, face: Face) -> ReferencePhoto {
    let modifie_le = "2026-12-26T08:00:00.000Z".to_owned().try_into().unwrap();
    ReferencePhoto {
        annee: annee.try_into().unwrap(),
        mois: mois.try_into().unwrap(),
        face,
        modifie_le,
    }
}
fn photo(graine: u32, octets: usize) -> Vec<u8> {
    let mut x = graine;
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
fn code<T>(r: Resultat<T>) -> Code {
    let e = r.err().expect("une erreur était attendue");
    for interdit in ["/", "\\", "SQL", "sqlite", ".rs"] {
        // « 03/2026 » est un mois, pas un chemin.
        assert!(
            !e.message.replace("/20", "").contains(interdit),
            "message non affichable : {}",
            e.message
        );
    }
    e.code
}

/// Un ordinateur : son dossier de données, ses fichiers de travail, et une clé USB.
struct Poste {
    lieu: tempfile::TempDir,
}
type Etat = (
    Dossier,
    Option<serde_json::Value>,
    Vec<(InfoPhoto, Vec<u8>)>,
);
fn nomme(d: &Dossier, prenom: &str) -> Dossier {
    Dossier {
        prenom: prenom.to_owned().try_into().unwrap(),
        ..d.clone()
    }
}
impl Poste {
    fn neuf() -> Self {
        let p = Self {
            lieu: tempfile::tempdir().unwrap(),
        };
        for d in ["provisoire", "clé"] {
            fs::create_dir(p.lieu.path().join(d)).unwrap();
        }
        p
    }
    fn avec(d: &Dossier, reprise: Option<&Dossier>, photos: &[(ReferencePhoto, Vec<u8>)]) -> Self {
        let p = Self::neuf();
        let mut b = p.base();
        match reprise {
            Some(r) => b.enregistrer_reprise(d, Some(r), &[]).unwrap(),
            None => b.remplacer_dossier(d).unwrap(),
        }
        for (r, contenu) in photos {
            b.ecrire_photo(r.clone(), contenu).unwrap();
        }
        drop(b);
        p
    }
    fn donnees(&self) -> PathBuf {
        self.lieu.path().join("données")
    }
    fn travail(&self) -> PathBuf {
        self.lieu.path().join("provisoire")
    }
    fn cle(&self, nom: &str) -> PathBuf {
        self.lieu.path().join("clé").join(nom)
    }
    /// Un autre essai qui lance un programme à cet instant lui prête le verrou un court moment : seul ce refus-là fait patienter.
    fn base(&self) -> Base {
        for _ in 0..200 {
            match Base::ouvrir(&self.donnees()) {
                Err(e) if matches!(e.code, Code::DejaOuvert) => {
                    std::thread::sleep(Duration::from_millis(25))
                }
                r => return r.unwrap(),
            }
        }
        panic!("verrou jamais rendu");
    }
    fn etat(&self) -> Etat {
        etat(&self.base())
    }
    fn copier(&self, nom: &str) -> Resultat<CopieFaite> {
        livrer(
            &self.base().preparer_copie(&self.travail())?,
            &self.cle(nom),
        )
    }
    fn restaurer(&self, nom: &str) -> Resultat<()> {
        let p = controler(&self.cle(nom), &self.travail())?;
        Base::restaurer(&mut None, &self.donnees(), &self.travail(), &p)
    }
    fn etats(&self) -> Vec<EtatGarde> {
        Base::etats_gardes(Some(&self.base()), &self.donnees()).unwrap()
    }
    fn annuler(&self) -> bool {
        Base::annuler_restauration(&mut None, &self.donnees(), &self.travail()).unwrap()
    }
    fn noms(&self, debut: &str) -> Vec<String> {
        let mut l: Vec<_> = fs::read_dir(self.donnees())
            .unwrap()
            .map(|f| f.unwrap().file_name().into_string().unwrap())
            .filter(|n| n.starts_with(debut))
            .collect();
        l.sort();
        l
    }
}
fn etat(b: &Base) -> Etat {
    let photos = b.lister_photos().unwrap().into_iter().map(|i| {
        let contenu = b.lire_photo(i.annee, i.mois, i.face).unwrap();
        (i, contenu)
    });
    (
        b.lire_dossier().unwrap(),
        b.lire_base_reprise().unwrap(),
        photos.collect(),
    )
}
fn poste_a() -> Poste {
    Poste::avec(
        &dossier_a(),
        Some(&dossier_b()),
        &[
            (cle(2025, 1, Face::Recto), photo(1, 90_000)),
            (cle(2026, 12, Face::Verso), photo(2, 3)),
        ],
    )
}
fn poste_b() -> Poste {
    Poste::avec(
        &dossier_b(),
        None,
        &[
            (cle(2025, 1, Face::Recto), photo(3, 50_000)),
            (cle(2025, 2, Face::Recto), photo(4, 700)),
        ],
    )
}

/// Le format, réécrit ici sans regarder le code : base, marque, longueur, date, empreinte.
fn sceller(base: &[u8], version: u8) -> Vec<u8> {
    let mut f = base.to_vec();
    f.extend(b"ABASSMAT-COPIE-");
    f.push(version);
    f.extend((base.len() as u64).to_be_bytes());
    f.extend(b"2026-12-27T10:00:00.000Z");
    let empreinte = Sha256::digest(&f);
    f.extend(&empreinte[..]);
    f
}

#[test]
fn aller_retour_identique_et_fichier_durable() {
    let a = poste_a();
    let faite = a.copier("copie.abbmat").unwrap();
    let octets = fs::read(a.cle("copie.abbmat")).unwrap();
    assert_eq!(
        (faite.nom_fichier.as_str(), faite.octets),
        ("copie.abbmat", octets.len() as u64)
    );
    assert_eq!(fs::read_dir(a.cle("")).unwrap().count(), 1, "aucun reste");

    // Une base SQLite ordinaire, lisible sans ce logiciel, et une fin conforme.
    let (base, fin) = octets.split_at(octets.len() - 80);
    let mut attendu = sceller(base, b'1').split_off(base.len());
    attendu[24..48].copy_from_slice(faite.le.as_bytes());
    let empreinte = Sha256::digest([base, &attendu[..48]].concat());
    attendu[48..].copy_from_slice(&empreinte);
    assert_eq!(fin, attendu);
    let seule = a.cle("seule.sqlite");
    fs::write(&seule, &octets).unwrap();
    let cx = Connection::open(&seule).unwrap();
    assert_eq!(
        cx.query_row("SELECT count(*) FROM photo", [], |l| l.get::<_, i64>(0))
            .unwrap(),
        2
    );
    assert_eq!(
        cx.query_row("SELECT count(*) FROM local", [], |l| l.get::<_, i64>(0))
            .unwrap(),
        0
    );

    let p = controler(&a.cle("copie.abbmat"), &a.travail()).unwrap();
    let d = dossier_a();
    let vivants: Vec<_> = d.mois.iter().filter(|m| m.supprime_le.is_none()).collect();
    assert_eq!(p.resume.faite_le, faite.le);
    assert_eq!(
        (p.resume.photos, p.resume.annees.as_slice()),
        (2, &[2025, 2026, 2027][..])
    );
    assert_eq!(
        p.resume.mois_clotures as usize,
        vivants.iter().filter(|m| m.cloture).count()
    );

    let b = poste_b();
    fs::copy(a.cle("copie.abbmat"), b.cle("copie.abbmat")).unwrap();
    b.restaurer("copie.abbmat").unwrap();
    assert!(b.etat() == a.etat());
    // Et une copie de la copie dit la même chose.
    b.copier("deux.abbmat").unwrap();
    let c = Poste::neuf();
    fs::copy(b.cle("deux.abbmat"), c.cle("deux.abbmat")).unwrap();
    c.restaurer("deux.abbmat").unwrap();
    assert!(c.etat() == a.etat());
}

#[test]
fn un_octet_change_ou_un_fichier_coupe_est_refuse() {
    let a = poste_b();
    a.copier("bonne.abbmat").unwrap();
    let bonne = fs::read(a.cle("bonne.abbmat")).unwrap();
    let avant = a.etat();
    let essayer = |octets: &[u8]| {
        fs::write(a.cle("essai.abbmat"), octets).unwrap();
        code(controler(&a.cle("essai.abbmat"), &a.travail()))
    };
    let n = bonne.len();
    let places = (0..100)
        .step_by(7)
        .chain((100..n - 80).step_by(9001))
        .chain(n - 80..n);
    for place in places {
        let mut x = bonne.clone();
        x[place] ^= 0b11;
        let c = essayer(&x);
        // Seul le chiffre de version du format, s'il devient plus grand, se lit « version plus récente ».
        assert!(
            c == Code::FichierAbime || (place == n - 65 && c == Code::VersionRecente),
            "octet {place} : {c:?}"
        );
    }
    for reste in [n - 1, n - 79, n - 80, n - 81, n / 2, 4096, 1000, 0] {
        assert_eq!(
            essayer(&bonne[..reste]),
            Code::FichierAbime,
            "coupé à {reste}"
        );
    }
    assert_eq!(
        essayer(&[&bonne[..], b"x"].concat()),
        Code::FichierAbime,
        "un octet en trop"
    );
    for faux in [
        &b"bonjour"[..],
        &b"une photo ou un texte quelconque ".repeat(50),
    ] {
        assert_eq!(essayer(faux), Code::Autre);
    }
    // La base du logiciel ou une autre base SQLite n'est pas une copie.
    assert_eq!(
        code(controler(&a.donnees().join(FICHIER), &a.travail())),
        Code::Autre
    );
    assert_eq!(
        code(controler(&a.cle("absent.abbmat"), &a.travail())),
        Code::Introuvable
    );
    // Un dossier : chaque système le refuse à sa façon, à l'ouverture ou à la lecture.
    let dossier = a.cle("dossier.abbmat");
    fs::create_dir(&dossier).unwrap();
    assert!(matches!(
        code(controler(&dossier, &a.travail())),
        Code::Autre | Code::Introuvable | Code::LectureSeule
    ));
    assert!(a.etat() == avant);
    let restes: Vec<_> = fs::read_dir(a.travail())
        .unwrap()
        .map(|f| f.unwrap().file_name())
        .collect();
    assert_eq!(
        restes,
        ["copie-a-ecrire.sqlite"],
        "aucun reste d'un contrôle raté"
    );
}

fn modifier(de: &Path, sql: &str) -> Vec<u8> {
    let octets = fs::read(de).unwrap();
    changer(&octets[..octets.len() - 80], sql)
}
fn changer(base: &[u8], sql: &str) -> Vec<u8> {
    let t = tempfile::NamedTempFile::new().unwrap();
    fs::write(t.path(), base).unwrap();
    let cx = Connection::open(t.path()).unwrap();
    cx.execute_batch(sql).unwrap();
    drop(cx);
    fs::read(t.path()).unwrap()
}

#[test]
fn versions_et_contenus_faux_mais_bien_scelles() {
    let a = poste_a();
    a.copier("bonne.abbmat").unwrap();
    let avant = a.etat();
    let essayer = |octets: &[u8]| {
        fs::write(a.cle("essai.abbmat"), octets).unwrap();
        code(a.restaurer("essai.abbmat"))
    };
    let de = a.cle("bonne.abbmat");
    assert_eq!(
        essayer(&sceller(
            &modifier(
                &de,
                "PRAGMA user_version = 4; ALTER TABLE mois ADD COLUMN futur TEXT;"
            ),
            b'1'
        )),
        Code::VersionRecente
    );
    assert_eq!(
        essayer(&sceller(&modifier(&de, ""), b'2')),
        Code::VersionRecente
    );
    for sql in [
        "PRAGMA user_version = 0;",
        "DROP TABLE creneau;",
        "UPDATE photo SET contenu = x'ffd8ff00' WHERE annee = 2025;",
        "PRAGMA foreign_keys = OFF; DELETE FROM enfant;",
        "PRAGMA ignore_check_constraints = ON; UPDATE mois SET net_imposable_centimes = -5;",
        "UPDATE reprise SET base = '{\"version\":1}';",
    ] {
        assert_eq!(
            essayer(&sceller(&modifier(&de, sql), b'1')),
            Code::FichierAbime,
            "{sql}"
        );
    }
    assert!(a.etat() == avant);
    assert!(a.noms("donnees-avant-restauration").is_empty());

    // Faite par un logiciel fabriqué sous Windows, avec d'autres fins de lignes dans la structure : même copie.
    let fins = "PRAGMA writable_schema = ON; UPDATE sqlite_schema SET sql = replace(sql, char(10), char(13, 10)); PRAGMA writable_schema = OFF;";
    fs::write(a.cle("windows.abbmat"), sceller(&modifier(&de, fins), b'1')).unwrap();
    assert!(controler(&a.cle("windows.abbmat"), &a.travail()).is_ok());

    // Copie d'une version 1 : montée en version à part, le fichier choisi ne change pas.
    let vieille = sceller(include_bytes!("jeux/version-1.sqlite"), b'1');
    fs::write(a.cle("v1.abbmat"), &vieille).unwrap();
    a.restaurer("v1.abbmat").unwrap();
    let (d, reprise, photos) = a.etat();
    assert!(d == dossier_b() && reprise.is_none() && photos.len() == 1);
    assert!(fs::read(a.cle("v1.abbmat")).unwrap() == vieille);

    // Copie d'une version 2 : mêmes données, et la base de la dernière reprise, telle quelle.
    let vieille = sceller(include_bytes!("jeux/version-2.sqlite"), b'1');
    fs::write(a.cle("v2.abbmat"), &vieille).unwrap();
    a.restaurer("v2.abbmat").unwrap();
    let (d, reprise, photos) = a.etat();
    let attendu: Dossier =
        serde_json::from_str(include_str!("jeux/version-2-montee.json")).unwrap();
    let origine: serde_json::Value =
        serde_json::from_str(include_str!("jeux/version-2.json")).unwrap();
    assert!(
        d == attendu && reprise.as_ref() == Some(&origine["base_reprise"]) && photos.len() == 1
    );
    // Refaite par ce logiciel, puis remise ailleurs : la base de reprise ancienne voyage sans changer.
    a.copier("refaite.abbmat").unwrap();
    let b = Poste::neuf();
    fs::copy(a.cle("refaite.abbmat"), b.cle("refaite.abbmat")).unwrap();
    b.restaurer("refaite.abbmat").unwrap();
    assert!(b.etat() == a.etat());
    // La même, mais sa base de reprise est abîmée.
    let sql = "UPDATE reprise SET base = json_set(base, '$.mois[0].mois', 13);";
    fs::write(
        a.cle("abimee.abbmat"),
        sceller(&changer(include_bytes!("jeux/version-2.sqlite"), sql), b'1'),
    )
    .unwrap();
    assert_eq!(code(a.restaurer("abimee.abbmat")), Code::FichierAbime);

    // Copie de la version 3.
    fs::write(
        a.cle("v3.abbmat"),
        sceller(include_bytes!("jeux/version-3.sqlite"), b'1'),
    )
    .unwrap();
    a.restaurer("v3.abbmat").unwrap();
    let attendu: serde_json::Value =
        serde_json::from_str(include_str!("jeux/version-3.json")).unwrap();
    assert!(a.etat().0 == Dossier::deserialize(&attendu["dossier"]).unwrap());
    assert_eq!(
        MONTEES.len(),
        3,
        "nouvelle version : ajouter ici une copie de la version 3"
    );
}

#[test]
fn annuler_puis_revenir() {
    let (a, b) = (poste_a(), poste_b());
    a.copier("a.abbmat").unwrap();
    fs::copy(a.cle("a.abbmat"), b.cle("a.abbmat")).unwrap();
    let (etat_a, etat_b) = (a.etat(), b.etat());
    assert!(!b.annuler(), "aucune restauration");
    b.restaurer("a.abbmat").unwrap();
    // Une saisie faite après la restauration n'est pas perdue non plus.
    let i = Identite {
        prenom: "Après".to_owned().try_into().unwrap(),
        nom: etat_a.0.nom.clone(),
        employeur: etat_a.0.employeur.clone(),
    };
    b.base().ecrire_identite(&i).unwrap();
    let modifie = b.etat();
    assert!(b.annuler());
    assert!(b.etat() == etat_b);
    assert!(b.annuler());
    assert!(b.etat() == modifie);
    for _ in 0..3 {
        b.restaurer("a.abbmat").unwrap();
    }
    assert!(b.etat() == etat_a);
    // L'état gardé a été effacé à la main : rien à remettre, rien ne change.
    for n in b.noms("donnees-avant") {
        fs::remove_file(b.donnees().join(n)).unwrap();
    }
    assert!(!b.annuler());
    assert!(b.etat() == etat_a);
}

#[test]
fn restaurer_quand_la_base_est_abimee_ou_a_disparu() {
    let a = poste_a();
    a.copier("a.abbmat").unwrap();
    let attendu = a.etat();
    let base = a.donnees().join(FICHIER);
    let journal = a.donnees().join("donnees.sqlite-wal");

    // Abîmée, avec le journal d'un arrêt brutal à côté : les deux sont gardés tels quels.
    let mut b = a.base();
    b.ecrire_photo(cle(2026, 2, Face::Recto), &photo(9, 5000))
        .unwrap();
    let vrai_journal = fs::read(&journal).unwrap();
    drop(b);
    let mut octets = fs::read(&base).unwrap();
    octets[4096..40_960].fill(0xa5);
    for (contenu, a_cote) in [
        (octets, vrai_journal.clone()),
        (vec![], vec![7; 28]),
        (vec![1; 9000], vrai_journal),
    ] {
        fs::write(&base, &contenu).unwrap();
        fs::write(&journal, &a_cote).unwrap();
        assert_eq!(code(Base::ouvrir(&a.donnees())), Code::FichierAbime);
        a.restaurer("a.abbmat").unwrap();
        assert!(a.etat() == attendu);
        let gardee = a
            .noms("donnees-abimees")
            .into_iter()
            .rfind(|n| n.ends_with(".sqlite"))
            .unwrap();
        assert!(fs::read(a.donnees().join(&gardee)).unwrap() == contenu);
        assert!(fs::read(a.donnees().join(format!("{gardee}-wal"))).unwrap() == a_cote);
        assert!(!a.annuler(), "on ne revient pas à une base abîmée");
    }
    fs::remove_file(&base).unwrap();
    assert_eq!(code(Base::ouvrir(&a.donnees())), Code::DonneesDisparues);
    a.restaurer("a.abbmat").unwrap();
    assert!(a.etat() == attendu);
    // Et sur un ordinateur neuf.
    let neuf = Poste::neuf();
    fs::copy(a.cle("a.abbmat"), neuf.cle("a.abbmat")).unwrap();
    neuf.restaurer("a.abbmat").unwrap();
    assert!(neuf.etat() == attendu);
}

#[test]
fn base_tenue_ou_plus_recente_jamais_remplacee() {
    let a = poste_a();
    a.copier("a.abbmat").unwrap();
    let ouverte = a.base();
    assert_eq!(code(a.restaurer("a.abbmat")), Code::DejaOuvert);
    drop(ouverte);
    let cx = Connection::open(a.donnees().join(FICHIER)).unwrap();
    cx.execute_batch("PRAGMA user_version = 4").unwrap();
    drop(cx);
    let avant = fs::read(a.donnees().join(FICHIER)).unwrap();
    assert_eq!(code(a.restaurer("a.abbmat")), Code::VersionRecente);
    assert!(fs::read(a.donnees().join(FICHIER)).unwrap() == avant);
}

#[test]
fn endroits_impossibles() {
    let a = poste_a();
    let p = a.base().preparer_copie(&a.travail()).unwrap();
    // Clé retirée : son dossier n'existe plus.
    assert_eq!(code(livrer(&p, &a.cle("partie/copie.abbmat"))), Code::Autre);
    // Fichier protégé : l'ancienne copie reste.
    let protege = a.cle("protégé.abbmat");
    fs::write(&protege, "ancienne").unwrap();
    let mut droits = fs::metadata(&protege).unwrap().permissions();
    droits.set_readonly(true);
    fs::set_permissions(&protege, droits.clone()).unwrap();
    assert_eq!(code(livrer(&p, &protege)), Code::LectureSeule);
    assert_eq!(fs::read(&protege).unwrap(), b"ancienne");
    #[allow(clippy::permissions_set_readonly_false)]
    droits.set_readonly(false);
    fs::set_permissions(&protege, droits).unwrap();
    livrer(&p, &protege).unwrap();
    assert_eq!(fs::read_dir(a.cle("")).unwrap().count(), 1);
}

#[test]
fn deux_copies_de_suite_et_photo_abimee() {
    let a = poste_a();
    a.copier("même nom.abbmat").unwrap();
    let premiere = fs::read(a.cle("même nom.abbmat")).unwrap();
    a.base()
        .ecrire_photo(cle(2026, 3, Face::Recto), &photo(5, 2000))
        .unwrap();
    a.copier("même nom.abbmat").unwrap();
    a.copier("autre.abbmat").unwrap();
    assert!(fs::read(a.cle("même nom.abbmat")).unwrap() != premiere);
    for n in ["même nom.abbmat", "autre.abbmat"] {
        assert_eq!(controler(&a.cle(n), &a.travail()).unwrap().resume.photos, 3);
    }
    // Une photo altérée sur l'ordinateur ne passe pas inaperçue, et le message dit laquelle.
    let mut octets = fs::read(a.donnees().join(FICHIER)).unwrap();
    let place = octets
        .windows(20)
        .position(|f| f == &photo(5, 2000)[100..120])
        .unwrap();
    octets[place] ^= 1;
    fs::write(a.donnees().join(FICHIER), octets).unwrap();
    let e = a.copier("autre.abbmat").unwrap_err();
    assert!(e.message.contains("03/2026, recto"), "{}", e.message);
    assert_eq!(
        controler(&a.cle("autre.abbmat"), &a.travail())
            .unwrap()
            .resume
            .photos,
        3,
        "l'ancienne copie reste"
    );
}

#[test]
fn trois_cent_soixante_photos() {
    let photos: Vec<_> = (0..360u32)
        .map(|n| {
            let (annee, mois) = (2012 + i64::from(n / 24), i64::from(n / 2 % 12) + 1);
            (
                cle(
                    annee,
                    mois,
                    if n % 2 == 0 { Face::Recto } else { Face::Verso },
                ),
                photo(n, 30_000 + n as usize * 100),
            )
        })
        .collect();
    let a = Poste::avec(&dossier_a(), None, &photos);
    a.copier("grosse.abbmat").unwrap();
    let b = Poste::neuf();
    fs::copy(a.cle("grosse.abbmat"), b.cle("grosse.abbmat")).unwrap();
    b.restaurer("grosse.abbmat").unwrap();
    let etat = b.etat();
    assert_eq!(etat.2.len(), 360);
    assert!(etat == a.etat());
}

#[test]
fn noms_de_fichier() {
    let d = "2026-12-27";
    for (prenom, attendu) in [
        ("Sylvie", "AB'assmat Sylvie 2026-12-27.abbmat"),
        ("", "AB'assmat 2026-12-27.abbmat"),
        (" .. ", "AB'assmat 2026-12-27.abbmat"),
        ("Zoé-Lou d'Arc", "AB'assmat Zoé-Lou d'Arc 2026-12-27.abbmat"),
        (
            "A/B\\C:D*E?F\"G<H>I|J\u{0}\n K",
            "AB'assmat ABCDEFGHIJ K 2026-12-27.abbmat",
        ),
        ("名前 🚂", "AB'assmat 名前 🚂 2026-12-27.abbmat"),
        ("tab.\u{202e}exe", "AB'assmat tab.exe 2026-12-27.abbmat"),
    ] {
        assert_eq!(nom_propose(prenom, d), attendu);
    }
    let long = nom_propose(&"é🚂".repeat(500), d);
    assert!(long.len() < 240 && long.ends_with(" 2026-12-27.abbmat"));
    // Le plus long nom proposé s'écrit vraiment.
    let a = poste_b();
    assert_eq!(a.copier(&long).unwrap().nom_fichier, long);
    a.restaurer(&long).unwrap();
}

#[test]
fn essayer_des_copies_ne_perd_jamais_les_donnees_d_origine() {
    let a = poste_a();
    let origine = a.etat();
    for n in ["b", "c", "d", "e"] {
        let autre = Poste::avec(&nomme(&dossier_b(), n), None, &[]);
        autre.copier("x.abbmat").unwrap();
        fs::copy(autre.cle("x.abbmat"), a.cle(&format!("{n}.abbmat"))).unwrap();
    }
    // Des numéros plus grands sont déjà pris : avec des dates, une horloge reculée les plaçait après le nouvel état.
    let vide = a.donnees().join("donnees-avant-restauration-000900.sqlite");
    fs::write(&vide, "illisible").unwrap();
    for tour in 0..3 {
        for n in ["b", "c", "d", "e"] {
            a.restaurer(&format!("{n}.abbmat")).unwrap();
            assert_eq!(a.etat().0.prenom.as_str(), n);
            let etats = a.etats();
            assert_eq!(
                etats.iter().filter(|e| e.dernier).count(),
                1,
                "tour {tour}, {n}"
            );
            assert!(
                etats.len() <= 6,
                "chaque contenu une seule fois : {}",
                etats.len()
            );
        }
    }
    // Un essai suivi d'une saisie : cette saisie n'est dans aucune copie, son état reste aussi.
    let i = Identite {
        prenom: "saisie".to_owned().try_into().unwrap(),
        nom: origine.0.nom.clone(),
        employeur: origine.0.employeur.clone(),
    };
    a.base().ecrire_identite(&i).unwrap();
    for n in ["b", "c", "d", "e"] {
        a.restaurer(&format!("{n}.abbmat")).unwrap();
    }
    let etats = a.etats();
    let garde = |prenom: &str| {
        etats
            .iter()
            .find(|e| e.resume.as_ref().is_some_and(|r| r.prenom == prenom))
            .unwrap()
    };
    let inconnus = [garde("saisie"), garde(origine.0.prenom.as_str())];
    assert!(inconnus
        .iter()
        .all(|e| e.garde_le.starts_with("20") && e.octets > 0));
    assert!(
        etats.iter().any(|e| e.resume.is_none()),
        "un fichier illisible est montré, pas effacé"
    );
    let remettre = |r: &str| Base::remettre_etat(&mut None, &a.donnees(), &a.travail(), r);
    remettre(&inconnus[1].reference).unwrap();
    assert!(a.etat() == origine);
    assert_eq!(
        code(remettre(&inconnus[1].reference)),
        Code::Introuvable,
        "remis : le garder à côté ne sert plus"
    );
    assert_eq!(code(remettre("../../x")), Code::Introuvable);
    assert!(a.annuler());
    assert_eq!(a.etat().0.prenom.as_str(), "e");
    // Effacé à la demande : il ne revient plus.
    let dernier = a.etats().into_iter().find(|e| e.dernier).unwrap();
    a.base()
        .oublier_etat(&a.donnees(), &dernier.reference)
        .unwrap();
    assert!(!a.annuler());
}

#[test]
fn copie_remplacee_par_une_autre_du_meme_nom() {
    let a = Poste::avec(&nomme(&dossier_b(), "matin"), None, &[]);
    for n in ["b", "c", "d", "e"] {
        let autre = Poste::avec(&nomme(&dossier_b(), n), None, &[]);
        autre.copier("x.abbmat").unwrap();
        fs::copy(autre.cle("x.abbmat"), a.cle(&format!("{n}.abbmat"))).unwrap();
    }
    a.copier("jour.abbmat").unwrap();
    a.restaurer("b.abbmat").unwrap();
    // Même nom, le même jour : la copie du matin n'existe plus.
    a.copier("jour.abbmat").unwrap();
    for n in ["c", "d", "e", "b"] {
        a.restaurer(&format!("{n}.abbmat")).unwrap();
    }
    assert!(a
        .etats()
        .iter()
        .any(|e| e.resume.as_ref().is_some_and(|r| r.prenom == "matin")));
}

/// Contenus de modules mal formés, dans une copie par ailleurs bien scellée. Tout ce qui est accepté doit pouvoir se réécrire et se recopier.
#[test]
fn modules_mal_formes_refuses_ou_vraiment_utilisables() {
    let a = poste_b();
    a.copier("bonne.abbmat").unwrap();
    let avant = a.etat();
    let nid = |n: usize| format!("{}0{}", "[".repeat(n), "]".repeat(n));
    let donnee = |v: &str| format!("INSERT INTO module_donnee VALUES ('m', 'k', 99, '{v}', 'x');");
    let module = |v: &str| format!("INSERT INTO module VALUES ('p', 99, 1, '{v}');");
    let force = |sql: String| format!("PRAGMA ignore_check_constraints = ON; {sql}");
    for sql in [
        donnee(" null "),
        donnee("\n\tnull"),
        force(donnee("null")),
        force(module("{abc")),
        module(&nid(51)),
        module(&nid(900)),
        module("1e999"),
        module(&format!("\"{}\"", "x".repeat(100_000))),
        force("INSERT INTO module VALUES ('', 99, 1, '1');".into()),
        force("UPDATE assistante SET employeur_type = 'x';".into()),
        force("UPDATE reglages SET enfants_max = 0;".into()),
        "INSERT INTO module_donnee VALUES ('m', 'k', 99, '1', '');".into(),
        "INSERT OR REPLACE INTO reprise VALUES (1, '{\"version\":3}');".into(),
        format!("INSERT OR REPLACE INTO reprise VALUES (1, '{}');", nid(900)),
    ] {
        let f = sceller(&modifier(&a.cle("bonne.abbmat"), &sql), b'1');
        fs::write(a.cle("essai.abbmat"), f).unwrap();
        let debut: String = sql.chars().take(120).collect();
        assert_eq!(
            code(a.restaurer("essai.abbmat")),
            Code::FichierAbime,
            "{debut}"
        );
    }
    assert!(a.etat() == avant);
    for sql in [
        donnee("\"null\""),
        donnee(" [null] "),
        module(&nid(50)),
        module("\"abc\""),
        "INSERT INTO module VALUES ('__proto__', 99, 1, '{\"__proto__\":{\"a\":1}}');".into(),
        "UPDATE assistante SET employeur_fiche = '<img src=x>', employeur_type = NULL;".into(),
        "UPDATE module SET rang = 0;".into(),
    ] {
        let f = sceller(&modifier(&a.cle("bonne.abbmat"), &sql), b'1');
        fs::write(a.cle("essai.abbmat"), f).unwrap();
        a.restaurer("essai.abbmat").unwrap();
        let (d, mut b) = (a.etat().0, a.base());
        b.remplacer_dossier(&d).unwrap();
        assert!(b.lire_dossier().unwrap() == d, "{sql}");
        drop(b);
        a.copier("refaite.abbmat").unwrap();
    }
}

#[test]
fn schema_inattendu_refuse_avant_toute_lecture() {
    let a = poste_b();
    a.copier("bonne.abbmat").unwrap();
    let sans_fin = "DROP TABLE smic_ajoute; CREATE VIEW smic_ajoute (rang, du, montant_centimes) AS WITH RECURSIVE c (x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT x, '2026-01-01', 1300 FROM c WHERE x < 0;";
    for sql in [
        sans_fin,
        "CREATE TRIGGER t AFTER INSERT ON mois BEGIN DELETE FROM mois; END;",
        "CREATE TABLE espion (x);",
        "ALTER TABLE mois ADD COLUMN zz TEXT;",
        "DROP INDEX presence_enfant;",
    ] {
        fs::write(
            a.cle("piège.abbmat"),
            sceller(&modifier(&a.cle("bonne.abbmat"), sql), b'1'),
        )
        .unwrap();
        let (dire, ecouter) = std::sync::mpsc::channel();
        let (f, t) = (a.cle("piège.abbmat"), a.travail());
        std::thread::spawn(move || dire.send(code(controler(&f, &t))));
        assert_eq!(
            ecouter
                .recv_timeout(Duration::from_secs(60))
                .expect("contrôle sans fin"),
            Code::FichierAbime,
            "{sql}"
        );
    }
    // Une base montée depuis la vraie version 1 a exactement le schéma attendu : ses états gardés se rouvrent.
    let v = Poste::neuf();
    fs::create_dir(v.donnees()).unwrap();
    fs::write(
        v.donnees().join(FICHIER),
        include_bytes!("jeux/version-1.sqlite"),
    )
    .unwrap();
    fs::copy(a.cle("bonne.abbmat"), v.cle("bonne.abbmat")).unwrap();
    v.restaurer("bonne.abbmat").unwrap();
    assert!(v.annuler());
    assert!(v.etat().0 == dossier_b());
}

#[test]
fn gros_fichier_etranger_refuse_sans_etre_recopie() {
    let a = poste_b();
    let film = a.cle("film.abbmat");
    fs::File::create(&film).unwrap().set_len(1 << 30).unwrap();
    // Sans dossier de travail, la moindre copie échouerait autrement.
    let e = controler(&film, &a.lieu.path().join("absent"))
        .err()
        .unwrap();
    assert!(e.message.contains("n'est pas une copie"), "{}", e.message);
}

#[test]
fn noms_longs() {
    let a = poste_b();
    let permis = format!("{}é.abbmat", "n".repeat(243));
    assert_eq!(a.copier(&permis).unwrap().nom_fichier, permis);
    let e = a
        .copier(&format!("{}.abbmat", "n".repeat(300)))
        .unwrap_err();
    // Windows ne donne pas toujours la même raison ; le refus, lui, est net.
    assert!(
        cfg!(windows) || e.message.contains("trop long"),
        "{} ({})",
        e.message,
        e.cause
    );
}

#[test]
fn bases_abimees_gardees_sans_s_accumuler() {
    let a = poste_a();
    a.copier("a.abbmat").unwrap();
    for n in [1u8, 1, 1, 2, 3, 4, 5] {
        fs::write(a.donnees().join(FICHIER), vec![n; 9000]).unwrap();
        a.restaurer("a.abbmat").unwrap();
    }
    let gardees: Vec<_> = a
        .noms("donnees-abimees")
        .iter()
        .map(|n| fs::read(a.donnees().join(n)).unwrap()[0])
        .collect();
    assert_eq!(
        gardees,
        [1, 4, 5],
        "la première et les deux dernières, chacune une fois"
    );
}

fn contient(dossier: &Path, mots: &[&[u8]]) -> Vec<String> {
    let mut l = Vec::new();
    for f in fs::read_dir(dossier).unwrap() {
        let f = f.unwrap().path();
        if f.is_dir() {
            l.extend(contient(&f, mots));
        } else if fs::read(&f)
            .is_ok_and(|o| mots.iter().any(|m| o.windows(m.len()).any(|w| w == *m)))
        {
            l.push(f.file_name().unwrap().to_string_lossy().into_owned());
        }
    }
    l
}
const SECRET: &str = "Capucine-Secrète";
/// Tout ce que le logiciel sait laisser derrière lui.
fn poste_plein() -> Poste {
    let mut d = nomme(&dossier_b(), SECRET);
    d.reglages = dossier_a().reglages;
    let a = Poste::avec(
        &d,
        Some(&d),
        &[(cle(2025, 1, Face::Recto), photo(1, 90_000))],
    );
    a.copier("a.abbmat").unwrap();
    a.base()
        .ecrire_identite(&Identite {
            prenom: format!("{SECRET} 2").try_into().unwrap(),
            nom: d.nom.clone(),
            employeur: d.employeur.clone(),
        })
        .unwrap();
    a.restaurer("a.abbmat").unwrap();
    let base = fs::read(a.donnees().join(FICHIER)).unwrap();
    for n in [
        "donnees-abimees-000001.sqlite",
        "donnees-perdues-1-v1.sqlite",
        "donnees-journal-ecarte-1.wal",
        "donnees-avant-montee-v1.sqlite",
        "donnees-copie.partiel",
    ] {
        fs::write(a.donnees().join(n), &base).unwrap();
    }
    fs::write(
        a.donnees().join("copies.json"),
        format!("{{\"derniere\":{{\"nomFichier\":\"{SECRET}\",\"octets\":1,\"le\":\"x\"}}}}"),
    )
    .unwrap();
    a
}
fn effacer(a: &Poste) -> Resultat<()> {
    let travail = a.donnees().join("provisoire");
    fs::create_dir_all(&travail).unwrap();
    fs::write(travail.join("ouverte-1.sqlite"), SECRET).unwrap();
    Base::tout_effacer(&mut None, &a.donnees(), &travail)
}
fn est_vide(a: &Poste) {
    let marque = photo(1, 90_000)[40_000..40_064].to_vec();
    assert_eq!(
        contient(&a.donnees(), &[SECRET.as_bytes(), &marque]),
        [""; 0]
    );
    let (d, reprise, photos) = a.etat();
    assert!(
        d.prenom.as_str().is_empty()
            && d.mois.is_empty()
            && d.enfants.is_empty()
            && reprise.is_none()
            && photos.is_empty()
    );
    // Seules la taille du texte et les animations restent ; le reste est celui d'une base neuve.
    let neuf = Poste::neuf().etat().0;
    let mut attendus = neuf.reglages.clone();
    attendus.taille_texte = dossier_a().reglages.taille_texte;
    attendus.animations = dossier_a().reglages.animations;
    assert_eq!(d.reglages, attendus);
    assert_ne!(
        d.reglages,
        dossier_a().reglages,
        "l'essai doit pouvoir échouer"
    );
    assert_eq!(
        (d.fiche_employeur, d.modules, d.donnees_modules),
        (neuf.fiche_employeur, neuf.modules, neuf.donnees_modules)
    );
    let noms: Vec<_> = a
        .noms("")
        .into_iter()
        .filter(|n| !n.starts_with("journal-technique"))
        .collect();
    assert_eq!(noms, ["donnees.sqlite", "donnees.temoin", "donnees.verrou"]);
}

#[test]
fn tout_effacer_ne_laisse_rien() {
    let a = poste_plein();
    assert!(contient(&a.donnees(), &[SECRET.as_bytes()]).len() >= 6);
    effacer(&a).unwrap();
    est_vide(&a);
    assert!(!a.annuler());
    // La copie faite ailleurs, elle, n'est pas touchée.
    a.restaurer("a.abbmat").unwrap();
    assert_eq!(a.etat().0.prenom.as_str(), SECRET);
}

#[test]
fn effacement_fini_a_la_prochaine_ouverture() {
    let a = poste_plein();
    // Un dossier ne s'efface pas comme un fichier : il tient la place d'un fichier encore utilisé.
    let tenu = a.donnees().join("donnees-abimees-000009.sqlite");
    fs::create_dir(&tenu).unwrap();
    let e = effacer(&a).unwrap_err();
    assert!(e.message.contains("prochaine ouverture"), "{}", e.message);
    assert!(a.etat().0.mois.is_empty());
    fs::remove_dir(&tenu).unwrap();
    est_vide(&a);
}

// --- Coupures brutales : un second programme travaille, on le tue.

const FILS: &str = "ABASSMAT_ESSAI_COPIES";
fn lancer(role: &str, lieu: &Path) -> Child {
    let mut c = Command::new(std::env::current_exe().unwrap());
    c.args(["--exact", "programme_fils", "--nocapture"])
        .env(FILS, role)
        .env("ABASSMAT_ESSAI_LIEU", lieu);
    c.stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .unwrap()
}
fn attendre_pret(fils: &mut Child) {
    attendre_mot(fils, "PRET");
}
fn attendre_mot(fils: &mut Child, mot: &str) {
    let mut lignes = BufReader::new(fils.stdout.as_mut().unwrap()).lines();
    assert!(
        lignes.any(|l| l.unwrap() == mot),
        "le fils n'a pas dit {mot}"
    );
}

#[test]
fn programme_fils() {
    let Some(role) = std::env::var_os(FILS) else {
        return;
    };
    let lieu = PathBuf::from(std::env::var_os("ABASSMAT_ESSAI_LIEU").unwrap());
    let (donnees, travail) = (lieu.join("données"), lieu.join("provisoire"));
    println!("\nPRET");
    match role.to_str().unwrap() {
        "copier" => loop {
            let p = Base::ouvrir(&donnees)
                .unwrap()
                .preparer_copie(&travail)
                .unwrap();
            livrer(&p, &lieu.join("clé/copie.abbmat")).unwrap();
        },
        "effacer" => {
            let _ = Base::tout_effacer(&mut None, &donnees, &donnees.join("provisoire"));
        }
        "restaurer" => {
            let copies = ["a", "b"]
                .map(|n| controler(&lieu.join(format!("clé/{n}.abbmat")), &travail).unwrap());
            let mut base = None;
            println!("\nBOUCLE");
            loop {
                for c in &copies {
                    Base::restaurer(&mut base, &donnees, &travail, c).unwrap();
                }
                Base::annuler_restauration(&mut base, &donnees, &travail).unwrap();
            }
        }
        // Les trois essais suivants tournent avec un vrai petit disque monté sur un des dossiers.
        "clé pleine" => {
            let p = Base::ouvrir(&donnees)
                .unwrap()
                .preparer_copie(&travail)
                .unwrap();
            fs::write(lieu.join("clé/copie.abbmat"), "ancienne").unwrap();
            assert_eq!(
                code(livrer(&p, &lieu.join("clé/copie.abbmat"))),
                Code::DisquePlein
            );
            assert_eq!(
                fs::read(lieu.join("clé/copie.abbmat")).unwrap(),
                b"ancienne"
            );
            assert_eq!(fs::read_dir(lieu.join("clé")).unwrap().count(), 1);
        }
        "travail plein" => {
            let b = Base::ouvrir(&donnees).unwrap();
            assert_eq!(code(b.preparer_copie(&travail)), Code::DisquePlein);
            assert_eq!(
                code(controler(&lieu.join("clé/a.abbmat"), &travail)),
                Code::DisquePlein
            );
        }
        // Assez de place pour ouvrir la base, pas pour en garder une copie.
        "données pleines" => {
            fs::copy(lieu.join("modèle.sqlite"), donnees.join(FICHIER)).unwrap();
            let avant = etat(&Base::ouvrir(&donnees).unwrap());
            for n in ["a", "b"] {
                let c = controler(&lieu.join(format!("clé/{n}.abbmat")), &travail).unwrap();
                assert_eq!(
                    code(Base::restaurer(&mut None, &donnees, &travail, &c)),
                    Code::DisquePlein
                );
                assert!(etat(&Base::ouvrir(&donnees).unwrap()) == avant);
            }
            assert!(!fs::read_dir(&donnees).unwrap().any(|f| f
                .unwrap()
                .file_name()
                .to_str()
                .unwrap()
                .starts_with("donnees-avant")));
        }
        autre => panic!("{autre}"),
    }
}

#[test]
fn coupure_pendant_une_copie() {
    let a = poste_a();
    a.copier("copie.abbmat").unwrap();
    let attendu = a.etat();
    for essai in 0..12u64 {
        let mut fils = lancer("copier", a.lieu.path());
        attendre_pret(&mut fils);
        std::thread::sleep(Duration::from_millis(10 + essai * 37));
        fils.kill().unwrap();
        fils.wait().unwrap();
        let p = controler(&a.cle("copie.abbmat"), &a.travail()).unwrap();
        assert_eq!(p.resume.photos, 2);
        assert!(a.etat() == attendu);
    }
    a.copier("copie.abbmat").unwrap();
    assert_eq!(
        fs::read_dir(a.cle("")).unwrap().count(),
        1,
        "le reste de la coupure est effacé"
    );
}

#[test]
fn coupure_pendant_une_restauration() {
    let (a, b) = (poste_a(), poste_b());
    a.copier("a.abbmat").unwrap();
    b.copier("b.abbmat").unwrap();
    fs::copy(b.cle("b.abbmat"), a.cle("b.abbmat")).unwrap();
    let (etat_a, etat_b) = (a.etat(), b.etat());
    let mut vus = [0, 0];
    // Un poste lent met plus de temps à atteindre le premier remplacement : on attend plus, jusqu'à avoir coupé des deux côtés.
    for essai in 0..60u64 {
        if essai >= 16 && vus[0] > 0 && vus[1] > 0 {
            break;
        }
        let mut fils = lancer("restaurer", a.lieu.path());
        // Les copies sont contrôlées : l'attente ne compte plus que des remplacements.
        attendre_mot(&mut fils, "BOUCLE");
        std::thread::sleep(Duration::from_millis(5 + essai * 41));
        assert!(
            fils.try_wait().unwrap().is_none(),
            "le fils s'est arrêté seul, essai {essai}"
        );
        fils.kill().unwrap();
        fils.wait().unwrap();
        let e = a.etat();
        assert!(e == etat_a || e == etat_b, "mélange, essai {essai}");
        vus[usize::from(e == etat_b)] += 1;
    }
    assert!(vus[0] > 0 && vus[1] > 0, "{vus:?}");
    a.annuler();
    let e = a.etat();
    assert!(e == etat_a || e == etat_b);
}

#[test]
fn coupure_pendant_l_effacement() {
    let (mut pleins, mut vides) = (0, 0);
    for essai in 0..14u64 {
        let a = poste_plein();
        let avant = a.etat();
        fs::create_dir_all(a.donnees().join("provisoire")).unwrap();
        let mut fils = lancer("effacer", a.lieu.path());
        attendre_pret(&mut fils);
        std::thread::sleep(Duration::from_millis(essai * 6));
        let _ = fils.kill(); // peut-être déjà fini
        fils.wait().unwrap();
        if a.etat() == avant {
            pleins += 1;
        } else {
            est_vide(&a);
            vides += 1;
        }
    }
    println!("{pleins} pleins, {vides} vides");
}

#[cfg(target_os = "linux")]
#[test]
fn disque_plein() {
    let essayer = |role: &str, dossier: &str, taille: &str| {
        let a = Poste::avec(
            &dossier_a(),
            None,
            &[(cle(2025, 1, Face::Recto), photo(1, 5_000_000))],
        );
        let b = poste_b();
        a.copier("a.abbmat").unwrap();
        b.copier("b.abbmat").unwrap();
        fs::copy(b.cle("b.abbmat"), a.cle("b.abbmat")).unwrap();
        fs::copy(
            a.donnees().join(FICHIER),
            a.lieu.path().join("modèle.sqlite"),
        )
        .unwrap();
        let ou = a.lieu.path().join(dossier);
        // Un espace à part, où un programme ordinaire peut monter un petit disque sans toucher à l'ordinateur.
        let mut c = Command::new("unshare");
        c.args([
            "-rm",
            "sh",
            "-c",
            r#"mount -t tmpfs -o size="$1" tmpfs "$2" || exit 77; shift 2; exec "$@""#,
            "sh",
            taille,
        ])
        .arg(ou);
        c.arg(std::env::current_exe().unwrap())
            .args(["--exact", "programme_fils", "--nocapture"]);
        let r = c
            .env(FILS, role)
            .env("ABASSMAT_ESSAI_LIEU", a.lieu.path())
            .output()
            .unwrap();
        if r.status.code() == Some(77) || !String::from_utf8_lossy(&r.stdout).contains("PRET") {
            println!("petit disque impossible ici, essai « {role} » non fait");
            return;
        }
        assert!(
            r.status.success(),
            "{role} : {}{}",
            String::from_utf8_lossy(&r.stdout),
            String::from_utf8_lossy(&r.stderr)
        );
        println!("« {role} » fait");
    };
    essayer("clé pleine", "clé", "3m");
    essayer("travail plein", "provisoire", "3m");
    essayer("données pleines", "données", "7m");
}
