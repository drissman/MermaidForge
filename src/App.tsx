import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  DiagramOptions,
  DiagramTheme,
  OutputFormat,
  RenderedDiagram,
  renderDiagram,
} from "./lib/diagram";
import { readDroppedFile } from "./lib/fileDrop";
import "./App.css";

interface ConversionResult {
  success: boolean;
  output_path?: string;
  error?: string;
}

interface SourceFile {
  path: string;
  stem: string | null;
  content: string | null;
  error: string | null;
}

interface Status {
  kind: "success" | "error" | "info";
  text: string;
}

interface BatchState {
  done: number;
  total: number;
  converted: number;
  failed: number;
}

const EXAMPLE = `flowchart TD
    A["Sources du projet"] --> B["Analyse locale"]
    B --> C{"Diagramme valide ?"}
    C -->|"Oui"| D["Export SVG ou PNG"]
    C -->|"Non"| E["Corriger le code"]
    E --> B`;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function optionalDimension(value: string): number | undefined {
  return value.trim() === "" ? undefined : Number(value);
}

function App() {
  const [mermaidCode, setMermaidCode] = useState(EXAMPLE);
  const [sourcePath, setSourcePath] = useState<string | null>(null);
  const [sourceStem, setSourceStem] = useState("diagramme");
  const [format, setFormat] = useState<OutputFormat>("svg");
  const [theme, setTheme] = useState<DiagramTheme>("default");
  const [scale, setScale] = useState(1);
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [transparent, setTransparent] = useState(false);
  const [background, setBackground] = useState("#ffffff");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<"single" | "batch" | null>(null);
  const [preview, setPreview] = useState<RenderedDiagram | null>(null);
  const [batch, setBatch] = useState<BatchState | null>(null);
  const [batchErrors, setBatchErrors] = useState<string[]>([]);
  const [outputDirectory, setOutputDirectory] = useState("");
  const cancelBatch = useRef(false);

  const options: DiagramOptions = {
    theme,
    scale,
    width: optionalDimension(customWidth),
    height: optionalDimension(customHeight),
    background: transparent ? null : background,
  };

  useEffect(() => {
    invoke<string>("get_output_directory")
      .then(setOutputDirectory)
      .catch((error) =>
        setStatus({ kind: "error", text: errorMessage(error) }),
      );
  }, []);

  async function convertAndSave(
    code: string,
    stem: string,
  ): Promise<{ path: string; rendered: RenderedDiagram }> {
    const rendered = await renderDiagram(code, format, options);
    const result = await invoke<ConversionResult>("save_output", {
      encoded: rendered.base64,
      format,
      stem,
    });
    if (!result.success || !result.output_path) {
      throw new Error(result.error || "Échec de l’enregistrement du fichier.");
    }
    return { path: result.output_path, rendered };
  }

  async function handlePreview() {
    setBusy("single");
    setStatus({ kind: "info", text: "Rendu local en cours…" });
    try {
      const rendered = await renderDiagram(mermaidCode, format, options);
      setPreview(rendered);
      setStatus({
        kind: "success",
        text: `Aperçu local : ${rendered.width} × ${rendered.height} px. Aucun fichier enregistré.`,
      });
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function handleConvert() {
    setBusy("single");
    setStatus({ kind: "info", text: "Conversion locale en cours…" });
    setBatch(null);
    setBatchErrors([]);
    try {
      const { path, rendered } = await convertAndSave(mermaidCode, sourceStem);
      setPreview(rendered);
      setStatus({ kind: "success", text: `Fichier généré : ${path}` });
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function handleOpen() {
    try {
      const selected = await open({
        multiple: false,
        directory: false,
        title: "Ouvrir un diagramme Mermaid",
        filters: [{ name: "Diagramme Mermaid", extensions: ["mmd"] }],
      });
      if (!selected) return;
      const content = await invoke<string>("open_mermaid_file", {
        path: selected,
      });
      setMermaidCode(content);
      setSourcePath(selected);
      setSourceStem(
        selected
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.mmd$/i, "") || "diagramme",
      );
      setPreview(null);
      setStatus({ kind: "success", text: `Fichier ouvert : ${selected}` });
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    }
  }

  async function handleSaveSource() {
    try {
      const selected = await save({
        title: "Enregistrer le code Mermaid",
        defaultPath: sourcePath || `${sourceStem || "diagramme"}.mmd`,
        filters: [{ name: "Diagramme Mermaid", extensions: ["mmd"] }],
      });
      if (!selected) return;
      await invoke("save_mermaid_file", {
        path: selected,
        content: mermaidCode,
      });
      setSourcePath(selected);
      setSourceStem(
        selected
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.mmd$/i, "") || "diagramme",
      );
      setStatus({ kind: "success", text: `Source enregistrée : ${selected}` });
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    }
  }

  async function handleBatchConvert() {
    try {
      const folder = await open({
        directory: true,
        multiple: false,
        title: "Sélectionner un dossier de fichiers .mmd",
      });
      if (!folder) return;

      setBusy("batch");
      cancelBatch.current = false;
      setBatchErrors([]);
      setPreview(null);
      setStatus({ kind: "info", text: "Lecture des sources locales…" });
      const files = await invoke<SourceFile[]>("list_source_files", {
        folderPath: folder,
      });
      if (files.length === 0) {
        setStatus({
          kind: "info",
          text: "Aucun fichier .mmd dans ce dossier.",
        });
        setBusy(null);
        return;
      }

      let converted = 0;
      let failed = 0;
      const errors: string[] = [];
      setBatch({ done: 0, total: files.length, converted, failed });

      for (let index = 0; index < files.length; index += 1) {
        if (cancelBatch.current) break;
        const file = files[index];
        const sourceLabel = file.stem ? `${file.stem}.mmd` : file.path;
        setStatus({
          kind: "info",
          text: `Conversion locale de ${sourceLabel}…`,
        });
        try {
          if (file.error) throw new Error(file.error);
          if (file.content === null || file.stem === null) {
            throw new Error("Source Mermaid invalide.");
          }
          const { rendered } = await convertAndSave(file.content, file.stem);
          converted += 1;
          setPreview(rendered);
        } catch (error) {
          failed += 1;
          errors.push(`${file.path} : ${errorMessage(error)}`);
        }
        setBatch({ done: index + 1, total: files.length, converted, failed });
      }

      setBatchErrors(errors);
      const cancelled = cancelBatch.current;
      setStatus({
        kind: failed > 0 ? "error" : "success",
        text: `${cancelled ? "Lot interrompu" : "Lot terminé"} : ${converted} réussite(s), ${failed} échec(s).`,
      });
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  }

  async function handleDrop(event: React.DragEvent<HTMLTextAreaElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (!file || !file.name.toLowerCase().endsWith(".mmd")) {
      setStatus({
        kind: "error",
        text: "Déposez un fichier portant l’extension .mmd.",
      });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setStatus({
        kind: "error",
        text: "Le fichier source dépasse la limite de 2 Mio.",
      });
      return;
    }
    await readDroppedFile(
      file,
      (content) => {
        setMermaidCode(content);
        setSourcePath(null);
        setSourceStem(file.name.replace(/\.mmd$/i, ""));
        setPreview(null);
        setStatus({ kind: "success", text: `Fichier chargé : ${file.name}` });
      },
      (error) => setStatus({ kind: "error", text: errorMessage(error) }),
    );
  }

  async function handleOpenOutputs() {
    try {
      await invoke("open_output_folder");
    } catch (error) {
      setStatus({ kind: "error", text: errorMessage(error) });
    }
  }

  const disabled = busy !== null;

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>MermaidForge</h1>
          <p>Conversion Mermaid professionnelle, locale et hors ligne</p>
        </div>
        <span className="privacy-badge">100 % local</span>
      </header>

      <main className="container">
        <section className="editor-panel" aria-label="Éditeur Mermaid">
          <div className="toolbar file-toolbar">
            <button onClick={handleOpen} disabled={disabled}>
              Ouvrir .mmd
            </button>
            <button onClick={handleSaveSource} disabled={disabled}>
              Enregistrer
            </button>
            <button
              onClick={() => {
                setMermaidCode(EXAMPLE);
                setSourceStem("exemple");
                setPreview(null);
              }}
              disabled={disabled}
            >
              Exemple
            </button>
            <button
              onClick={() => {
                setMermaidCode("");
                setPreview(null);
                setStatus(null);
              }}
              disabled={disabled}
            >
              Effacer
            </button>
          </div>

          <div className="options-grid">
            <label>
              Format
              <select
                value={format}
                onChange={(event) =>
                  setFormat(event.target.value as OutputFormat)
                }
                disabled={disabled}
              >
                <option value="svg">SVG vectoriel</option>
                <option value="png">PNG image</option>
              </select>
            </label>
            <label>
              Thème
              <select
                value={theme}
                onChange={(event) =>
                  setTheme(event.target.value as DiagramTheme)
                }
                disabled={disabled}
              >
                <option value="default">Défaut</option>
                <option value="neutral">Neutre</option>
                <option value="dark">Sombre</option>
                <option value="forest">Forêt</option>
                <option value="base">Base</option>
              </select>
            </label>
            <label>
              Échelle
              <select
                value={scale}
                onChange={(event) => setScale(Number(event.target.value))}
                disabled={disabled}
              >
                <option value={1}>1×</option>
                <option value={1.5}>1,5×</option>
                <option value={2}>2×</option>
                <option value={3}>3×</option>
              </select>
            </label>
            <label>
              Largeur auto
              <input
                type="number"
                min="1"
                max="10000"
                placeholder="automatique"
                value={customWidth}
                onChange={(event) => setCustomWidth(event.target.value)}
                disabled={disabled}
              />
            </label>
            <label>
              Hauteur auto
              <input
                type="number"
                min="1"
                max="10000"
                placeholder="automatique"
                value={customHeight}
                onChange={(event) => setCustomHeight(event.target.value)}
                disabled={disabled}
              />
            </label>
            <label className="color-option">
              Fond
              <span>
                <input
                  type="color"
                  value={background}
                  onChange={(event) => setBackground(event.target.value)}
                  disabled={disabled || transparent}
                />
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={(event) => setTransparent(event.target.checked)}
                  disabled={disabled}
                />{" "}
                Transparent
              </span>
            </label>
          </div>

          <textarea
            className="mermaid-input"
            aria-label="Code Mermaid"
            value={mermaidCode}
            onChange={(event) => {
              setMermaidCode(event.target.value);
              setPreview(null);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                if (!disabled) void handleConvert();
              }
              if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === "s"
              ) {
                event.preventDefault();
                if (!disabled) void handleSaveSource();
              }
            }}
            placeholder="Collez votre code Mermaid ou déposez un fichier .mmd…"
            disabled={disabled}
            spellCheck={false}
          />

          <div className="conversion-actions">
            <button
              className="secondary-button"
              onClick={handlePreview}
              disabled={disabled || !mermaidCode.trim()}
            >
              Aperçu local
            </button>
            <button
              className="convert-button"
              onClick={handleConvert}
              disabled={disabled || !mermaidCode.trim()}
            >
              {busy === "single"
                ? "Conversion…"
                : `Exporter en ${format.toUpperCase()}`}
            </button>
            <button
              className="secondary-button"
              onClick={handleBatchConvert}
              disabled={disabled}
            >
              Convertir un dossier
            </button>
            {busy === "batch" && (
              <button
                className="danger-button"
                onClick={() => {
                  cancelBatch.current = true;
                }}
              >
                Arrêter après le fichier
              </button>
            )}
          </div>

          {batch && (
            <div className="batch-progress">
              <progress value={batch.done} max={batch.total} />
              <span>
                {batch.done}/{batch.total} — {batch.converted} réussite(s),{" "}
                {batch.failed} échec(s)
              </span>
            </div>
          )}
          {status && (
            <div className={`status ${status.kind}`} role="status">
              {status.text}
            </div>
          )}
          {batchErrors.length > 0 && (
            <details className="batch-errors">
              <summary>Détails des erreurs du lot</summary>
              {batchErrors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </details>
          )}
        </section>

        <section className="preview-panel" aria-label="Aperçu du diagramme">
          <div className="preview-heading">
            <h2>Aperçu local</h2>
            {preview && (
              <span>
                {preview.width} × {preview.height} px
              </span>
            )}
          </div>
          {preview ? (
            <div
              className={`preview-container ${transparent ? "transparent" : ""}`}
            >
              <img
                src={preview.previewUrl}
                alt="Diagramme Mermaid généré localement"
              />
            </div>
          ) : (
            <div className="preview-placeholder">
              <p>Utilisez « Aperçu local » ou exportez le diagramme.</p>
              <small>Aucune donnée n’est envoyée sur Internet.</small>
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        <button onClick={handleOpenOutputs} disabled={disabled}>
          Dossier des exports
        </button>
        <span>{outputDirectory}</span>
        <span>v1.1.0</span>
      </footer>
    </div>
  );
}

export default App;
