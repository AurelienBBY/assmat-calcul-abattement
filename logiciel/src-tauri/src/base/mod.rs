//! Base de données, sans rien savoir de la fenêtre. Aucun calcul métier : on range et on rend.

mod copies;
mod ecriture;
mod erreur;
mod journal;
mod lecture;
pub mod modele;
mod ouverture;
mod photos;
mod restauration;
mod suivi;
mod trace;

pub use copies::{controler, livrer, nom_propose, CopieFaite, Preparee, ResumeCopie};
pub use erreur::{Code, Erreur, Resultat};
pub use ouverture::{insister, Base, FICHIER, MONTEES};
pub use photos::PHOTO_MAX;
pub use restauration::EtatGarde;
pub use suivi::{derniere_copie, noter_copie};
pub use trace::noter;
