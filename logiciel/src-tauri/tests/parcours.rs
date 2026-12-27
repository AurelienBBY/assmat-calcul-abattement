//! Rejoue, sur la vraie base et par les vraies commandes (autorisations comprises), les demandes
//! enregistrées par tests/stockage.parcours.ts pendant la suite commune.
#![allow(clippy::unwrap_used)]

mod commun;

use std::path::{Path, PathBuf};

use commun::pareil;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{get_ipc_response, mock_builder, MockRuntime, INVOKE_KEY};
use tauri::webview::InvokeRequest;
use tauri::{App, Manager, WebviewWindow};

#[derive(Deserialize)]
struct Jeu {
    valeurs: Vec<Value>,
    parcours: Vec<Parcours>,
}
#[derive(Deserialize)]
struct Parcours {
    nom: String,
    etapes: Vec<Etape>,
}
#[derive(Deserialize)]
struct Etape {
    commande: String,
    donnees: usize,
    entete: Option<String>,
    reponse: Option<usize>,
    erreur: Option<String>,
}

struct Logiciel {
    app: App<MockRuntime>,
    fenetre: WebviewWindow<MockRuntime>,
}

impl Logiciel {
    fn demarrer(dossier: PathBuf) -> Self {
        let mut app = abassmat_lib::brancher(mock_builder(), Some(dossier)).build(abassmat_lib::contexte()).unwrap();
        #[allow(deprecated)] // Seul moyen d'ouvrir la fenêtre sans bloquer l'essai.
        app.run_iteration(|_, _| {});
        let fenetre = app.get_webview_window("main").unwrap();
        Self { app, fenetre }
    }

    fn demander(&self, commande: &str, corps: InvokeBody, entete: Option<&str>) -> Result<InvokeResponseBody, Value> {
        let mut headers = tauri::http::HeaderMap::new();
        if let Some(e) = entete {
            headers.insert("x-photo", e.parse().unwrap());
        }
        let demande = InvokeRequest {
            cmd: commande.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: self.fenetre.url().unwrap(),
            body: corps,
            headers,
            invoke_key: INVOKE_KEY.into(),
        };
        get_ipc_response(&self.fenetre, demande)
    }
}

/// Les photos sont résumées dans le jeu : début, taille, octet répété.
fn photo(v: &Value) -> Option<Vec<u8>> {
    let mut octets: Vec<u8> = serde_json::from_value(v.get("octets")?.clone()).ok()?;
    if let Some(taille) = v.get("taille") {
        let suite = u8::try_from(v["suite"].as_u64().unwrap()).unwrap();
        octets.resize(usize::try_from(taille.as_u64().unwrap()).unwrap(), suite);
    }
    Some(octets)
}

/// Gestes faits hors de la page. La clé USB est un dossier à côté des données.
fn geste(logiciel: &Logiciel, commande: &str, d: &Value, donnees: &Path, cle: &Path) {
    let fichier = |champ: &str| cle.join(d[champ].as_str().unwrap());
    match commande {
        "essai:choisir" => {
            let reponse = if d["nom"].is_null() { String::new() } else { fichier("nom").to_str().unwrap().to_owned() };
            std::fs::create_dir_all(donnees).unwrap();
            std::fs::write(donnees.join("essai-choix.txt"), reponse).unwrap();
        }
        "essai:doubleCliquer" => abassmat_lib::demander(logiciel.app.handle(), fichier("nom")),
        "essai:deposer" => {
            let mut octets = std::fs::read(fichier("modele")).unwrap();
            let n = octets.len();
            match d["genre"].as_str().unwrap() {
                "abime" => octets[n / 2] ^= 1,
                "autre" => octets = b"tout autre chose".repeat(100),
                "recente" => octets[n - 65] = b'2',
                autre => panic!("{autre}"),
            }
            std::fs::write(fichier("nom"), octets).unwrap();
        }
        autre => panic!("{autre}"),
    }
}

