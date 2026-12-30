use base64::{Engine as _, engine::general_purpose};
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

const MAX_OUTPUT_BYTES: usize = 50 * 1024 * 1024;
const MAX_SOURCE_BYTES: u64 = 2 * 1024 * 1024;
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SourceFile {
    pub path: String,
    pub stem: Option<String>,
    pub content: Option<String>,
    pub error: Option<String>,
}

fn extension(format: &str) -> Result<&str, String> {
    match format {
        "svg" | "png" => Ok(format),
        _ => Err(format!("Format de sortie non pris en charge : {format}")),
    }
}

fn validate_bytes(format: &str, bytes: &[u8]) -> Result<(), String> {
    extension(format)?;
    if bytes.is_empty() {
        return Err("Le contenu exporté est vide.".into());
    }
    if bytes.len() > MAX_OUTPUT_BYTES {
        return Err("Le fichier exporté dépasse la limite de 50 Mio.".into());
    }

    match format {
        "png" if !bytes.starts_with(PNG_SIGNATURE) => {
            Err("Le contenu ne correspond pas à une image PNG.".into())
        }
        "svg" => {
            let text = std::str::from_utf8(bytes)
                .map_err(|_| "Le SVG n’est pas un texte UTF-8 valide.")?;
            if !text.contains("<svg") {
                return Err("Le contenu ne correspond pas à un document SVG.".into());
            }
            Ok(())
        }
        _ => Ok(()),
    }
}

fn sanitize_stem(stem: &str) -> String {
    let candidate = Path::new(stem)
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("diagramme");
    let mut sanitized = String::new();
    let mut previous_underscore = false;

    for character in candidate.chars() {
        let accepted = character.is_alphanumeric() || character == '-' || character == '_';
        if accepted {
            sanitized.push(character);
            previous_underscore = false;
        } else if !previous_underscore {
            sanitized.push('_');
            previous_underscore = true;
        }
        if sanitized.chars().count() >= 80 {
            break;
        }
    }

    let sanitized = sanitized.trim_matches(['_', '.']).to_string();
    let sanitized = if sanitized.is_empty() {
        "diagramme".to_string()
    } else {
        sanitized
    };
    if matches!(
        sanitized.to_ascii_uppercase().as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    ) {
        format!("_{sanitized}")
    } else {
        sanitized
    }
}

pub fn decode_output(format: &str, encoded: &str) -> Result<Vec<u8>, String> {
    extension(format)?;
    if encoded.len()
        > MAX_OUTPUT_BYTES
            .saturating_mul(4)
            .saturating_div(3)
            .saturating_add(16)
    {
        return Err("Le contenu encodé dépasse la limite de 50 Mio.".into());
    }
    let bytes = general_purpose::STANDARD
        .decode(encoded)
        .map_err(|error| format!("Contenu Base64 invalide : {error}"))?;
    validate_bytes(format, &bytes)?;
    Ok(bytes)
}

fn write_created_file<W: Write>(mut writer: W, path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Err(error) = writer.write_all(bytes) {
        drop(writer);
        let cleanup = fs::remove_file(path);
        return Err(match cleanup {
            Ok(()) => format!("Impossible d’écrire {} : {error}", path.display()),
            Err(cleanup_error) => format!(
                "Impossible d’écrire {} : {error}; suppression du fichier partiel impossible : {cleanup_error}",
                path.display()
            ),
        });
    }
    Ok(())
}

pub fn write_output(
    root: &Path,
    stem: &str,
    format: &str,
    bytes: &[u8],
) -> Result<PathBuf, String> {
    let format = extension(format)?;
    validate_bytes(format, bytes)?;
    fs::create_dir_all(root)
        .map_err(|error| format!("Impossible de créer le dossier de sortie : {error}"))?;
    let stem = sanitize_stem(stem);

    for sequence in 1..=10_000 {
        let filename = if sequence == 1 {
            format!("{stem}.{format}")
        } else {
            format!("{stem}-{sequence}.{format}")
        };
        let path = root.join(filename);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => {
                write_created_file(file, &path, bytes)?;
                return Ok(path);
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(format!("Impossible de créer {} : {error}", path.display())),
        }
    }

    Err("Trop de fichiers portent déjà ce nom dans le dossier de sortie.".into())
}

