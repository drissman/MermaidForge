mod storage;

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use storage::{
    SourceFile, decode_output, list_mermaid_files, read_mermaid_file, save_mermaid_source,
    write_output,
};

#[derive(Serialize)]
struct ConversionResult {
    success: bool,
    output_path: Option<String>,
    error: Option<String>,
}

impl ConversionResult {
    fn success(path: PathBuf) -> Self {
        Self {
            success: true,
            output_path: Some(path.to_string_lossy().into_owned()),
            error: None,
        }
    }

    fn failure(error: String) -> Self {
        Self {
            success: false,
            output_path: None,
            error: Some(error),
        }
    }
}

fn output_directory() -> Result<PathBuf, String> {
    let directory = dirs::data_local_dir()
        .ok_or_else(|| "Impossible de déterminer le dossier local de l’utilisateur.".to_string())?
        .join("MermaidForge")
        .join("outputs");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Impossible de créer {} : {error}", directory.display()))?;
    Ok(directory)
}

#[tauri::command]
fn save_output(encoded: String, format: String, stem: Option<String>) -> ConversionResult {
    let result = decode_output(&format, &encoded).and_then(|bytes| {
        let directory = output_directory()?;
        write_output(
            &directory,
            stem.as_deref().unwrap_or("diagramme"),
            &format,
            &bytes,
        )
    });

    match result {
        Ok(path) => ConversionResult::success(path),
        Err(error) => ConversionResult::failure(error),
    }
}

#[tauri::command]
fn open_mermaid_file(path: String) -> Result<String, String> {
    read_mermaid_file(Path::new(&path))
}

#[tauri::command]
fn save_mermaid_file(path: String, content: String) -> Result<(), String> {
    save_mermaid_source(Path::new(&path), &content)
}

#[tauri::command]
fn list_source_files(folder_path: String) -> Result<Vec<SourceFile>, String> {
    list_mermaid_files(Path::new(&folder_path))
}

#[tauri::command]
fn get_output_directory() -> Result<String, String> {
    output_directory().map(|path| path.to_string_lossy().into_owned())
}

#[tauri::command]
fn open_output_folder() -> Result<(), String> {
    let directory = output_directory()?;

    #[cfg(target_os = "windows")]
    std::process::Command::new("explorer")
        .arg(&directory)
        .spawn()
        .map_err(|error| format!("Impossible d’ouvrir le dossier : {error}"))?;

    #[cfg(target_os = "linux")]
    std::process::Command::new("xdg-open")
        .arg(&directory)
        .spawn()
        .map_err(|error| format!("Impossible d’ouvrir le dossier : {error}"))?;

    #[cfg(target_os = "macos")]
    std::process::Command::new("open")
        .arg(&directory)
        .spawn()
        .map_err(|error| format!("Impossible d’ouvrir le dossier : {error}"))?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            save_output,
            open_mermaid_file,
            save_mermaid_file,
            list_source_files,
            get_output_directory,
            open_output_folder
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au démarrage de MermaidForge");
}