/// Une date, une taille et une référence ne peuvent pas être les mêmes des deux côtés.
fn masquer(v: &Value) -> Value {
    match v {
        Value::Object(o) => o
            .iter()
            .map(|(k, x)| (k.clone(), if ["ref", "octets", "le", "faiteLe", "gardeLe"].contains(&k.as_str()) { json!("…") } else { masquer(x) }))
            .collect(),
        Value::Array(l) => l.iter().map(masquer).collect(),
        _ => v.clone(),
    }
}
/// Références des copies ouvertes et des états gardés, dans l'ordre où elles sont rendues.
fn references(v: &Value) -> Vec<String> {
    match v {
        Value::Array(l) => l.iter().flat_map(references).collect(),
        _ => v["ref"].as_str().map(str::to_owned).into_iter().collect(),
    }
}

fn json(r: InvokeResponseBody) -> Value {
    match r {
        InvokeResponseBody::Json(t) => serde_json::from_str(&t).unwrap(),
        InvokeResponseBody::Raw(_) => panic!("réponse JSON attendue"),
    }
}

#[test]
fn la_vraie_base_repond_comme_la_memoire() {
    let jeu: Jeu = serde_json::from_str(include_str!("jeux/parcours.json")).unwrap();
    assert!(jeu.parcours.len() >= 26);
    for p in jeu.parcours {
        let lieu = tempfile::tempdir().unwrap();
        let (dossier, cle) = (lieu.path().join("données"), lieu.path().join("clé"));
        std::fs::create_dir(&cle).unwrap();
        let logiciel = Logiciel::demarrer(dossier.clone());
        let mut connues = std::collections::HashMap::new();
        for (n, e) in p.etapes.iter().enumerate() {
            let ou = format!("« {} », étape {n} ({})", p.nom, e.commande);
            let donnees = &jeu.valeurs[e.donnees];
            if e.commande.starts_with("essai:") {
                geste(&logiciel, &e.commande, donnees, &dossier, &cle);
                continue;
            }
            let mut donnees = donnees.clone();
            if let Some(vraie) = donnees.get("reference").and_then(|r| connues.get(&(e.commande.ends_with("_etat"), r.as_str().unwrap().to_owned()))) {
                donnees["reference"] = json!(vraie);
            }
            let corps = match photo(&donnees) {
                Some(octets) if e.commande == "ecrire_photo" => InvokeBody::Raw(octets),
                _ => InvokeBody::Json(donnees.clone()),
            };
            match (logiciel.demander(&e.commande, corps, e.entete.as_deref()), &e.erreur, e.reponse) {
                (Err(recue), Some(attendue), None) => {
                    // Un simple texte : refus de Tauri à la réception, que tauri.ts traduit par « autre ».
                    let code = if recue.is_string() { "autre" } else { recue["code"].as_str().unwrap() };
                    assert_eq!(code, attendue, "{ou} : {recue}");
                }
                (Ok(InvokeResponseBody::Raw(recue)), None, Some(r)) => {
                    assert!(photo(&jeu.valeurs[r]).unwrap() == recue, "{ou} : photo différente");
                }
                (Ok(recue), None, Some(r)) => {
                    let (mut recue, mut attendue) = (json(recue), jeu.valeurs[r].clone());
                    if e.commande.starts_with("copie_") {
                        let (genre, la) = (e.commande == "copie_etats", references(&attendue));
                        connues.extend(la.into_iter().map(|r| (genre, r)).zip(references(&recue)));
                        assert!(!recue.to_string().contains(lieu.path().to_str().unwrap()), "{ou} : un chemin est donné à la page");
                        (recue, attendue) = (masquer(&recue), masquer(&attendue));
                    }
                    assert!(pareil(&recue, &attendue), "{ou}\nattendu : {attendue}\nreçu : {recue}");
                }
                (recu, _, _) => panic!("{ou} : {recu:?}"),
            }
        }
    }
}