fn write_source_atomically_with<F>(path: &Path, bytes: &[u8], write: F) -> Result<(), String>
where
    F: FnOnce(&mut fs::File, &[u8]) -> std::io::Result<()>,
{
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let mut temporary = NamedTempFile::new_in(parent)
        .map_err(|error| format!("Impossible de créer une sauvegarde temporaire : {error}"))?;
    write(temporary.as_file_mut(), bytes)
        .map_err(|error| format!("Impossible d’écrire la sauvegarde temporaire : {error}"))?;
    temporary.as_file().sync_all().map_err(|error| {
        format!("Impossible de synchroniser la sauvegarde temporaire : {error}")
    })?;
    temporary.persist(path).map_err(|error| {
        format!(
            "Impossible de remplacer {} : {}",
            path.display(),
            error.error
        )
    })?;
    Ok(())
}

pub fn save_mermaid_source(path: &Path, content: &str) -> Result<(), String> {
    let is_mermaid = path
        .extension()
        .and_then(|value| value.to_str())
        .is_some_and(|value| value.eq_ignore_ascii_case("mmd"));
    if !is_mermaid {
        return Err("Le fichier de sauvegarde doit avoir l’extension .mmd.".into());
    }
    if content.len() > MAX_SOURCE_BYTES as usize {
        return Err("Le fichier source dépasse la limite de 2 Mio.".into());
    }
    write_source_atomically_with(path, content.as_bytes(), |file, bytes| {
        file.write_all(bytes)
    })
}

pub fn read_mermaid_file(path: &Path) -> Result<String, String> {
    read_mermaid_file_with_limit(path, MAX_SOURCE_BYTES)
}

fn read_mermaid_file_with_limit(path: &Path, max_source_bytes: u64) -> Result<String, String> {
    let is_mermaid = path
        .extension()
        .and_then(|value| value.to_str())
        .is_some_and(|value| value.eq_ignore_ascii_case("mmd"));
    if !is_mermaid {
        return Err(format!(
            "Le fichier {} n’a pas l’extension .mmd.",
            path.display()
        ));
    }
    let file = fs::File::open(path)
        .map_err(|error| format!("Impossible de lire {} : {error}", path.display()))?;
    let metadata = file
        .metadata()
        .map_err(|error| format!("Impossible de lire {} : {error}", path.display()))?;
    if !metadata.is_file() {
        return Err(format!("{} n’est pas un fichier régulier.", path.display()));
    }

    let mut bytes = Vec::new();
    file.take(max_source_bytes.saturating_add(1))
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Impossible de lire {} : {error}", path.display()))?;
    if bytes.len() as u64 > max_source_bytes {
        return Err(format!("{} dépasse la limite de 2 Mio.", path.display()));
    }
    String::from_utf8(bytes).map_err(|error| {
        format!(
            "Impossible de décoder {} en UTF-8 : {error}",
            path.display()
        )
    })
}

