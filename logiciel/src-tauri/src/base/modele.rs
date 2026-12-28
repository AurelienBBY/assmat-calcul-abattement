//! Reflet de src/core/modele.ts. Ces types ne peuvent contenir que des valeurs valables : le contrôle
//! se fait à la réception (serde) et à la lecture de la base (`FromSql`).

use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ToSql, ToSqlOutput, ValueRef};
use serde::{Deserialize, Serialize};

/// À tenir égal à `VERSION_DONNEES` de modele.ts (un essai le vérifie).
pub const VERSION_DONNEES: u32 = 2;

/// Pour qu'un champ absent soit refusé au lieu d'être pris pour « vide ».
fn requis<'de, D: serde::Deserializer<'de>, T: Deserialize<'de>>(
    d: D,
) -> Result<Option<T>, D::Error> {
    Option::deserialize(d)
}

fn illisible(message: String) -> FromSqlError {
    FromSqlError::Other(message.into())
}

/// Nombre entier entre deux bornes comprises.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "i64")]
pub struct Entier<const MIN: i64, const MAX: i64>(i64);
impl<const MIN: i64, const MAX: i64> TryFrom<i64> for Entier<MIN, MAX> {
    type Error = String;
    fn try_from(n: i64) -> Result<Self, String> {
        if (MIN..=MAX).contains(&n) {
            Ok(Self(n))
        } else {
            Err(format!("{n} n'est pas entre {MIN} et {MAX}"))
        }
    }
}
impl<const MIN: i64, const MAX: i64> Entier<MIN, MAX> {
    pub fn valeur(self) -> i64 {
        self.0
    }
}
impl<const MIN: i64, const MAX: i64> ToSql for Entier<MIN, MAX> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        self.0.to_sql()
    }
}
impl<const MIN: i64, const MAX: i64> FromSql for Entier<MIN, MAX> {
    fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
        i64::column_result(v)?.try_into().map_err(illisible)
    }
}

const UN_MILLION_D_EUROS: i64 = 100_000_000;
pub type Minutes = Entier<0, 1439>;
pub type Centimes = Entier<0, UN_MILLION_D_EUROS>;
pub type MontantSmic = Entier<1, UN_MILLION_D_EUROS>;
pub type ForfaitRepas = Entier<1, UN_MILLION_D_EUROS>;
pub type NumeroAnnee = Entier<2000, 2100>;
pub type NumeroMois = Entier<1, 12>;
pub type EnfantsMax = Entier<1, 12>;
pub type Declarant = Entier<1, 2>;

/// Texte libre dont la longueur, en caractères, est bornée.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct Texte<const MIN: usize, const MAX: usize>(String);
impl<const MIN: usize, const MAX: usize> TryFrom<String> for Texte<MIN, MAX> {
    type Error = String;
    fn try_from(t: String) -> Result<Self, String> {
        let n = t.chars().count();
        if (MIN..=MAX).contains(&n) {
            Ok(Self(t))
        } else {
            Err(format!("texte de {n} caractères"))
        }
    }
}
impl<const MIN: usize, const MAX: usize> Texte<MIN, MAX> {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}
impl<const MIN: usize, const MAX: usize> ToSql for Texte<MIN, MAX> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        self.0.to_sql()
    }
}
impl<const MIN: usize, const MAX: usize> FromSql for Texte<MIN, MAX> {
    fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
        String::column_result(v)?.try_into().map_err(illisible)
    }
}
pub type Libelle = Texte<0, 1000>;
pub type Id = Texte<1, 100>;
/// L'ancien outil a pu écrire d'autres formes qu'une date ISO : on garde ce qui est donné.
pub type Horodatage = Texte<1, 64>;

/// Vraie date du calendrier, « AAAA-MM-JJ ».
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct DateIso(String);
impl TryFrom<String> for DateIso {
    type Error = String;
    fn try_from(t: String) -> Result<Self, String> {
        if date_valable(t.as_bytes()) {
            Ok(Self(t))
        } else {
            Err(format!("date « {t} »"))
        }
    }
}
fn date_valable(t: &[u8]) -> bool {
    let [a, b, c, d, b'-', e, f, b'-', g, h] = t else {
        return false;
    };
    if ![a, b, c, d, e, f, g, h].iter().all(|x| x.is_ascii_digit()) {
        return false;
    }
    let n = |l: &[&u8]| l.iter().fold(0u32, |s, x| s * 10 + u32::from(**x - b'0'));
    let (annee, mois, jour) = (n(&[a, b, c, d]), n(&[e, f]), n(&[g, h]));
    let bissextile =
        annee.is_multiple_of(4) && !annee.is_multiple_of(100) || annee.is_multiple_of(400);
    let jours = match mois {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if bissextile => 29,
        2 => 28,
        _ => return false,
    };
    (1..=jours).contains(&jour)
}
impl ToSql for DateIso {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        self.0.to_sql()
    }
}
impl FromSql for DateIso {
    fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
        String::column_result(v)?.try_into().map_err(illisible)
    }
}