#[test]
fn une_photo_passe_aussi_par_la_voie_de_secours() {
    let dossier = tempfile::tempdir().unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    let entete = r#"{"annee":2026,"mois":1,"face":"recto","modifieLe":"x"}"#;
    logiciel.demander("ecrire_photo", InvokeBody::Json(json!([255, 216, 255, 1])), Some(entete)).unwrap();
    let ou = InvokeBody::Json(json!({ "annee": 2026, "mois": 1, "face": "recto" }));
    let InvokeResponseBody::Raw(lue) = logiciel.demander("lire_photo", ou, None).unwrap() else { panic!("octets bruts attendus") };
    assert_eq!(lue, [255, 216, 255, 1]);
    for (corps, entete) in [
        (json!([256]), Some(entete)),
        (json!({}), Some(entete)),
        (json!([255, 216, 255]), None),
        (json!([255, 216, 255]), Some(r#"{"annee":2026,"mois":13,"face":"recto","modifieLe":"x"}"#)),
    ] {
        assert!(logiciel.demander("ecrire_photo", InvokeBody::Json(corps), entete).is_err());
    }
}

#[test]
fn la_fenetre_s_ouvre_meme_si_la_base_est_abimee_et_chaque_commande_le_dit() {
    let dossier = tempfile::tempdir().unwrap();
    std::fs::write(dossier.path().join("donnees.sqlite"), "n'importe quoi").unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    for (commande, corps) in [("lire_dossier", json!({})), ("lister_photos", json!({})), ("ecrire_ensemble", json!({ "ensemble": {} }))] {
        let e = logiciel.demander(commande, InvokeBody::Json(corps), None).unwrap_err();
        assert_eq!(e["code"], "fichier-abime");
        assert!(e.get("cause").is_none(), "le détail technique reste de ce côté");
    }
}

#[test]
fn apres_deja_ouvert_la_demande_suivante_reessaie() {
    let dossier = tempfile::tempdir().unwrap();
    let autre = abassmat_lib::base::Base::ouvrir(dossier.path()).unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    let lire = || logiciel.demander("lire_dossier", InvokeBody::default(), None);
    assert_eq!(lire().unwrap_err()["code"], "deja-ouvert");
    drop(autre);
    assert!(lire().is_ok());
}

#[test]
fn seules_les_commandes_prevues_sont_permises() {
    let texte = |nom: &str| std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join(nom)).unwrap();
    let droits: Value = serde_json::from_str(&texte("capabilities/principale.json")).unwrap();
    let permises: Vec<_> = droits["permissions"].as_array().unwrap().iter().map(|p| p.as_str().unwrap().to_owned()).collect();
    let (du_cadre, permises): (Vec<_>, Vec<_>) = permises.into_iter().partition(|p| p.starts_with("core:"));
    assert_eq!(
        du_cadre,
        ["core:event:default", "core:window:allow-set-title", "core:window:allow-close", "core:window:allow-destroy"]
    );
    let prevues: Vec<_> = texte("build.rs")
        .lines()
        .filter_map(|l| l.trim().strip_prefix('"')?.strip_suffix("\",").map(|c| format!("allow-{}", c.replace('_', "-"))))
        .collect();
    assert_eq!(permises, prevues);
    let dossier = tempfile::tempdir().unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    for commande in ["plugin:window|close", "plugin:window|destroy"] {
        let corps = InvokeBody::Json(json!({ "label": "main" }));
        logiciel.demander(commande, corps, None).unwrap();
    }
    for commande in ["effacer_tout", "plugin:window|hide", "plugin:path|resolve_directory", "plugin:dialog|open", "plugin:dialog|save", "plugin:dialog|message"] {
        assert!(logiciel.demander(commande, InvokeBody::default(), None).is_err());
    }
}

#[test]
fn base_disparue_puis_depart_de_zero_demande() {
    let dossier = tempfile::tempdir().unwrap();
    std::fs::write(dossier.path().join("donnees.temoin"), "").unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    let code = |c| logiciel.demander(c, InvokeBody::default(), None).err().map(|e| e["code"].clone());
    assert_eq!(code("lire_dossier"), Some(json!("donnees-disparues")));
    assert_eq!(code("lire_dossier"), Some(json!("donnees-disparues")));
    assert_eq!(code("repartir_de_zero"), None);
    assert_eq!(code("lire_dossier"), None);
    assert_eq!(code("repartir_de_zero"), Some(json!("autre")));
}

#[test]
fn journal_technique_sans_donnee_ni_chemin_et_borne() {
    let dossier = tempfile::tempdir().unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    let mois = |date: &str| {
        json!({ "ensemble": { "mois": [{ "annee": 2026, "mois": 2, "netImposable": 98765, "indemnites": null, "presencesValidees": false, "semainesRelues": [], "cloture": false, "modifieLe": "x", "supprimeLe": null,
            "jours": [{ "date": date, "sansAccueil": null, "confirme": false, "reunions": [], "presences": [{ "qui": { "type": "enfant", "enfant": "Capucine" }, "absent": true, "motif": "malade" }] }] }] } })
    };
    for date in ["2026-02-02", "2025-07-14"] {
        logiciel.demander("ecrire_ensemble", InvokeBody::Json(mois(date)), None).unwrap_err();
    }
    let absente = json!({ "annee": 2026, "mois": 1, "face": "recto" });
    logiciel.demander("lire_photo", InvokeBody::Json(absente), None).unwrap_err();
    let chemin = dossier.path().join("journal-technique.txt");
    let journal = std::fs::read_to_string(&chemin).unwrap();
    assert_eq!(journal.lines().count(), 2, "{journal}");
    assert!(journal.contains("ecrire_ensemble : Autre, SQLite 787"), "{journal}");
    for secret in ["Capucine", "98765", "2025-07-14", "2026-02-02", dossier.path().to_str().unwrap()] {
        assert!(!journal.contains(secret), "{secret} dans : {journal}");
    }
    for _ in 0..1000 {
        abassmat_lib::base::noter(dossier.path(), &"é".repeat(2000));
    }
    let total: u64 = ["journal-technique.txt", "journal-technique-ancien.txt"]
        .iter()
        .map(|f| std::fs::metadata(dossier.path().join(f)).unwrap().len())
        .sum();
    assert!(total < 140 * 1024, "{total}");
}

#[test]
fn double_clic_avant_que_la_page_soit_prete() {
    let lieu = tempfile::tempdir().unwrap();
    let donnees = lieu.path().join("données");
    let logiciel = Logiciel::demarrer(donnees.clone());
    std::fs::create_dir_all(&donnees).unwrap();
    std::fs::write(donnees.join("essai-choix.txt"), lieu.path().to_str().unwrap()).unwrap();
    // Un dossier choisi : la copie y prend le nom proposé.
    let faite = json(logiciel.demander("copie_faire", InvokeBody::default(), None).unwrap());
    let nom = faite["nomFichier"].as_str().unwrap();
    assert!(nom.starts_with("AB'assmat 20") && nom.ends_with(".abbmat"), "{nom}");
    abassmat_lib::demander(logiciel.app.handle(), lieu.path().join(nom));
    let ouverte = json(logiciel.demander("copie_demandee", InvokeBody::default(), None).unwrap());
    assert_eq!(ouverte["nomFichier"], nom);
    assert_eq!(ouverte["resume"]["faiteLe"], faite["le"]);
    assert!(donnees.join("provisoire").exists());
    // Au démarrage suivant, les fichiers de travail d'un arrêt brutal sont effacés et la date est retrouvée.
    std::mem::forget(logiciel);
    let encore = Logiciel::demarrer(donnees.clone());
    assert!(!donnees.join("provisoire").exists());
    assert_eq!(json(encore.demander("copie_derniere", InvokeBody::default(), None).unwrap()), faite);
}

/// Un dossier de copie, comme l'ancien outil le laisse juste après qu'on l'a choisi.
fn dossier_ancien() -> (tempfile::TempDir, PathBuf, PathBuf) {
    let lieu = tempfile::tempdir().unwrap();
    let (donnees, copies) = (lieu.path().join("données"), lieu.path().join("Copie de secours"));
    for d in [&donnees, &copies] {
        std::fs::create_dir(d).unwrap();
    }
    std::fs::write(donnees.join("essai-choix.txt"), copies.to_str().unwrap()).unwrap();
    std::fs::write(copies.join("abattement-assmat-2025.json"), VRAIE).unwrap();
    (lieu, donnees, copies)
}
const VRAIE: &str = r#"{"format":"abmat-year","version":2,"year":2025,"months":{"0":{}}}"#;
fn preparer(logiciel: &Logiciel, annees: Value) -> Result<Value, Value> {
    logiciel.demander("copie_preparer_dossier", InvokeBody::Json(json!({ "annees": annees })), None).map(json)
}
fn noms(d: &Path) -> Vec<String> {
    let mut l: Vec<_> = std::fs::read_dir(d).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
    l.sort();
    l
}

#[test]
fn dossier_de_l_ancien_outil_prepare_sans_rien_remplacer() {
    let (lieu, donnees, copies) = dossier_ancien();
    let logiciel = Logiciel::demarrer(donnees.clone());
    std::fs::write(copies.join("photo.jpg"), "autre chose").unwrap();
    assert_eq!(preparer(&logiciel, json!([2026, 2025])).unwrap(), json!({ "nom": "Copie de secours", "crees": 3, "dejaLa": [2025], "aRetirer": [], "aTelecharger": [] }));
    assert_eq!(preparer(&logiciel, json!([2026, 2025])).unwrap()["crees"], 0);
    assert_eq!(noms(&copies), ["abattement-assmat-2025-fiches.json", "abattement-assmat-2025.json", "abattement-assmat-2026-fiches.json", "abattement-assmat-2026.json", "photo.jpg"]);
    assert_eq!(std::fs::read_to_string(copies.join("abattement-assmat-2025.json")).unwrap(), VRAIE);
    let lire = |nom: &str| serde_json::from_slice::<Value>(&std::fs::read(copies.join(nom)).unwrap()).unwrap();
    assert_eq!(lire("abattement-assmat-2026.json"), json!({ "format": "abmat-year", "version": 2, "year": 2026, "months": {}, "demande": true }));
    assert_eq!(lire("abattement-assmat-2026-fiches.json"), json!({ "format": "abmat-fiches", "version": 1, "year": 2026, "photos": {}, "demande": true }));
    assert!(preparer(&logiciel, json!([1999])).is_err());
    std::fs::write(donnees.join("essai-choix.txt"), "").unwrap();
    assert_eq!(preparer(&logiciel, json!([2026])).unwrap(), Value::Null);
    // Mauvais dossier, ou dossier parti : rien n'est écrit.
    let vide = lieu.path().join("Images");
    std::fs::create_dir(&vide).unwrap();
    std::fs::write(donnees.join("essai-choix.txt"), vide.to_str().unwrap()).unwrap();
    assert_eq!(preparer(&logiciel, json!([2026])).unwrap_err()["code"], "introuvable");
    assert!(noms(&vide).is_empty());
    std::fs::write(donnees.join("essai-choix.txt"), lieu.path().join("absent").to_str().unwrap()).unwrap();
    assert_eq!(preparer(&logiciel, json!([2026])).unwrap_err()["code"], "lecture-seule");
}

#[test]
fn fichiers_qui_generaient_l_ancien_outil_nommes_avant() {
    let (_lieu, donnees, copies) = dossier_ancien();
    let logiciel = Logiciel::demarrer(donnees);
    // Un mois seul : l'ancien outil le reprendrait même s'il est plus ancien que le sien.
    for (nom, texte) in [("abc.json", "{}"), ("mois.json", r#"{"year":2025,"monthIndex":3,"days":{}}"#), ("abattement-assmat-2021.json", ""), ("coupé.json", &VRAIE[..30])] {
        std::fs::write(copies.join(nom), texte).unwrap();
    }
    let avant = noms(&copies);
    let r = preparer(&logiciel, json!([2026, 2025])).unwrap();
    assert_eq!((r["crees"].clone(), r["aRetirer"].clone()), (json!(0), json!(["abattement-assmat-2021.json", "abc.json", "coupé.json", "mois.json"])));
    assert_eq!(noms(&copies), avant, "rien n'est posé tant qu'ils sont là");
}

/// Dossier iCloud ou OneDrive : ce qui n'est pas encore sur l'ordinateur est nommé, jamais ouvert, et rien n'est posé.
#[test]
fn fichiers_pas_encore_telecharges_nommes_avant() {
    let (_lieu, donnees, copies) = dossier_ancien();
    let logiciel = Logiciel::demarrer(donnees);
    std::fs::write(copies.join(".abattement-assmat-2024.json.icloud"), "bplist").unwrap();
    std::fs::write(copies.join(".Vacances.jpg.icloud"), "bplist").unwrap();
    let avant = noms(&copies);
    let r = preparer(&logiciel, json!([2026, 2025, 2024])).unwrap();
    assert_eq!((r["crees"].clone(), r["aTelecharger"].clone()), (json!(0), json!(["abattement-assmat-2024.json"])));
    assert_eq!(noms(&copies), avant);
    // Aucun autre fichier : c'est peut-être le bon dossier, rien ne permet encore de le refuser.
    std::fs::remove_file(copies.join("abattement-assmat-2025.json")).unwrap();
    assert_eq!(preparer(&logiciel, json!([2026])).unwrap()["aTelecharger"], json!(["abattement-assmat-2024.json"]));
    std::fs::rename(copies.join(".abattement-assmat-2024.json.icloud"), copies.join("abattement-assmat-2024.json")).unwrap();
    std::fs::write(copies.join("abattement-assmat-2024.json"), VRAIE).unwrap();
    assert_eq!(preparer(&logiciel, json!([2026])).unwrap()["crees"], 2);
}

/// Sous Windows, un fichier resté en ligne garde son nom : seul un attribut le dit.
#[cfg(windows)]
#[test]
fn fichier_en_ligne_sous_windows() {
    use std::os::windows::fs::OpenOptionsExt;
    const HORS_LIGNE: u32 = 0x1000;
    let (_lieu, donnees, copies) = dossier_ancien();
    let mut f = std::fs::File::options().write(true).create_new(true).attributes(HORS_LIGNE).open(copies.join("abattement-assmat-2024.json")).unwrap();
    std::io::Write::write_all(&mut f, VRAIE.as_bytes()).unwrap();
    drop(f);
    let r = preparer(&Logiciel::demarrer(donnees), json!([2026])).unwrap();
    assert_eq!((r["crees"].clone(), r["aTelecharger"].clone()), (json!(0), json!(["abattement-assmat-2024.json"])));
}

#[cfg(target_os = "linux")]
#[test]
fn dossier_plein_sans_reste() {
    const ROLE: &str = "ABASSMAT_ESSAI_DOSSIER";
    if let Some(lieu) = std::env::var_os(ROLE).map(PathBuf::from) {
        let copies = lieu.join("Copie de secours");
        std::fs::write(copies.join("abattement-assmat-2025.json"), VRAIE).unwrap();
        std::fs::File::create(copies.join("bourre")).unwrap().set_len(0).unwrap();
        while std::fs::File::options().append(true).open(copies.join("bourre")).and_then(|mut f| std::io::Write::write_all(&mut f, &[0; 4096])).is_ok() {}
        let e = preparer(&Logiciel::demarrer(lieu.join("données")), json!([2026])).unwrap_err();
        assert_eq!(e["code"], "disque-plein");
        assert_eq!(noms(&copies), ["abattement-assmat-2025.json", "bourre"]);
        println!("PLEIN VU");
        return;
    }
    let (lieu, _, copies) = dossier_ancien();
    let mut c = std::process::Command::new("unshare");
    c.args(["-rm", "sh", "-c", r#"mount -t tmpfs -o size=64k tmpfs "$1" || exit 77; shift; exec "$@""#, "sh"]).arg(copies);
    let r = c.arg(std::env::current_exe().unwrap()).args(["--exact", "dossier_plein_sans_reste", "--nocapture"]).env(ROLE, lieu.path()).output().unwrap();
    if r.status.code() == Some(77) {
        println!("petit disque impossible ici");
        return;
    }
    let dit = String::from_utf8_lossy(&r.stdout);
    assert!(r.status.success() && (dit.contains("PLEIN VU") || !dit.contains("running")), "{dit}{}", String::from_utf8_lossy(&r.stderr));
}

#[test]
fn navigation_a_effacer_reprise_apres_une_coupure() {
    let dossier = tempfile::tempdir().unwrap();
    let repere = dossier.path().join("navigation.a-effacer");
    let logiciel = Logiciel::demarrer(dossier.path().into());
    logiciel.demander("tout_effacer", InvokeBody::default(), None).unwrap();
    assert!(!repere.exists());
    std::fs::write(&repere, "").unwrap();
    abassmat_lib::reprendre_navigation(logiciel.app.handle());
    assert!(!repere.exists());
}
