# Contribuer

Merci de contribuer à MermaidForge.

## Signaler un défaut

Consulter d’abord les [issues](https://github.com/drissman/MermaidForge/issues). Une nouvelle issue doit préciser :

- version de MermaidForge et système ;
- code Mermaid minimal reproduisant le problème, sans donnée sensible ;
- comportement attendu et obtenu ;
- message d’erreur et captures utiles.

Ne pas joindre de diagrammes internes ou secrets. L’application n’envoie aucune donnée à un service de conversion et ne doit pas en introduire sans décision explicite.

## Préparer une modification

```bash
git clone https://github.com/drissman/MermaidForge.git
cd MermaidForge
npm ci
npm run tauri:dev
```

Créer une branche courte :

```bash
git checkout -b fix/mon-correctif
```

## Règles de code

- Conserver le rendu entièrement local.
- Écrire un test avant chaque correction ou nouveau comportement et vérifier son échec initial.
- Valider les extensions, tailles, formats et chemins côté Rust.
- Ne jamais écraser silencieusement un export existant.
- Utiliser `Result` et des messages d’erreur français et actionnables.
- Typer les entrées TypeScript et conserver les contrôles de dimensions.
- Ne pas ajouter de dépendance sans nécessité et revue de licence.

## Vérifications avant revue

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

Tester également l’interface réelle pour toute modification du rendu : SVG, PNG, thème, dimensions, erreur de syntaxe et lot.

## Commits et pull requests

Utiliser des préfixes explicites : `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.

Exemple :

```text
fix(export): préserver les fichiers lors d’un lot rapide
```

La pull request doit décrire le comportement, les preuves d’exécution, les limites restantes et les changements de dépendances. Mettre à jour `CHANGELOG.md` et la documentation concernée.

En contribuant, vous acceptez que votre travail soit distribué sous la [licence MIT](LICENSE).
