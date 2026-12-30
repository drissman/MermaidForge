# MermaidForge

Convertisseur de diagrammes Mermaid vers SVG et PNG, fonctionnant entièrement en local.

[![Licence MIT](https://img.shields.io/badge/Licence-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/drissman/MermaidForge/actions/workflows/ci.yml/badge.svg)](https://github.com/drissman/MermaidForge/actions/workflows/ci.yml)

## Pourquoi MermaidForge ?

- **Aucun envoi de code sur Internet** : Mermaid.js est embarqué dans l’application.
- **Aucun service de conversion** : ni `mermaid.ink`, ni API distante, ni Chromium externe.
- **Desktop multiplateforme** : Tauri 2, Rust et React.
- **Ouverture hors ligne** après installation.

## Fonctionnalités v1.1.0

- Aperçu local SVG et PNG.
- Export SVG autonome et PNG rasterisé dans la WebView.
- Thèmes Mermaid : défaut, neutre, sombre, forêt et base.
- Échelle de 1 à 3, dimensions personnalisées et proportions conservées.
- Fond coloré ou transparent.
- Ouverture, enregistrement et glisser-déposer de fichiers `.mmd`.
- Conversion séquentielle d’un dossier, progression, annulation entre fichiers et erreurs détaillées.
- Noms de sortie nettoyés et suffixes anti-collision : aucun export précédent n’est écrasé.
- Raccourcis dans l’éditeur : `Ctrl+Entrée` pour exporter, `Ctrl+S` pour enregistrer la source.

## Installation sur Ubuntu / Debian

Télécharger `MermaidForge_1.1.0_amd64.deb` depuis les [releases](https://github.com/drissman/MermaidForge/releases), puis :

```bash
sudo apt install ./MermaidForge_1.1.0_amd64.deb
mermaidforge
```

Le paquet dépend de WebKit2GTK 4.1 et GTK 3, résolus automatiquement par APT.

Les exports sont enregistrés dans :

```text
~/.local/share/MermaidForge/outputs/
```

Sous Windows et macOS, le dossier local applicatif équivalent est utilisé.

## Utilisation

1. Coller du code Mermaid ou ouvrir un fichier `.mmd`.
2. Choisir le thème, le format, le fond et les dimensions.
3. Cliquer sur **Aperçu local** pour contrôler le rendu sans écrire de fichier.
4. Cliquer sur **Exporter** pour enregistrer le résultat.

Pour un lot, **Convertir un dossier** traite les fichiers `.mmd` présents directement dans le dossier choisi. La récursivité n’est pas activée. Un fichier invalide n’interrompt pas les autres conversions.

## Limites explicites

- Sources limitées à 2 Mio chacune.
- Exports limités à 50 Mio, 10 000 pixels par côté et 25 mégapixels.
- Le niveau de sécurité Mermaid `strict` peut désactiver certains liens ou interactions intégrés au diagramme.
- Pas d’export PDF, de CLI ou de surveillance automatique de fichiers dans cette version.

## Développement

Prérequis : Node.js 22.12+, npm 10+, Rust stable prenant en charge l’édition 2024.

```bash
git clone https://github.com/drissman/MermaidForge.git
cd MermaidForge
npm ci
npm run tauri:dev
```

Dépendances de compilation Ubuntu :

```bash
sudo apt install build-essential libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf
```

### Vérifications

```bash
npm run lint
npm test
npm run build
cd src-tauri
cargo fmt --check
cargo test --locked
cargo clippy --locked --all-targets -- -D warnings
```

### Construction du paquet Debian

```bash
npm run tauri:build -- --bundles deb
```

Résultat : `src-tauri/target/release/bundle/deb/`.

## Architecture

```text
src/
├── App.tsx                  Interface et orchestration des conversions
├── App.css                  Présentation responsive
└── lib/
    ├── diagram.ts           Mermaid local, SVG et rasterisation PNG
    └── diagram.test.ts      Tests des dimensions et limites
src-tauri/
└── src/
    ├── main.rs              Commandes Tauri et dossier applicatif
    └── storage.rs           Validation, lecture et écriture sans écrasement
```

Le navigateur intégré réalise le rendu. Rust ne fait aucune conversion distante : il valide les chemins, extensions, signatures SVG/PNG, tailles et écritures de fichiers. La CSP interdit les connexions autres que celles nécessaires à Tauri.

## Contribution et licence

Voir [CONTRIBUTING.md](CONTRIBUTING.md), [QUICKSTART.md](QUICKSTART.md) et [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

Projet sous [licence MIT](LICENSE), développé par Driss NAAMANE.
