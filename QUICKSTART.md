# Démarrage rapide

## Installer sur Ubuntu / Debian

1. Télécharger `MermaidForge_1.1.0_amd64.deb` depuis [Releases](https://github.com/drissman/MermaidForge/releases).
2. Installer :

```bash
sudo apt install ./MermaidForge_1.1.0_amd64.deb
```

3. Lancer **MermaidForge** depuis le menu des applications ou avec :

```bash
mermaidforge
```

## Premier diagramme

Le code d’exemple est déjà présent. Cliquer sur **Aperçu local**, puis **Exporter en SVG**.

Le fichier apparaît dans :

```text
~/.local/share/MermaidForge/outputs/
```

Le bouton **Dossier des exports** ouvre ce répertoire.

## Ouvrir et enregistrer une source

- **Ouvrir .mmd** : lit un fichier Mermaid existant.
- **Enregistrer** : écrit le code dans un fichier `.mmd`.
- Le code peut aussi être déposé directement dans l’éditeur.

Les sources doivent être en UTF-8 et ne pas dépasser 2 Mio.

## Choisir le rendu

- **SVG** : vectoriel, adapté aux documents et au redimensionnement.
- **PNG** : image matricielle produite localement.
- **Échelle** : utilisée quand aucune dimension personnalisée n’est saisie.
- **Largeur ou hauteur seule** : l’autre dimension conserve les proportions.
- **Largeur et hauteur** : les deux valeurs sont appliquées.
- **Transparent** : supprime le rectangle de fond ajouté à l’export.

## Convertir un dossier

1. Cliquer sur **Convertir un dossier**.
2. Choisir un dossier contenant des fichiers `.mmd`.
3. Suivre la progression et consulter les éventuelles erreurs.

Les fichiers sont traités dans l’ordre alphabétique. **Arrêter après le fichier** interrompt le lot sans supprimer les exports déjà produits.

## Problèmes courants

### Le diagramme est refusé

Corriger la syntaxe indiquée par Mermaid. Le niveau `strict` est volontairement appliqué pour éviter l’injection de contenu actif.

### Le PNG est refusé pour taille excessive

Réduire l’échelle ou les dimensions. Limite : 10 000 pixels par côté et 25 mégapixels.

### L’application ne démarre pas sous Linux

Vérifier les dépendances :

```bash
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
```

Sur les versions Ubuntu utilisant le paquet de transition GTK, APT résout automatiquement le nom `libgtk-3-0t64`.

## Depuis les sources

```bash
git clone https://github.com/drissman/MermaidForge.git
cd MermaidForge
npm ci
npm run tauri:dev
```

Consulter [README.md](README.md) pour les prérequis système et [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) pour produire une release.