pub fn list_mermaid_files(directory: &Path) -> Result<Vec<SourceFile>, String> {
    if !directory.is_dir() {
        return Err(format!("{} n’est pas un dossier.", directory.display()));
    }

    let mut paths = Vec::new();
    let entries = fs::read_dir(directory)
        .map_err(|error| format!("Impossible de parcourir {} : {error}", directory.display()))?;
    for entry in entries {
        let entry =
            entry.map_err(|error| format!("Impossible de lire une entrée du dossier : {error}"))?;
        let path = entry.path();
        let is_mermaid = path
            .extension()
            .and_then(|value| value.to_str())
            .is_some_and(|value| value.eq_ignore_ascii_case("mmd"));
        if is_mermaid {
            match entry.file_type() {
                Ok(file_type) if file_type.is_file() => paths.push(path),
                Ok(_) => {}
                Err(_) => paths.push(path),
            }
        }
    }
    paths.sort_by(|left, right| left.file_name().cmp(&right.file_name()));

    paths
        .iter()
        .map(|path| {
            let path_string = path.to_string_lossy().into_owned();
            let stem = path
                .file_stem()
                .and_then(|value| value.to_str())
                .map(sanitize_stem);
            let (content, error) = if stem.is_some() {
                match read_mermaid_file(path) {
                    Ok(content) => (Some(content), None),
                    Err(error) => (None, Some(error)),
                }
            } else {
                (
                    None,
                    Some(format!("Nom de fichier invalide : {path_string}")),
                )
            };
            Ok(SourceFile {
                path: path_string,
                stem,
                content,
                error,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_directory(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!(
            "mermaidforge-{name}-{}-{nonce}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn sauvegarde_source_preserve_lancien_contenu_si_lecriture_echoue() {
        let directory = test_directory("atomic-save-failure");
        let path = directory.join("diagramme.mmd");
        fs::write(&path, "ancien contenu").unwrap();

        let result = write_source_atomically_with(&path, b"nouveau contenu", |_, _| {
            Err(std::io::Error::other("échec injecté"))
        });
        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "ancien contenu");
        assert_eq!(fs::read_dir(&directory).unwrap().count(), 1);
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn sauvegarde_source_remplace_le_contenu_par_renommage() {
        let directory = test_directory("atomic-save-success");
        let path = directory.join("diagramme.mmd");
        fs::write(&path, "ancien contenu").unwrap();

        save_mermaid_source(&path, "nouveau contenu").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "nouveau contenu");
        assert_eq!(fs::read_dir(&directory).unwrap().count(), 1);
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn un_export_partiel_est_supprime_si_lecriture_echoue() {
        struct FailingWriter;
        impl Write for FailingWriter {
            fn write(&mut self, _buffer: &[u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("échec injecté"))
            }

            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }

        let directory = test_directory("write-failure");
        let path = directory.join("partiel.svg");
        let _file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .unwrap();
        let result = write_created_file(FailingWriter, &path, b"<svg>partiel</svg>");
        assert!(result.is_err());
        assert!(!path.exists());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn decode_verifie_le_format_du_contenu() {
        let svg =
            general_purpose::STANDARD.encode("<svg xmlns=\"http://www.w3.org/2000/svg\">é</svg>");
        assert_eq!(
            decode_output("svg", &svg).unwrap(),
            "<svg xmlns=\"http://www.w3.org/2000/svg\">é</svg>".as_bytes()
        );
        assert!(decode_output("png", &svg).is_err());
        assert!(decode_output("pdf", &svg).is_err());
        assert!(decode_output("svg", "%%%").is_err());
    }

    #[test]
    fn deux_exports_ne_secrasent_jamais() {
        let directory = test_directory("collision");
        let first =
            write_output(&directory, "mon diagramme", "svg", b"<svg>premier</svg>").unwrap();
        let second =
            write_output(&directory, "mon diagramme", "svg", b"<svg>second</svg>").unwrap();

        assert_ne!(first, second);
        assert_eq!(fs::read(&first).unwrap(), b"<svg>premier</svg>");
        assert_eq!(fs::read(&second).unwrap(), b"<svg>second</svg>");
        assert!(
            first
                .file_name()
                .unwrap()
                .to_string_lossy()
                .contains("mon_diagramme")
        );
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn le_nom_de_sortie_ne_peut_pas_sortir_du_dossier() {
        let directory = test_directory("traversal");
        let output =
            write_output(&directory, "../../interdit", "svg", b"<svg>contenu</svg>").unwrap();
        assert_eq!(output.parent(), Some(directory.as_path()));
        assert!(!output.file_name().unwrap().to_string_lossy().contains(".."));
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn une_source_invalide_produit_une_erreur_sans_arreter_le_lot() {
        let directory = test_directory("sources-avec-erreur");
        fs::write(directory.join("a.mmd"), "graph TD; A-->B").unwrap();
        fs::write(directory.join("b.mmd"), [0xff, 0xfe]).unwrap();
        fs::write(directory.join("z.mmd"), "graph TD; Z-->A").unwrap();

        let files = list_mermaid_files(&directory).expect("le lot doit continuer");
        assert_eq!(files.len(), 3);
        assert_eq!(files[0].stem.as_deref(), Some("a"));
        assert!(files[0].error.is_none());
        assert!(files[1].path.ends_with("b.mmd"));
        assert!(files[1].content.is_none());
        assert!(files[1].error.is_some());
        assert_eq!(files[2].stem.as_deref(), Some("z"));
        assert!(files[2].content.is_some());
        assert!(files[2].error.is_none());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn une_source_trop_volumineuse_ne_stoppe_pas_les_autres() {
        let directory = test_directory("source-trop-volumineuse");
        fs::write(directory.join("a.mmd"), "graph TD; A-->B").unwrap();
        fs::write(
            directory.join("b.mmd"),
            vec![b'x'; MAX_SOURCE_BYTES as usize + 1],
        )
        .unwrap();
        fs::write(directory.join("z.mmd"), "graph TD; Z-->A").unwrap();

        let files = list_mermaid_files(&directory).unwrap();
        assert_eq!(files.len(), 3);
        assert!(files[0].content.is_some());
        assert!(
            files[1]
                .error
                .as_deref()
                .is_some_and(|error| error.contains("2 Mio"))
        );
        assert!(files[2].content.is_some());
        fs::remove_dir_all(directory).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn un_nom_non_utf8_produit_une_erreur_locale() {
        use std::ffi::OsString;
        use std::os::unix::ffi::OsStringExt;

        let directory = test_directory("nom-non-utf8");
        fs::write(directory.join("a.mmd"), "graph TD; A-->B").unwrap();
        let mut invalid_name = OsString::from_vec(vec![b'b', 0x80]);
        invalid_name.push(".mmd");
        fs::write(directory.join(invalid_name), "graph TD; B-->C").unwrap();
        fs::write(directory.join("z.mmd"), "graph TD; Z-->A").unwrap();

        let files = list_mermaid_files(&directory).unwrap();
        assert_eq!(files.len(), 3);
        assert!(files[0].content.is_some());
        assert!(files[1].stem.is_none());
        assert!(files[1].content.is_none());
        assert!(
            files[1]
                .error
                .as_deref()
                .is_some_and(|error| error.contains("Nom de fichier invalide"))
        );
        assert!(files[2].content.is_some());
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn lecture_source_rejette_au_dela_de_la_borne_injectee() {
        let directory = test_directory("source-borne-injectee");
        let path = directory.join("diagramme.mmd");
        fs::write(&path, vec![b'x'; 17]).unwrap();

        let error = read_mermaid_file_with_limit(&path, 16).unwrap_err();
        assert!(error.contains("2 Mio"));
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn lecture_source_accepte_exactement_la_limite() {
        let directory = test_directory("source-a-la-limite");
        let path = directory.join("diagramme.mmd");
        let content = "x".repeat(MAX_SOURCE_BYTES as usize);
        fs::write(&path, &content).unwrap();

        assert_eq!(read_mermaid_file(&path).unwrap(), content);
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn les_22_noms_reserves_windows_sont_prefixes_sans_casser_un_nom_normal() {
        let reserved = [
            "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
            "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
        ];
        assert_eq!(reserved.len(), 22);
        for name in reserved {
            assert_eq!(sanitize_stem(name), format!("_{name}"));
            let lowercase = name.to_ascii_lowercase();
            assert_eq!(sanitize_stem(&lowercase), format!("_{lowercase}"));
        }
        assert_eq!(sanitize_stem("diagramme"), "diagramme");
    }

    #[test]
    fn lecture_trie_et_filtre_les_sources_mermaid() {
        let directory = test_directory("sources");
        fs::write(directory.join("z.mmd"), "graph TD; Z-->A").unwrap();
        fs::write(directory.join("a.mmd"), "graph TD; A-->B").unwrap();
        fs::write(directory.join("ignore.txt"), "ignoré").unwrap();

        let files = list_mermaid_files(&directory).unwrap();
        assert_eq!(files.len(), 2);
        assert_eq!(files[0].stem.as_deref(), Some("a"));
        assert_eq!(files[1].stem.as_deref(), Some("z"));
        assert!(read_mermaid_file(&directory.join("ignore.txt")).is_err());
        fs::remove_dir_all(directory).unwrap();
    }
}
