//! Copies « .abbmat » : format, contrôle, pannes et restauration.
#![allow(clippy::unwrap_used)]

use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use abassmat_lib::base::modele::*;
use abassmat_lib::base::{controler, livrer, nom_propose, Base, Code, CopieFaite, Resultat, FICHIER, MONTEES};
use rusqlite::Connection;
use sha2::{Digest, Sha256};

fn dossier_a() -> Dossier {
    serde_json::from_str(include_str!("jeux/gros-dossier.json")).unwrap()
}
fn dossier_b() -> Dossier {
    serde_json::from_str(include_str!("jeux/version-1.json")).unwrap()
}
fn cle(annee: i64, mois: i64, face: Face) -> ReferencePhoto {
    let modifie_le = "2026-12-26T08:00:00.000Z".to_owned().try_into().unwrap();
    ReferencePhoto { annee: annee.try_into().unwrap(), mois: mois.try_into().unwrap(), face, modifie_le }
}
fn photo(graine: u32, octets: usize) -> Vec<u8> {
    let mut x = graine;
    let suite = std::iter::repeat_with(move || {
        x = x.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        x.to_be_bytes()[0]
    });
    b"\xff\xd8\xff".iter().copied().chain(suite).take(octets).collect()
}
fn code<T>(r: Resultat<T>) -> Code {
    let e = r.err().expect("une erreur était attendue");
    for interdit in ["/", "\\", "SQL", "sqlite", ".rs"] {
        // « 03/2026 » est un mois, pas un chemin.
        assert!(!e.message.replace("/20", "").contains(interdit), "message non affichable : {}", e.message);
    }
    e.code
}