/// Ancien réglage des RTT, seulement conservé ; les demi-journées étaient possibles.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "f64")]
pub struct NombreJours(f64);
impl TryFrom<f64> for NombreJours {
    type Error = String;
    fn try_from(n: f64) -> Result<Self, String> {
        if (0.0..=366.0).contains(&n) {
            Ok(Self(n))
        } else {
            Err(format!("{n} jours"))
        }
    }
}
impl ToSql for NombreJours {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        self.0.to_sql()
    }
}
impl FromSql for NombreJours {
    fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
        f64::column_result(v)?.try_into().map_err(illisible)
    }
}

/// `BORNES.json` et `BORNES.jsonNiveaux` de contrat.ts.
const JSON_MAX: usize = 100_000;
const JSON_NIVEAUX: usize = 50;
/// Réglages ou données d'un module, gardés sans les comprendre.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "serde_json::Value")]
pub struct Json(serde_json::Value);
impl TryFrom<serde_json::Value> for Json {
    type Error = String;
    fn try_from(v: serde_json::Value) -> Result<Self, String> {
        let n = v.to_string().chars().count();
        if n > JSON_MAX || !tient(&v, JSON_NIVEAUX) {
            return Err(format!("contenu de module trop grand : {n} caractères"));
        }
        Ok(Self(v))
    }
}
/// Au plus `reste` listes ou objets l'un dans l'autre.
fn tient(v: &serde_json::Value, reste: usize) -> bool {
    use serde_json::Value::{Array, Object};
    let dedans = |x| reste > 0 && tient(x, reste - 1);
    match v {
        Array(l) => l.iter().all(dedans),
        Object(o) => o.values().all(dedans),
        _ => true,
    }
}
impl Json {
    pub fn est_vide(&self) -> bool {
        self.0.is_null()
    }
}
impl ToSql for Json {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(self.0.to_string().into())
    }
}
impl FromSql for Json {
    fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
        let v: serde_json::Value =
            serde_json::from_str(v.as_str()?).map_err(|e| illisible(e.to_string()))?;
        v.try_into().map_err(illisible)
    }
}

