# Changelog

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/) et le versionnage sémantique.

## [1.1.0] - 2026-12-30

### Changé

- Remplacement complet du service distant `mermaid.ink` par Mermaid.js 13 embarqué.
- Rendu et exports réalisés localement dans la WebView Tauri, hors ligne.
- Mise à niveau de Tauri, Vite, TypeScript et des outils de développement.
- Passage du backend Rust à l’édition 2024.
- Interface francisée et modernisée, avec indication explicite du fonctionnement local.
- Documentation réécrite pour correspondre au code réellement distribué.

### Ajouté

- Aperçu local sans écriture de fichier.
- Cinq thèmes Mermaid, fond transparent ou coloré et dimensions contrôlées.
- Ouverture, enregistrement et glisser-déposer de sources `.mmd`.
- Conversion par lot ordonnée, progression, annulation et erreurs par fichier.
- Validation des signatures SVG/PNG, des extensions et des limites de taille.
- CSP restrictive et suppression des permissions et plugins inutilisés.
- Tests frontend et Rust, CI GitHub Actions et construction d’un artefact `.deb`.

### Corrigé

- Suppression des collisions de noms basées sur un timestamp à la seconde.
- Conservation des fichiers existants grâce à des suffixes atomiques `-2`, `-3`, etc.
- Suppression des modifications SVG par remplacement de chaînes.
- Conservation des proportions lorsqu’une seule dimension est fournie.
- Lecture des erreurs de dossier au lieu de les ignorer silencieusement.
- Correction des URL GitHub et suppression des guides décrivant des fonctions inexistantes.
- Mise à jour de l’arbre npm : zéro vulnérabilité signalée par `npm audit` lors de la release.

### Supprimé

- Dépendances runtime Reqwest, Tokio et OpenSSL liées à l’ancien service distant.
- Plugins Tauri Shell et FS inutilisés, Monaco, Zustand et autres dépendances frontend inutilisées.

## [1.0.0] - 2026-02-04

- Première version publique de MermaidForge.
- Interface Tauri/React et paquets Windows/Linux.
- Conversion SVG/PNG par le service distant `mermaid.ink`.
- Conversion de dossiers et réglages de dimensions, échelle et fond.

## [0.1.0] - 2026-02-03

- Initialisation du projet Tauri.