/// Un ordinateur : son dossier de données, ses fichiers de travail, et une clé USB.
struct Poste {
    lieu: tempfile::TempDir,
}
type Etat = (Dossier, Option<Dossier>, Vec<(InfoPhoto, Vec<u8>)>);
impl Poste {
    fn neuf() -> Self {
        let p = Self { lieu: tempfile::tempdir().unwrap() };
        for d in ["provisoire", "clé"] {
            fs::create_dir(p.lieu.path().join(d)).unwrap();
        }
        p
    }
    fn avec(d: &Dossier, reprise: Option<&Dossier>, photos: &[(ReferencePhoto, Vec<u8>)]) -> Self {
        let p = Self::neuf();
        let mut b = p.base();
        match reprise {
            Some(r) => b.enregistrer_reprise(d, r).unwrap(),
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
    fn base(&self) -> Base {
        Base::ouvrir(&self.donnees()).unwrap()
    }
    fn etat(&self) -> Etat {
        etat(&self.base())
    }
    fn copier(&self, nom: &str) -> Resultat<CopieFaite> {
        livrer(&self.base().preparer_copie(&self.travail())?, &self.cle(nom))
    }
    fn restaurer(&self, nom: &str) -> Resultat<()> {
        let p = controler(&self.cle(nom), &self.travail())?;
        Base::restaurer(&mut None, &self.donnees(), &self.travail(), &p)
    }
    fn annuler(&self) -> bool {
        Base::annuler_restauration(&mut None, &self.donnees(), &self.travail()).unwrap()
    }
    fn noms(&self, debut: &str) -> Vec<String> {
        let mut l: Vec<_> = fs::read_dir(self.donnees()).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).filter(|n| n.starts_with(debut)).collect();
        l.sort();
        l
    }
}
fn etat(b: &Base) -> Etat {
    let photos = b.lister_photos().unwrap().into_iter().map(|i| {
        let contenu = b.lire_photo(i.annee, i.mois, i.face).unwrap();
        (i, contenu)
    });
    (b.lire_dossier().unwrap(), b.lire_base_reprise().unwrap(), photos.collect())
}
fn poste_a() -> Poste {
    Poste::avec(&dossier_a(), Some(&dossier_b()), &[(cle(2025, 1, Face::Recto), photo(1, 90_000)), (cle(2026, 12, Face::Verso), photo(2, 3))])
}
fn poste_b() -> Poste {
    Poste::avec(&dossier_b(), None, &[(cle(2025, 1, Face::Recto), photo(3, 50_000)), (cle(2025, 2, Face::Recto), photo(4, 700))])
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
    assert_eq!((faite.nom_fichier.as_str(), faite.octets), ("copie.abbmat", octets.len() as u64));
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
    assert_eq!(cx.query_row("SELECT count(*) FROM photo", [], |l| l.get::<_, i64>(0)).unwrap(), 2);
    assert_eq!(cx.query_row("SELECT count(*) FROM etat_avant", [], |l| l.get::<_, i64>(0)).unwrap(), 0);

    let p = controler(&a.cle("copie.abbmat"), &a.travail()).unwrap();
    let d = dossier_a();
    let vivants: Vec<_> = d.mois.iter().filter(|m| m.supprime_le.is_none()).collect();
    assert_eq!(p.resume.faite_le, faite.le);
    assert_eq!((p.resume.photos, p.resume.annees.as_slice()), (2, &[2025, 2026, 2027][..]));
    assert_eq!(p.resume.mois_clotures, vivants.iter().filter(|m| m.cloture).count());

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
    let places = (0..100).step_by(7).chain((100..n - 80).step_by(9001)).chain(n - 80..n);
    for place in places {
        let mut x = bonne.clone();
        x[place] ^= 0b11;
        let c = essayer(&x);
        // Seul le chiffre de version du format, s'il devient plus grand, se lit « version plus récente ».
        assert!(c == Code::FichierAbime || (place == n - 65 && c == Code::VersionRecente), "octet {place} : {c:?}");
    }
    for reste in [n - 1, n - 79, n - 80, n - 81, n / 2, 4096, 1000, 0] {
        assert_eq!(essayer(&bonne[..reste]), Code::FichierAbime, "coupé à {reste}");
    }
    assert_eq!(essayer(&[&bonne[..], b"x"].concat()), Code::FichierAbime, "un octet en trop");
    for faux in [&b"bonjour"[..], &b"une photo ou un texte quelconque ".repeat(50)] {
        assert_eq!(essayer(faux), Code::Autre);
    }
    // La base du logiciel ou une autre base SQLite n'est pas une copie.
    assert_eq!(code(controler(&a.donnees().join(FICHIER), &a.travail())), Code::Autre);
    assert_eq!(code(controler(&a.cle("absent.abbmat"), &a.travail())), Code::Introuvable);
    // Un dossier : Windows refuse de l'ouvrir, les autres systèmes refusent de le lire.
    assert!(matches!(code(controler(&a.cle(""), &a.travail())), Code::Autre | Code::LectureSeule));
    assert!(a.etat() == avant);
    let restes: Vec<_> = fs::read_dir(a.travail()).unwrap().map(|f| f.unwrap().file_name()).collect();
    assert_eq!(restes, ["copie-a-ecrire.sqlite"], "aucun reste d'un contrôle raté");
}

fn modifier(de: &Path, sql: &str) -> Vec<u8> {
    let t = tempfile::NamedTempFile::new().unwrap();
    let octets = fs::read(de).unwrap();
    fs::write(t.path(), &octets[..octets.len() - 80]).unwrap();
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
    assert_eq!(essayer(&sceller(&modifier(&de, "PRAGMA user_version = 3; ALTER TABLE mois ADD COLUMN futur TEXT;"), b'1')), Code::VersionRecente);
    assert_eq!(essayer(&sceller(&modifier(&de, ""), b'2')), Code::VersionRecente);
    for sql in [
        "PRAGMA user_version = 0;",
        "DROP TABLE creneau;",
        "UPDATE photo SET contenu = x'ffd8ff00' WHERE annee = 2025;",
        "PRAGMA foreign_keys = OFF; DELETE FROM enfant;",
        "PRAGMA ignore_check_constraints = ON; UPDATE mois SET net_imposable_centimes = -5;",
        "UPDATE reprise SET base = '{\"version\":1}';",
    ] {
        assert_eq!(essayer(&sceller(&modifier(&de, sql), b'1')), Code::FichierAbime, "{sql}");
    }
    assert!(a.etat() == avant);
    assert!(a.noms("donnees-avant-restauration").is_empty());

    // Copie d'une version 1 : montée en version à part, le fichier choisi ne change pas.
    let vieille = sceller(include_bytes!("jeux/version-1.sqlite"), b'1');
    fs::write(a.cle("v1.abbmat"), &vieille).unwrap();
    a.restaurer("v1.abbmat").unwrap();
    let (d, reprise, photos) = a.etat();
    assert!(d == dossier_b() && reprise.is_none() && photos.len() == 1);
    assert!(fs::read(a.cle("v1.abbmat")).unwrap() == vieille);
    assert_eq!(MONTEES.len(), 2, "nouvelle version : ajouter ici une copie de la version 2");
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
    let i = Identite { prenom: "Après".to_owned().try_into().unwrap(), nom: etat_a.0.nom.clone(), employeur: etat_a.0.employeur.clone() };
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
    assert_eq!(b.noms("donnees-avant-restauration").len(), 2, "place bornée");
    // L'état gardé a été effacé à la main : rien à remettre, rien ne change.
    for n in b.noms("donnees-avant-restauration") {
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
    b.ecrire_photo(cle(2026, 2, Face::Recto), &photo(9, 5000)).unwrap();
    let vrai_journal = fs::read(&journal).unwrap();
    drop(b);
    let mut octets = fs::read(&base).unwrap();
    octets[4096..40_960].fill(0xa5);
    for (contenu, a_cote) in [(octets, vrai_journal.clone()), (vec![], vec![7; 28]), (vec![1; 9000], vrai_journal)] {
        fs::write(&base, &contenu).unwrap();
        fs::write(&journal, &a_cote).unwrap();
        assert_eq!(code(Base::ouvrir(&a.donnees())), Code::FichierAbime);
        a.restaurer("a.abbmat").unwrap();
        assert!(a.etat() == attendu);
        let gardee = a.noms("donnees-abimees").into_iter().rfind(|n| n.ends_with(".sqlite")).unwrap();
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
    cx.execute_batch("PRAGMA user_version = 3").unwrap();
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
    a.base().ecrire_photo(cle(2026, 3, Face::Recto), &photo(5, 2000)).unwrap();
    a.copier("même nom.abbmat").unwrap();
    a.copier("autre.abbmat").unwrap();
    assert!(fs::read(a.cle("même nom.abbmat")).unwrap() != premiere);
    for n in ["même nom.abbmat", "autre.abbmat"] {
        assert_eq!(controler(&a.cle(n), &a.travail()).unwrap().resume.photos, 3);
    }
    // Une photo altérée sur l'ordinateur ne passe pas inaperçue, et le message dit laquelle.
    let mut octets = fs::read(a.donnees().join(FICHIER)).unwrap();
    let place = octets.windows(20).position(|f| f == &photo(5, 2000)[100..120]).unwrap();
    octets[place] ^= 1;
    fs::write(a.donnees().join(FICHIER), octets).unwrap();
    let e = a.copier("autre.abbmat").unwrap_err();
    assert!(e.message.contains("03/2026, recto"), "{}", e.message);
    assert_eq!(controler(&a.cle("autre.abbmat"), &a.travail()).unwrap().resume.photos, 3, "l'ancienne copie reste");
}

#[test]
fn trois_cent_soixante_photos() {
    let photos: Vec<_> = (0..360u32)
        .map(|n| {
            let (annee, mois) = (2012 + i64::from(n / 24), i64::from(n / 2 % 12) + 1);
            (cle(annee, mois, if n % 2 == 0 { Face::Recto } else { Face::Verso }), photo(n, 30_000 + n as usize * 100))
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
        ("A/B\\C:D*E?F\"G<H>I|J\u{0}\n K", "AB'assmat ABCDEFGHIJ K 2026-12-27.abbmat"),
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

// --- Coupures brutales : un second programme travaille, on le tue.

const FILS: &str = "ABASSMAT_ESSAI_COPIES";
fn lancer(role: &str, lieu: &Path) -> Child {
    let mut c = Command::new(std::env::current_exe().unwrap());
    c.args(["--exact", "programme_fils", "--nocapture"]).env(FILS, role).env("ABASSMAT_ESSAI_LIEU", lieu);
    c.stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap()
}
fn attendre_pret(fils: &mut Child) {
    let mut lignes = BufReader::new(fils.stdout.as_mut().unwrap()).lines();
    assert!(lignes.any(|l| l.unwrap() == "PRET"), "le fils n'a pas démarré");
}

#[test]
fn programme_fils() {
    let Some(role) = std::env::var_os(FILS) else { return };
    let lieu = PathBuf::from(std::env::var_os("ABASSMAT_ESSAI_LIEU").unwrap());
    let (donnees, travail) = (lieu.join("données"), lieu.join("provisoire"));
    println!("\nPRET");
    match role.to_str().unwrap() {
        "copier" => loop {
            let p = Base::ouvrir(&donnees).unwrap().preparer_copie(&travail).unwrap();
            livrer(&p, &lieu.join("clé/copie.abbmat")).unwrap();
        },
        "restaurer" => {
            let copies = ["a", "b"].map(|n| controler(&lieu.join(format!("clé/{n}.abbmat")), &travail).unwrap());
            let mut base = None;
            loop {
                for c in &copies {
                    Base::restaurer(&mut base, &donnees, &travail, c).unwrap();
                }
                Base::annuler_restauration(&mut base, &donnees, &travail).unwrap();
            }
        }
        // Les trois essais suivants tournent avec un vrai petit disque monté sur un des dossiers.
        "clé pleine" => {
            let p = Base::ouvrir(&donnees).unwrap().preparer_copie(&travail).unwrap();
            fs::write(lieu.join("clé/copie.abbmat"), "ancienne").unwrap();
            assert_eq!(code(livrer(&p, &lieu.join("clé/copie.abbmat"))), Code::DisquePlein);
            assert_eq!(fs::read(lieu.join("clé/copie.abbmat")).unwrap(), b"ancienne");
            assert_eq!(fs::read_dir(lieu.join("clé")).unwrap().count(), 1);
        }
        "travail plein" => {
            let b = Base::ouvrir(&donnees).unwrap();
            assert_eq!(code(b.preparer_copie(&travail)), Code::DisquePlein);
            assert_eq!(code(controler(&lieu.join("clé/a.abbmat"), &travail)), Code::DisquePlein);
        }
        // Assez de place pour ouvrir la base, pas pour en garder une copie.
        "données pleines" => {
            fs::copy(lieu.join("modèle.sqlite"), donnees.join(FICHIER)).unwrap();
            let avant = etat(&Base::ouvrir(&donnees).unwrap());
            for n in ["a", "b"] {
                let c = controler(&lieu.join(format!("clé/{n}.abbmat")), &travail).unwrap();
                assert_eq!(code(Base::restaurer(&mut None, &donnees, &travail, &c)), Code::DisquePlein);
                assert!(etat(&Base::ouvrir(&donnees).unwrap()) == avant);
            }
            assert!(!fs::read_dir(&donnees).unwrap().any(|f| f.unwrap().file_name().to_str().unwrap().starts_with("donnees-avant")));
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
    assert_eq!(fs::read_dir(a.cle("")).unwrap().count(), 1, "le reste de la coupure est effacé");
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
        attendre_pret(&mut fils);
        std::thread::sleep(Duration::from_millis(60 + essai * 41));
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

#[cfg(target_os = "linux")]
#[test]
fn disque_plein() {
    let essayer = |role: &str, dossier: &str, taille: &str| {
        let a = Poste::avec(&dossier_a(), None, &[(cle(2025, 1, Face::Recto), photo(1, 5_000_000))]);
        let b = poste_b();
        a.copier("a.abbmat").unwrap();
        b.copier("b.abbmat").unwrap();
        fs::copy(b.cle("b.abbmat"), a.cle("b.abbmat")).unwrap();
        fs::copy(a.donnees().join(FICHIER), a.lieu.path().join("modèle.sqlite")).unwrap();
        let ou = a.lieu.path().join(dossier);
        // Un espace à part, où un programme ordinaire peut monter un petit disque sans toucher à l'ordinateur.
        let mut c = Command::new("unshare");
        c.args(["-rm", "sh", "-c", r#"mount -t tmpfs -o size="$1" tmpfs "$2" || exit 77; shift 2; exec "$@""#, "sh", taille]).arg(ou);
        c.arg(std::env::current_exe().unwrap()).args(["--exact", "programme_fils", "--nocapture"]);
        let r = c.env(FILS, role).env("ABASSMAT_ESSAI_LIEU", a.lieu.path()).output().unwrap();
        if r.status.code() == Some(77) || !String::from_utf8_lossy(&r.stdout).contains("PRET") {
            println!("petit disque impossible ici, essai « {role} » non fait");
            return;
        }
        assert!(r.status.success(), "{role} : {}{}", String::from_utf8_lossy(&r.stdout), String::from_utf8_lossy(&r.stderr));
        println!("« {role} » fait");
    };
    essayer("clé pleine", "clé", "3m");
    essayer("travail plein", "provisoire", "3m");
    essayer("données pleines", "données", "7m");
}
