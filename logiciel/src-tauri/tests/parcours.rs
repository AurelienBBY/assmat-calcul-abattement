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
    _app: App<MockRuntime>,
    fenetre: WebviewWindow<MockRuntime>,
}

impl Logiciel {
    fn demarrer(dossier: PathBuf) -> Self {
        let mut app = abassmat_lib::brancher(mock_builder(), Some(dossier)).build(abassmat_lib::contexte()).unwrap();
        #[allow(deprecated)] // Seul moyen d'ouvrir la fenêtre sans bloquer l'essai.
        app.run_iteration(|_, _| {});
        let fenetre = app.get_webview_window("main").unwrap();
        Self { _app: app, fenetre }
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

fn json(r: InvokeResponseBody) -> Value {
    match r {
        InvokeResponseBody::Json(t) => serde_json::from_str(&t).unwrap(),
        InvokeResponseBody::Raw(_) => panic!("réponse JSON attendue"),
    }
}

#[test]
fn la_vraie_base_repond_comme_la_memoire() {
    let jeu: Jeu = serde_json::from_str(include_str!("jeux/parcours.json")).unwrap();
    assert!(jeu.parcours.len() >= 14);
    for p in jeu.parcours {
        let dossier = tempfile::tempdir().unwrap();
        let logiciel = Logiciel::demarrer(dossier.path().into());
        for (n, e) in p.etapes.iter().enumerate() {
            let ou = format!("« {} », étape {n} ({})", p.nom, e.commande);
            let donnees = &jeu.valeurs[e.donnees];
            let corps = match photo(donnees) {
                Some(octets) if e.commande == "ecrire_photo" => InvokeBody::Raw(octets),
                _ => InvokeBody::Json(donnees.clone()),
            };
            match (logiciel.demander(&e.commande, corps, e.entete.as_deref()), &e.erreur, e.reponse) {
                (Err(recue), Some(attendue), None) => assert_eq!(&recue["code"], attendue, "{ou}"),
                (Ok(InvokeResponseBody::Raw(recue)), None, Some(r)) => {
                    assert!(photo(&jeu.valeurs[r]).unwrap() == recue, "{ou} : photo différente");
                }
                (Ok(recue), None, Some(r)) => {
                    let (recue, attendue) = (json(recue), &jeu.valeurs[r]);
                    assert!(pareil(&recue, attendue), "{ou}\nattendu : {attendue}\nreçu : {recue}");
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
    let mut permises: Vec<_> = droits["permissions"].as_array().unwrap().iter().map(|p| p.as_str().unwrap().to_owned()).collect();
    permises.retain(|p| !p.starts_with("core:"));
    let prevues: Vec<_> = texte("build.rs")
        .lines()
        .filter_map(|l| l.trim().strip_prefix('"')?.strip_suffix("\",").map(|c| format!("allow-{}", c.replace('_', "-"))))
        .collect();
    assert_eq!(permises, prevues);
    let dossier = tempfile::tempdir().unwrap();
    let logiciel = Logiciel::demarrer(dossier.path().into());
    for commande in ["effacer_tout", "plugin:path|resolve_directory"] {
        assert!(logiciel.demander(commande, InvokeBody::default(), None).is_err());
    }
}
