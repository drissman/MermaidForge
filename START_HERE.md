# MermaidForge — point de départ

Version actuelle : **1.1.0**.

MermaidForge convertit du code Mermaid en SVG ou PNG entièrement dans la WebView Tauri. Aucun code n’est transmis à `mermaid.ink` ou à un autre service de conversion.

## Je veux utiliser l’application

Lire [QUICKSTART.md](QUICKSTART.md).

```bash
sudo apt install ./MermaidForge_1.1.0_amd64.deb
mermaidforge
```

## Je veux développer

Lire [README.md](README.md) et [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
npm ci
npm run tauri:dev
```

## Je veux produire une release

Lire [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## Structure réelle

- `src/App.tsx` : interface et lots.
- `src/lib/diagram.ts` : moteur Mermaid local.
- `src-tauri/src/main.rs` : commandes Tauri.
- `src-tauri/src/storage.rs` : stockage validé et sans écrasement.
- `.github/workflows/ci.yml` : tests, lint et paquet Debian.

Les fonctionnalités non présentes dans ces sources — CLI, PDF, API SOLARIS, surveillance de fichiers ou mode portable — ne sont pas annoncées comme disponibles.
