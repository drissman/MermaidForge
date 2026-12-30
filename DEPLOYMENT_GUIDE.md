# Construction et publication

## Cibles vérifiées

La v1.1.0 est construite et installée sous Ubuntu 26.10 `amd64`. Tauri reste multiplateforme, mais chaque artefact Windows ou macOS doit être construit et testé sur son système cible avant publication.

## Préparer Ubuntu

```bash
sudo apt update
sudo apt install build-essential libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf
```

Installer Node.js 22.12+ et Rust stable, puis :

```bash
git clone https://github.com/drissman/MermaidForge.git
cd MermaidForge
npm ci
```

## Gates obligatoires

```bash
npm audit
npm run lint
npm run format:check
npm test
npm run build
cd src-tauri
cargo fmt --check
cargo test --locked
cargo clippy --locked --all-targets -- -D warnings
```

Les fichiers `package-lock.json` et `src-tauri/Cargo.lock` sont versionnés. Ne pas utiliser `npm install` ou `cargo update` juste avant une release sans réexaminer les changements de dépendances.

## Construire le `.deb`

Depuis la racine :

```bash
npm run tauri:build -- --bundles deb
```

Le paquet est produit dans :

```text
src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb
```

Vérifier sans installer :

```bash
dpkg-deb -f src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb
apt-get -s install ./src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb
```

Puis installer et tester :

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb
mermaidforge
```

Tests manuels minimaux : aperçu SVG, aperçu PNG, export, seconde exportation du même nom, ouverture `.mmd`, lot contenant un fichier valide et un fichier invalide. Aucune requête vers un service de conversion ne doit être nécessaire.

## Empreintes et release

```bash
sha256sum src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb \
  > MermaidForge_1.1.0_amd64.deb.sha256
```

Après revue et commit sur `main` :

```bash
git tag -a v1.1.0 -m "MermaidForge v1.1.0"
git push origin main v1.1.0
gh release create v1.1.0 \
  src-tauri/target/release/bundle/deb/MermaidForge_1.1.0_amd64.deb \
  MermaidForge_1.1.0_amd64.deb.sha256 \
  --title "MermaidForge v1.1.0" \
  --generate-notes
```

Ne joindre que les artefacts réellement construits et testés. Ne pas republier d’anciens binaires Windows sous le numéro de la nouvelle version.

## CI

`.github/workflows/ci.yml` exécute les mêmes contrôles sous Ubuntu 24.04 et publie le `.deb` comme artefact de workflow. Une release GitHub reste une action explicite.