/// Liste fermée de mots, écrits à l'identique dans la base.
macro_rules! choix {
    ($nom:ident { $($cas:ident = $texte:literal),+ $(,)? }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        pub enum $nom { $(#[serde(rename = $texte)] $cas),+ }
        impl ToSql for $nom {
            fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
                Ok(match self { $(Self::$cas => $texte),+ }.into())
            }
        }
        impl FromSql for $nom {
            fn column_result(v: ValueRef<'_>) -> FromSqlResult<Self> {
                match v.as_str()? { $($texte => Ok(Self::$cas),)+ t => Err(illisible(format!("« {t} »"))) }
            }
        }
    };
}
choix!(MotifEnfant { Malade = "malade", Conges = "conges", Autre = "autre", Inconnu = "inconnu" });
choix!(MotifSansAccueil { Conges = "conges", Arret = "arret", Formation = "formation", Rtt = "rtt", Autre = "autre", Inconnu = "inconnu" });
choix!(MotifAbsence { Conges = "conges", Arret = "arret", Formation = "formation", Rtt = "rtt", Autre = "autre" });
choix!(RegleSmic { Janvier = "janvier", Jour = "jour" });
choix!(TailleTexte { Normale = "normale", Grande = "grande", TresGrande = "tres-grande" });
choix!(TypeEmployeur { Collectivite = "collectivite", Parents = "parents" });
choix!(IndemnitesEmployeur { APart = "a-part", Comprises = "comprises", Inconnu = "inconnu" });
choix!(Face { Recto = "recto", Verso = "verso" });
choix!(EtatPhoto { Attendue = "attendue", Reprise = "reprise", Ecartee = "ecartee" });
choix!(TypePhoto { Jpeg = "image/jpeg", Png = "image/png" });

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Creneau {
    #[serde(deserialize_with = "requis")]
    pub arrivee: Option<Minutes>,
    #[serde(deserialize_with = "requis")]
    pub depart: Option<Minutes>,
}
/// Du lundi au dimanche.
pub type Semaine = [Option<Creneau>; 7];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Periode {
    pub du: DateIso,
    #[serde(deserialize_with = "requis")]
    pub au: Option<DateIso>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Horaire {
    #[serde(deserialize_with = "requis")]
    pub du: Option<DateIso>,
    pub semaine: Semaine,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Enfant {
    pub id: Id,
    pub prenom: Libelle,
    #[serde(deserialize_with = "requis")]
    pub premier_jour: Option<DateIso>,
    #[serde(deserialize_with = "requis")]
    pub dernier_jour: Option<DateIso>,
    pub horaires: Vec<Horaire>,
    pub salaire_majore: Vec<Periode>,
    pub repas_fournis: Vec<Periode>,
    #[serde(deserialize_with = "requis")]
    pub ancien_id: Option<Id>,
    pub modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    pub supprime_le: Option<Horodatage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum QuiEstLa {
    Enfant {
        enfant: Id,
    },
    Relais {
        prenom: Libelle,
        #[serde(deserialize_with = "requis")]
        ancien_id: Option<Id>,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub enum Venue {
    Absent(MotifEnfant),
    Present(Vec<Creneau>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "PresenceEchangee", into = "PresenceEchangee")]
pub struct Presence {
    pub qui: QuiEstLa,
    pub venue: Venue,
}

/// Forme échangée avec les écrans : `motif` seulement si absent, `creneaux` seulement si présent.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct PresenceEchangee {
    qui: QuiEstLa,
    absent: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    motif: Option<MotifEnfant>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    creneaux: Option<Vec<Creneau>>,
}
impl TryFrom<PresenceEchangee> for Presence {
    type Error = &'static str;
    fn try_from(p: PresenceEchangee) -> Result<Self, Self::Error> {
        let venue = match (p.absent, p.motif, p.creneaux) {
            (true, Some(m), None) => Venue::Absent(m),
            (false, None, Some(c)) => Venue::Present(c),
            _ => return Err("présence contradictoire ou incomplète"),
        };
        Ok(Self { qui: p.qui, venue })
    }
}
impl From<Presence> for PresenceEchangee {
    fn from(p: Presence) -> Self {
        let (absent, motif, creneaux) = match p.venue {
            Venue::Absent(m) => (true, Some(m), None),
            Venue::Present(c) => (false, None, Some(c)),
        };
        Self {
            qui: p.qui,
            absent,
            motif,
            creneaux,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Jour {
    pub date: DateIso,
    #[serde(deserialize_with = "requis")]
    pub sans_accueil: Option<MotifSansAccueil>,
    pub confirme: bool,
    pub presences: Vec<Presence>,
    pub reunions: Vec<Creneau>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Mois {
    pub annee: NumeroAnnee,
    pub mois: NumeroMois,
    #[serde(deserialize_with = "requis")]
    pub net_imposable: Option<Centimes>,
    #[serde(deserialize_with = "requis")]
    pub indemnites: Option<Centimes>,
    pub presences_validees: bool,
    pub semaines_relues: Vec<DateIso>,
    pub cloture: bool,
    pub jours: Vec<Jour>,
    pub modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    pub supprime_le: Option<Horodatage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Rtt {
    pub actif: bool,
    #[serde(deserialize_with = "requis")]
    pub jours: Option<NombreJours>,
    pub du: DateIso,
    pub au: DateIso,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MontantsDeclares {
    pub recu: Centimes,
    pub abattement: Centimes,
    pub reste_imposable: Centimes,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Annee {
    pub annee: NumeroAnnee,
    pub declaree: bool,
    pub regle_smic: RegleSmic,
    #[serde(deserialize_with = "requis")]
    pub smic_impose: Option<MontantSmic>,
    #[serde(deserialize_with = "requis")]
    pub forfait_repas: Option<ForfaitRepas>,
    #[serde(deserialize_with = "requis")]
    pub rtt: Option<Rtt>,
    #[serde(deserialize_with = "requis")]
    pub montants_declares: Option<MontantsDeclares>,
    #[serde(deserialize_with = "requis")]
    pub employeur_declare: Option<TypeEmployeur>,
    #[serde(deserialize_with = "requis")]
    pub declarant_declare: Option<Declarant>,
    pub modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    pub supprime_le: Option<Horodatage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AbsencePrevue {
    pub id: Id,
    pub du: DateIso,
    pub au: DateIso,
    pub motif: MotifAbsence,
    pub modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    pub supprime_le: Option<Horodatage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SmicAjoute {
    pub du: DateIso,
    pub montant: MontantSmic,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Reglages {
    pub taille_texte: TailleTexte,
    pub animations: bool,
    /// « tableau » ou identifiant d'un module, peut-être inconnu ici.
    pub vue_saisie: Id,
    pub declarant: Declarant,
    #[serde(deserialize_with = "requis")]
    pub enfants_max: Option<EnfantsMax>,
    #[serde(rename = "chercherMisesAJour")]
    pub chercher_mises_a_jour: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Identite {
    pub prenom: Libelle,
    pub nom: Libelle,
    pub employeur: Libelle,
}

/// Ce que l'employeur change dans la lecture de la fiche de paie et dans les cases à remplir.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Employeur {
    #[serde(deserialize_with = "requis")]
    pub fiche: Option<Id>,
    #[serde(rename = "type", deserialize_with = "requis")]
    pub type_: Option<TypeEmployeur>,
    pub indemnites: IndemnitesEmployeur,
}

/// Un module inconnu de ce logiciel est gardé tel quel.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ModuleRegle {
    pub id: Id,
    pub actif: bool,
    pub reglages: Json,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DonneeModule {
    pub module: Id,
    pub cle: Id,
    /// Vide : la donnée est à retirer.
    pub valeur: Json,
    pub modifie_le: Horodatage,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Dossier {
    pub version: u32,
    pub prenom: Libelle,
    pub nom: Libelle,
    pub employeur: Libelle,
    pub fiche_employeur: Employeur,
    pub enfants: Vec<Enfant>,
    pub absences: Vec<AbsencePrevue>,
    pub smic_ajoutes: Vec<SmicAjoute>,
    pub reglages: Reglages,
    pub annees: Vec<Annee>,
    pub mois: Vec<Mois>,
    pub modules: Vec<ModuleRegle>,
    pub donnees_modules: Vec<DonneeModule>,
}

/// Dossier de la version 1, encore présent dans une base de reprise. Rendu tel quel : les écrans le mettent au format d'aujourd'hui
/// (src/core/versions.ts). Ici, seulement de quoi refuser un contenu abîmé.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[allow(dead_code)]
pub struct DossierVersion1 {
    version: Entier<1, 1>,
    prenom: Libelle,
    nom: Libelle,
    employeur: Libelle,
    enfants: Vec<EnfantVersion1>,
    absences: Vec<AbsencePrevue>,
    smic_ajoutes: Vec<SmicAjoute>,
    reglages: ReglagesVersion1,
    annees: Vec<AnneeVersion1>,
    mois: Vec<Mois>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[allow(dead_code)]
struct ReglagesVersion1 {
    taille_texte: TailleTexte,
    animations: bool,
    vue_saisie: Id,
    #[serde(rename = "chercherMisesAJour")]
    chercher_mises_a_jour: bool,
}
/// Sans l'employeur ni le déclarant du jour de la déclaration.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[allow(dead_code)]
struct AnneeVersion1 {
    annee: NumeroAnnee,
    declaree: bool,
    regle_smic: RegleSmic,
    #[serde(deserialize_with = "requis")]
    smic_impose: Option<MontantSmic>,
    #[serde(deserialize_with = "requis")]
    forfait_repas: Option<ForfaitRepas>,
    #[serde(deserialize_with = "requis")]
    rtt: Option<Rtt>,
    #[serde(deserialize_with = "requis")]
    montants_declares: Option<MontantsDeclares>,
    modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    supprime_le: Option<Horodatage>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[allow(dead_code)]
struct EnfantVersion1 {
    id: Id,
    prenom: Libelle,
    #[serde(deserialize_with = "requis")]
    premier_jour: Option<DateIso>,
    #[serde(deserialize_with = "requis")]
    dernier_jour: Option<DateIso>,
    horaires: Vec<HoraireVersion1>,
    salaire_majore: Vec<Periode>,
    repas_fournis: Vec<Periode>,
    #[serde(deserialize_with = "requis")]
    ancien_id: Option<Id>,
    modifie_le: Horodatage,
    #[serde(deserialize_with = "requis")]
    supprime_le: Option<Horodatage>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[allow(dead_code)]
struct HoraireVersion1 {
    #[serde(deserialize_with = "requis")]
    du: Option<DateIso>,
    semaine: [Option<Creneau>; 5],
}

/// Plusieurs écritures à faire en une seule fois ; une liste non donnée ne change rien.
#[derive(Debug, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Ensemble {
    pub enfants: Vec<Enfant>,
    pub absences: Vec<AbsencePrevue>,
    pub annees: Vec<Annee>,
    pub mois: Vec<Mois>,
    pub employeur: Option<Employeur>,
    /// Donnée, elle remplace toute la liste.
    pub modules: Option<Vec<ModuleRegle>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReferencePhoto {
    pub annee: NumeroAnnee,
    pub mois: NumeroMois,
    pub face: Face,
    pub modifie_le: Horodatage,
}

/// Photo vue par la dernière reprise de l'ancien outil.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PhotoReprise {
    pub annee: NumeroAnnee,
    pub mois: NumeroMois,
    pub face: Face,
    pub modifie_le: Horodatage,
    pub etat: EtatPhoto,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoPhoto {
    pub annee: NumeroAnnee,
    pub mois: NumeroMois,
    pub face: Face,
    #[serde(rename = "type")]
    pub type_: TypePhoto,
    pub octets: i64,
    pub modifie_le: Horodatage,
}
