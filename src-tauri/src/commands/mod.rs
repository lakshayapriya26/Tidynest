use crate::scanner::{scan_directory, ScannedFile};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MoveRequest {
    pub file_id: i64,
    pub from_path: String,
    pub to_path: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MoveResult {
    pub file_id: i64,
    pub from_path: String,
    pub to_path: String,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OperationRecord {
    pub id: i64,
    pub created_at: String,
    pub status: String,
    pub items: Vec<MoveResult>,
}

#[derive(Default)]
pub struct SelectedFolders {
    source: Mutex<Option<PathBuf>>,
    destination: Mutex<Option<PathBuf>>,
}

impl SelectedFolders {
    fn source_root(&self) -> Result<PathBuf, String> {
        current_selected_root(&self.source, "source")
    }

    fn destination_root(&self) -> Result<PathBuf, String> {
        current_selected_root(&self.destination, "destination")
    }

    fn roots(&self) -> Result<(PathBuf, PathBuf), String> {
        Ok((self.source_root()?, self.destination_root()?))
    }

    fn set_source(&self, path: PathBuf) -> Result<(), String> {
        *self.source.lock().map_err(|error| error.to_string())? = Some(path);
        Ok(())
    }

    fn set_destination(&self, path: PathBuf) -> Result<(), String> {
        *self.destination.lock().map_err(|error| error.to_string())? = Some(path);
        Ok(())
    }
}

fn current_selected_root(root: &Mutex<Option<PathBuf>>, label: &str) -> Result<PathBuf, String> {
    let path = root
        .lock()
        .map_err(|error| error.to_string())?
        .clone()
        .ok_or_else(|| format!("Select a {label} folder first"))?;
    canonicalize_selected_root(&path, label)
}

fn canonicalize_selected_root(path: &Path, label: &str) -> Result<PathBuf, String> {
    let canonical = fs::canonicalize(path)
        .map_err(|error| format!("Selected {label} folder is inaccessible: {error}"))?;
    if !canonical.is_dir() {
        return Err(format!("Selected {label} path is not a folder"));
    }
    Ok(canonical)
}

async fn choose_and_authorize_folder(app: &AppHandle, label: &str) -> Result<PathBuf, String> {
    let (sender, mut receiver) = tauri::async_runtime::channel(1);
    app.dialog().file().pick_folder(move |selected| {
        if sender.try_send(selected).is_err() {
            log::error!("Folder picker result receiver was closed");
        }
    });
    let selected = receiver
        .recv()
        .await
        .ok_or_else(|| "Folder picker did not return a result".to_string())?
        .ok_or_else(|| "No folder selected".to_string())?;
    let path = selected
        .into_path()
        .map_err(|error| format!("Failed to resolve selected {label} folder: {error}"))?;
    let canonical = canonicalize_selected_root(&path, label)?;
    app.asset_protocol_scope()
        .allow_directory(&canonical, true)
        .map_err(|error| format!("Cannot grant access to selected {label} folder: {error}"))?;
    Ok(canonical)
}

fn contains_no_parent_traversal(path: &Path) -> bool {
    path.components().all(|component| !matches!(component, Component::ParentDir))
}

fn is_within(path: &Path, root: &Path) -> bool {
    path.starts_with(root)
}

fn canonical_path_within(path: &Path, root: &Path, label: &str) -> Result<PathBuf, String> {
    let canonical = fs::canonicalize(path)
        .map_err(|error| format!("{label} is inaccessible: {error}"))?;
    if !is_within(&canonical, root) {
        return Err(format!("{label} is outside the selected folder"));
    }
    Ok(canonical)
}

fn resolve_existing_ancestor(path: &Path) -> Option<PathBuf> {
    let mut current = path;
    loop {
        if let Ok(canonical) = fs::canonicalize(current) {
            return Some(canonical);
        }
        current = current.parent()?;
    }
}

fn existing_ancestor_within(path: &Path, root: &Path, label: &str) -> Result<PathBuf, String> {
    let canonical = resolve_existing_ancestor(path)
        .ok_or_else(|| format!("{label} cannot be resolved safely"))?;
    if !is_within(&canonical, root) {
        return Err(format!("{label} is outside the selected folder"));
    }
    Ok(canonical)
}

fn safe_destination(requested: &Path) -> PathBuf {
    if !path_exists(requested) {
        return requested.to_path_buf();
    }
    let parent = requested.parent().unwrap_or_else(|| Path::new("."));
    let stem = requested.file_stem().and_then(|value| value.to_str()).unwrap_or("file");
    let extension = requested.extension().and_then(|value| value.to_str());
    for suffix in 2..10000 {
        let filename = match extension {
            Some(extension) => format!("{stem} ({suffix}).{extension}"),
            None => format!("{stem} ({suffix})"),
        };
        let candidate = parent.join(filename);
        if !path_exists(&candidate) {
            return candidate;
        }
    }
    requested.to_path_buf()
}

fn path_exists(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok()
}

fn operation_log_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut path = app.path().app_data_dir().map_err(|error| error.to_string())?;
    fs::create_dir_all(&path).map_err(|error| format!("Cannot create app data directory: {error}"))?;
    path.push("operations.json");
    Ok(path)
}

fn read_operations(app: &AppHandle) -> Result<Vec<OperationRecord>, String> {
    let path = operation_log_path(app)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let json = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    serde_json::from_str(&json).map_err(|error| format!("Cannot read operation log: {error}"))
}

fn write_operations(app: &AppHandle, operations: &[OperationRecord]) -> Result<(), String> {
    let path = operation_log_path(app)?;
    let json = serde_json::to_string_pretty(operations).map_err(|error| error.to_string())?;
    fs::write(&path, json).map_err(|error| format!("Cannot write operation log: {error}"))
}

#[tauri::command]
pub async fn select_folder(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
) -> Result<String, String> {
    let path = choose_and_authorize_folder(&app, "source").await?;
    selected_folders.set_source(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn select_destination_folder(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
) -> Result<String, String> {
    let path = choose_and_authorize_folder(&app, "destination").await?;
    selected_folders.set_destination(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn scan_folder(
    folder_path: String,
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
) -> Result<Vec<ScannedFile>, String> {
    let source_root = selected_folders.source_root()?;
    let path = canonical_path_within(Path::new(&folder_path), &source_root, "Scan path")?;
    if !path.is_dir() {
        return Err("Scan path is not a directory".to_string());
    }

    let files = scan_directory(&path, Some(&|progress| {
        let _ = app.emit("scan-progress", progress);
    }))?;

    Ok(files)
}

#[tauri::command]
pub async fn apply_safe_moves(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
    confirmed: bool,
    moves: Vec<MoveRequest>,
) -> Result<OperationRecord, String> {
    if !confirmed {
        return Err("Explicit confirmation is required".to_string());
    }
    if moves.is_empty() {
        return Err("No files selected".to_string());
    }

    let (source_root, destination_root) = selected_folders.roots()?;

    let mut items: Vec<MoveResult> = moves.iter().map(|request| MoveResult {
        file_id: request.file_id,
        from_path: request.from_path.clone(),
        to_path: request.to_path.clone(),
        status: "pending".to_string(),
        error: None,
    }).collect();

    let mut operations = read_operations(&app)?;
    let id = operations.iter().map(|operation| operation.id).max().unwrap_or(0) + 1;
    let mut operation = OperationRecord {
        id,
        created_at: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs()
            .to_string(),
        status: "partially_completed".to_string(),
        items: items.clone(),
    };
    operations.push(operation.clone());
    write_operations(&app, &operations)?;

    for (index, request) in moves.iter().enumerate() {
        let result = (|| -> Result<String, String> {
            let from = Path::new(&request.from_path);
            let requested = Path::new(&request.to_path);
            if !contains_no_parent_traversal(from) || !contains_no_parent_traversal(requested) {
                return Err("Parent-directory traversal is not allowed".to_string());
            }
            let from_metadata = fs::symlink_metadata(from)
                .map_err(|error| format!("Source is inaccessible: {error}"))?;
            if from_metadata.file_type().is_symlink() {
                return Err("Symbolic-link files are not supported".to_string());
            }
            if !from_metadata.is_file() {
                return Err("Source is not a regular file".to_string());
            }
            let canonical_from = canonical_path_within(from, &source_root, "Source file")?;
            let parent = requested.parent().ok_or_else(|| "Destination folder is missing".to_string())?;
            existing_ancestor_within(parent, &destination_root, "Destination folder")?;
            fs::create_dir_all(parent).map_err(|error| format!("Cannot create destination folder: {error}"))?;
            canonical_path_within(parent, &destination_root, "Destination folder")?;
            let destination = safe_destination(requested);
            if path_exists(&destination) {
                return Err("A destination conflict prevented overwriting".to_string());
            }
            fs::rename(&canonical_from, &destination)
                .map_err(|error| format!("Move failed: {error}"))?;
            Ok(destination.to_string_lossy().to_string())
        })();

        match result {
            Ok(destination) => {
                items[index] = MoveResult {
                    file_id: request.file_id,
                    from_path: request.from_path.clone(),
                    to_path: destination,
                    status: "completed".to_string(),
                    error: None,
                };
            }
            Err(error) => {
                items[index] = MoveResult {
                    file_id: request.file_id,
                    from_path: request.from_path.clone(),
                    to_path: request.to_path.clone(),
                    status: "failed".to_string(),
                    error: Some(error),
                };
            }
        }
        operation.items = items.clone();
        operations = read_operations(&app)?;
        if let Some(saved) = operations.iter_mut().find(|record| record.id == operation.id) {
            *saved = operation.clone();
        }
        write_operations(&app, &operations)?;
    }

    let successful = items.iter().filter(|item| item.status == "completed").count();
    let failed = items.len() - successful;
    operation.status = if failed == 0 { "completed".to_string() } else if successful == 0 { "failed".to_string() } else { "partially_completed".to_string() };
    operation.items = items;
    operations = read_operations(&app)?;
    if let Some(saved) = operations.iter_mut().find(|record| record.id == operation.id) {
        *saved = operation.clone();
    }
    write_operations(&app, &operations)?;
    Ok(operation)
}

#[tauri::command]
pub async fn undo_safe_moves(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
    operation_id: i64,
) -> Result<OperationRecord, String> {
    let (source_root, destination_root) = selected_folders.roots()?;

    let mut operations = read_operations(&app)?;
    let operation = operations.iter_mut()
        .find(|record| record.id == operation_id)
        .ok_or_else(|| "Operation not found".to_string())?;
    if operation.status == "undone" {
        return Err("This operation has already been undone".to_string());
    }
    if !operation.items.iter().any(|item| item.status == "completed") {
        return Err("No files remain available to undo".to_string());
    }

    let mut restored = 0;
    let mut failed = 0;
    for item in &mut operation.items {
        if item.status != "completed" {
            continue;
        }
        let from = Path::new(&item.to_path);
        let original = Path::new(&item.from_path);
        if !contains_no_parent_traversal(original) || !contains_no_parent_traversal(from) {
            item.status = "failed".to_string();
            item.error = Some("Unsafe path detected".to_string());
            failed += 1;
            continue;
        }
        let result = (|| -> Result<(), String> {
            if path_exists(original) {
                return Err("Original destination conflict: refusing to overwrite".to_string());
            }
            let moved_metadata = fs::symlink_metadata(from)
                .map_err(|error| format!("Moved file is inaccessible: {error}"))?;
            if moved_metadata.file_type().is_symlink() || !moved_metadata.is_file() {
                return Err("Moved path is not a regular file".to_string());
            }
            canonical_path_within(from, &destination_root, "Moved file")?;
            existing_ancestor_within(original, &source_root, "Original folder")?;
            if let Some(parent) = original.parent() {
                fs::create_dir_all(parent).map_err(|error| error.to_string())?;
                canonical_path_within(parent, &source_root, "Original folder")?;
            }
            fs::rename(from, original).map_err(|error| format!("Restore failed: {error}"))
        })();
        match result {
            Ok(()) => {
                item.status = "undone".to_string();
                item.error = None;
                restored += 1;
            }
            Err(error) => {
                item.status = "failed".to_string();
                item.error = Some(error);
                failed += 1;
            }
        }
    }
    operation.status = if failed == 0 { "undone".to_string() } else if restored == 0 { "failed".to_string() } else { "partially_completed".to_string() };
    let saved_operation = operation.clone();
    write_operations(&app, &operations)?;
    Ok(saved_operation)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;
    use tempfile::TempDir;

    #[test]
    fn rejects_parent_traversal() {
        assert!(!contains_no_parent_traversal(Path::new("../secret.txt")));
        assert!(contains_no_parent_traversal(Path::new("Downloads/file.txt")));
    }

    #[test]
    fn duplicate_destination_gets_safe_suffix() {
        let temp = TempDir::new().unwrap();
        let requested = temp.path().join("photo.jpg");
        File::create(&requested).unwrap();
        let safe = safe_destination(&requested);
        assert_eq!(safe, temp.path().join("photo (2).jpg"));
        assert!(!safe.exists());
    }

    #[test]
    fn root_scope_check_is_strict() {
        let root = Path::new("C:\\Users\\test\\Downloads");
        assert!(is_within(Path::new("C:\\Users\\test\\Downloads\\photo.jpg"), root));
        assert!(!is_within(Path::new("C:\\Users\\test\\Documents\\photo.jpg"), root));
    }

    #[test]
    fn destination_parent_must_resolve_inside_selected_root() {
        let temp = TempDir::new().unwrap();
        let destination_root = temp.path().join("organized");
        let outside_root = temp.path().join("outside");
        fs::create_dir_all(&destination_root).unwrap();
        fs::create_dir_all(&outside_root).unwrap();
        let canonical_destination = fs::canonicalize(&destination_root).unwrap();
        let inside_path = destination_root.join("Images").join("photo.jpg");
        let outside_path = outside_root.join("Images").join("photo.jpg");

        assert!(existing_ancestor_within(
            &inside_path,
            &canonical_destination,
            "Destination folder"
        )
        .is_ok());
        assert!(existing_ancestor_within(
            &outside_path,
            &canonical_destination,
            "Destination folder"
        )
        .is_err());
        assert!(!destination_root.join("Images").exists());
    }
}
