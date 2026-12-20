use crate::scanner::{ScannedFile, scan_directory};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
#[link(name = "Kernel32")]
unsafe extern "system" {
    #[link_name = "MoveFileW"]
    fn move_file_w(existing_file_name: *const u16, new_file_name: *const u16) -> i32;
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MoveRequest {
    pub file_id: i64,
    pub from_path: String,
    pub to_path: String,
    #[serde(default)]
    pub conflict_resolution: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MoveResult {
    pub file_id: i64,
    pub from_path: String,
    pub to_path: String,
    pub status: String,
    pub error: Option<String>,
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

    fn clear_source(&self) -> Result<(), String> {
        *self.source.lock().map_err(|error| error.to_string())? = None;
        Ok(())
    }

    fn clear_destination(&self) -> Result<(), String> {
        *self.destination.lock().map_err(|error| error.to_string())? = None;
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

fn authorize_folder(app: &AppHandle, path: &Path, label: &str) -> Result<PathBuf, String> {
    let canonical = canonicalize_selected_root(path, label)?;
    app.asset_protocol_scope()
        .allow_directory(&canonical, true)
        .map_err(|error| format!("Cannot grant access to selected {label} folder: {error}"))?;
    Ok(canonical)
}

fn choose_and_authorize_folder(
    app: &AppHandle,
    window: &tauri::Window,
    label: &str,
) -> Result<PathBuf, String> {
    let selected = app
        .dialog()
        .file()
        .set_parent(window)
        .blocking_pick_folder()
        .ok_or_else(|| "No folder selected".to_string())?;
    let path = selected
        .into_path()
        .map_err(|error| format!("Failed to convert selected folder path: {error}"))?;
    authorize_folder(app, &path, label)
}

fn contains_no_parent_traversal(path: &Path) -> bool {
    path.components()
        .all(|component| !matches!(component, Component::ParentDir))
}

fn is_within(path: &Path, root: &Path) -> bool {
    path.starts_with(root)
}

fn canonical_path_within(path: &Path, root: &Path, label: &str) -> Result<PathBuf, String> {
    let canonical =
        fs::canonicalize(path).map_err(|error| format!("{label} is inaccessible: {error}"))?;
    if !is_within(&canonical, root) {
        return Err(format!("{label} is outside the selected folder"));
    }
    Ok(canonical)
}

fn canonical_path_within_either(
    path: &Path,
    first_root: &Path,
    second_root: &Path,
    label: &str,
) -> Result<PathBuf, String> {
    let canonical =
        fs::canonicalize(path).map_err(|error| format!("{label} is inaccessible: {error}"))?;
    if !is_within(&canonical, first_root) && !is_within(&canonical, second_root) {
        return Err(format!("{label} is outside the selected folders"));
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

fn existing_ancestor_within_either(
    path: &Path,
    first_root: &Path,
    second_root: &Path,
    label: &str,
) -> Result<PathBuf, String> {
    let canonical = resolve_existing_ancestor(path)
        .ok_or_else(|| format!("{label} cannot be resolved safely"))?;
    if !is_within(&canonical, first_root) && !is_within(&canonical, second_root) {
        return Err(format!("{label} is outside the selected folders"));
    }
    Ok(canonical)
}

fn path_key(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/").to_lowercase()
}

fn safe_destination(requested: &Path, reserved: &HashSet<String>) -> Option<PathBuf> {
    let parent = requested.parent().unwrap_or_else(|| Path::new("."));
    let stem = requested
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("file");
    let extension = requested.extension().and_then(|value| value.to_str());
    for suffix in 2..10000 {
        let filename = match extension {
            Some(extension) => format!("{stem} ({suffix}).{extension}"),
            None => format!("{stem} ({suffix})"),
        };
        let candidate = parent.join(filename);
        if !path_exists(&candidate) && !reserved.contains(&path_key(&candidate)) {
            return Some(candidate);
        }
    }
    None
}

fn resolve_destination(
    requested: &Path,
    conflict_resolution: Option<&str>,
    reserved: &HashSet<String>,
) -> Result<PathBuf, String> {
    let has_conflict = path_exists(requested) || reserved.contains(&path_key(requested));
    if !has_conflict {
        return Ok(requested.to_path_buf());
    }
    if conflict_resolution == Some("skip") {
        return Err("Destination conflict; file skipped without overwriting".to_string());
    }
    safe_destination(requested, reserved)
        .ok_or_else(|| "No safe alternative destination filename is available".to_string())
}

fn validate_move_paths(
    request: &MoveRequest,
    source_root: &Path,
    destination_root: &Path,
) -> Result<(), String> {
    let from = Path::new(&request.from_path);
    let requested = Path::new(&request.to_path);
    if !contains_no_parent_traversal(from) || !contains_no_parent_traversal(requested) {
        return Err("Parent-directory traversal is not allowed".to_string());
    }
    let from_metadata =
        fs::symlink_metadata(from).map_err(|error| format!("Source is inaccessible: {error}"))?;
    if from_metadata.file_type().is_symlink() {
        return Err("Symbolic-link files are not supported".to_string());
    }
    if !from_metadata.is_file() {
        return Err("Source is not a regular file".to_string());
    }
    canonical_path_within_either(from, source_root, destination_root, "Source file")?;
    let parent = requested
        .parent()
        .ok_or_else(|| "Destination folder is missing".to_string())?;
    existing_ancestor_within(parent, destination_root, "Destination folder")?;
    Ok(())
}

fn path_exists(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok()
}

fn move_without_overwrite(
    from: &Path,
    to: &Path,
    conflict_message: &str,
    operation: &str,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;

        let from_wide = from
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect::<Vec<_>>();
        let to_wide = to
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect::<Vec<_>>();
        let result = unsafe { move_file_w(from_wide.as_ptr(), to_wide.as_ptr()) };
        if result == 0 {
            let error = std::io::Error::last_os_error();
            if error.kind() == std::io::ErrorKind::AlreadyExists
                || matches!(error.raw_os_error(), Some(80) | Some(183))
            {
                return Err(conflict_message.to_string());
            }
            return Err(format!(
                "{operation} failed without replacing the destination: {error}"
            ));
        }

        return Ok(());
    }

    #[cfg(not(windows))]
    {
        fs::hard_link(from, to).map_err(|error| {
            if error.kind() == std::io::ErrorKind::AlreadyExists {
                conflict_message.to_string()
            } else {
                format!("{operation} failed without replacing the destination: {error}")
            }
        })?;

        if let Err(error) = fs::remove_file(from) {
            return match fs::remove_file(to) {
                Ok(()) => Err(format!(
                    "{operation} failed; the new link was rolled back: {error}"
                )),
                Err(rollback_error) => Err(format!(
                    "{operation} failed: {error}; rollback of the destination link also failed: {rollback_error}"
                )),
            };
        }

        Ok(())
    }
}

fn apply_file_move(
    request: &MoveRequest,
    source_root: &Path,
    destination_root: &Path,
) -> Result<String, String> {
    let from = Path::new(&request.from_path);
    let requested = Path::new(&request.to_path);
    validate_move_paths(request, source_root, destination_root)?;
    let parent = requested
        .parent()
        .ok_or_else(|| "Destination folder is missing".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("Cannot create destination folder: {error}"))?;
    canonical_path_within(parent, destination_root, "Destination folder")?;
    if path_exists(requested) {
        return Err("Destination changed after preview; refusing to overwrite".to_string());
    }
    move_without_overwrite(
        from,
        requested,
        "Destination changed after preview; refusing to overwrite",
        "Move",
    )?;
    Ok(requested.to_string_lossy().to_string())
}

fn undo_file_move(
    request: &MoveRequest,
    source_root: &Path,
    destination_root: &Path,
) -> Result<(), String> {
    let from = Path::new(&request.from_path);
    let original = Path::new(&request.to_path);
    if !contains_no_parent_traversal(original) || !contains_no_parent_traversal(from) {
        return Err("Parent-directory traversal is not allowed".to_string());
    }
    if !path_exists(from) {
        return Err(if path_exists(original) {
            "Moved file is missing and a file already exists at the original location; the restore was not attempted".to_string()
        } else {
            "Moved file is inaccessible: recorded destination not found".to_string()
        });
    }
    if path_exists(original) {
        return Err("Original destination conflict: refusing to overwrite".to_string());
    }
    let moved_metadata = fs::symlink_metadata(from)
        .map_err(|error| format!("Moved file is inaccessible: {error}"))?;
    if moved_metadata.file_type().is_symlink() || !moved_metadata.is_file() {
        return Err("Moved path is not a regular file".to_string());
    }
    canonical_path_within(from, destination_root, "Moved file")?;
    let parent = original
        .parent()
        .ok_or_else(|| "Original folder is missing".to_string())?;
    existing_ancestor_within_either(parent, source_root, destination_root, "Original folder")?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("Cannot create original folder: {error}"))?;
    canonical_path_within_either(parent, source_root, destination_root, "Original folder")?;
    move_without_overwrite(
        from,
        original,
        "Original destination conflict: refusing to overwrite",
        "Restore",
    )
}

fn reserve_undo_paths(from: &Path, to: &Path, reserved: &mut HashSet<String>) -> bool {
    let from_key = path_key(from);
    let to_key = path_key(to);
    if from_key == to_key || reserved.contains(&from_key) || reserved.contains(&to_key) {
        return false;
    }
    reserved.insert(from_key);
    reserved.insert(to_key);
    true
}

#[tauri::command]
pub async fn select_folder(
    window: tauri::Window,
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
) -> Result<String, String> {
    let path = choose_and_authorize_folder(&app, &window, "source")?;
    selected_folders.set_source(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn select_destination_folder(
    window: tauri::Window,
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
) -> Result<String, String> {
    let path = choose_and_authorize_folder(&app, &window, "destination")?;
    selected_folders.set_destination(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn restore_source_folder(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
    folder_path: String,
) -> Result<String, String> {
    let path = authorize_folder(&app, Path::new(&folder_path), "source")?;
    selected_folders.set_source(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn restore_destination_folder(
    app: AppHandle,
    selected_folders: State<'_, SelectedFolders>,
    folder_path: String,
) -> Result<String, String> {
    let path = authorize_folder(&app, Path::new(&folder_path), "destination")?;
    selected_folders.set_destination(path.clone())?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn clear_source_folder(selected_folders: State<'_, SelectedFolders>) -> Result<(), String> {
    selected_folders.clear_source()
}

/// Grant asset-protocol access to a folder without changing the selected
/// source/destination roots. Used to re-authorize every watched folder on
/// startup so previews keep working after a restart.
#[tauri::command]
pub fn authorize_folder_path(app: AppHandle, folder_path: String) -> Result<String, String> {
    let canonical = authorize_folder(&app, Path::new(&folder_path), "folder")?;
    Ok(canonical.to_string_lossy().to_string())
}

#[tauri::command]
pub fn clear_destination_folder(
    selected_folders: State<'_, SelectedFolders>,
) -> Result<(), String> {
    selected_folders.clear_destination()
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

    let scan_app = app.clone();
    let report = tauri::async_runtime::spawn_blocking(move || {
        scan_directory(
            &path,
            Some(&|progress| {
                let _ = scan_app.emit("scan-progress", progress);
            }),
        )
    })
    .await
    .map_err(|error| format!("Scanner task failed: {error}"))??;

    if !report.warnings.is_empty() {
        let _ = app.emit("scan-warnings", report.warnings);
    }

    Ok(report.files)
}

#[tauri::command]
pub fn preview_safe_moves(
    selected_folders: State<'_, SelectedFolders>,
    moves: Vec<MoveRequest>,
) -> Result<Vec<MoveResult>, String> {
    if moves.is_empty() {
        return Err("No files selected".to_string());
    }

    let (source_root, destination_root) = selected_folders.roots()?;
    let mut reserved = HashSet::new();
    let mut results = Vec::with_capacity(moves.len());
    for request in moves {
        let result = (|| -> Result<PathBuf, String> {
            validate_move_paths(&request, &source_root, &destination_root)?;
            resolve_destination(
                Path::new(&request.to_path),
                request.conflict_resolution.as_deref(),
                &reserved,
            )
        })();

        match result {
            Ok(destination) => {
                reserved.insert(path_key(&destination));
                results.push(MoveResult {
                    file_id: request.file_id,
                    from_path: request.from_path,
                    to_path: destination.to_string_lossy().to_string(),
                    status: "completed".to_string(),
                    error: None,
                });
            }
            Err(error) => results.push(MoveResult {
                file_id: request.file_id,
                from_path: request.from_path,
                to_path: request.to_path,
                status: "failed".to_string(),
                error: Some(error),
            }),
        }
    }
    Ok(results)
}

#[tauri::command]
pub async fn apply_safe_moves(
    selected_folders: State<'_, SelectedFolders>,
    confirmed: bool,
    moves: Vec<MoveRequest>,
) -> Result<Vec<MoveResult>, String> {
    if !confirmed {
        return Err("Explicit confirmation is required".to_string());
    }
    if moves.is_empty() {
        return Err("No files selected".to_string());
    }

    let (source_root, destination_root) = selected_folders.roots()?;
    let mut results = Vec::with_capacity(moves.len());
    for request in moves {
        let result = apply_file_move(&request, &source_root, &destination_root);

        match result {
            Ok(destination) => results.push(MoveResult {
                file_id: request.file_id,
                from_path: request.from_path,
                to_path: destination,
                status: "completed".to_string(),
                error: None,
            }),
            Err(error) => results.push(MoveResult {
                file_id: request.file_id,
                from_path: request.from_path,
                to_path: request.to_path,
                status: "failed".to_string(),
                error: Some(error),
            }),
        }
    }
    Ok(results)
}

#[tauri::command]
pub async fn undo_safe_moves(
    selected_folders: State<'_, SelectedFolders>,
    confirmed: bool,
    moves: Vec<MoveRequest>,
) -> Result<Vec<MoveResult>, String> {
    if !confirmed {
        return Err("Explicit confirmation is required".to_string());
    }
    if moves.is_empty() {
        return Err("No files are selected to undo".to_string());
    }

    let (source_root, destination_root) = selected_folders.roots()?;
    let mut results = Vec::with_capacity(moves.len());
    let mut reserved_paths = HashSet::new();
    for request in moves {
        let from = Path::new(&request.from_path);
        let to = Path::new(&request.to_path);
        let result = if reserve_undo_paths(from, to, &mut reserved_paths) {
            undo_file_move(&request, &source_root, &destination_root)
        } else {
            Err("Duplicate undo path; refusing to move a file more than once".to_string())
        };
        match result {
            Ok(()) => results.push(MoveResult {
                file_id: request.file_id,
                from_path: request.from_path,
                to_path: request.to_path,
                status: "undone".to_string(),
                error: None,
            }),
            Err(error) => results.push(MoveResult {
                file_id: request.file_id,
                from_path: request.from_path,
                to_path: request.to_path,
                status: "failed".to_string(),
                error: Some(error),
            }),
        }
    }
    Ok(results)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PathCheckResult {
    pub path: String,
    pub exists: bool,
}

#[tauri::command]
pub fn check_path_exists(path: String) -> Result<PathCheckResult, String> {
    let path_obj = Path::new(&path);
    if !contains_no_parent_traversal(path_obj) {
        return Err("Parent-directory traversal is not allowed".to_string());
    }
    // try_exists distinguishes "definitely missing" (Ok(false)) from
    // filesystem errors such as permission denied (Err). Recovery must never
    // treat an inaccessible path as missing, so errors propagate to the
    // caller and leave the operation pending for a later retry.
    let exists = path_obj
        .try_exists()
        .map_err(|error| format!("Cannot verify path existence: {error}"))?;
    Ok(PathCheckResult { path, exists })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;
    use tempfile::TempDir;

    #[test]
    fn rejects_parent_traversal() {
        assert!(!contains_no_parent_traversal(Path::new("../secret.txt")));
        assert!(contains_no_parent_traversal(Path::new(
            "Downloads/file.txt"
        )));
    }

    #[test]
    fn duplicate_destination_gets_safe_suffix() {
        let temp = TempDir::new().unwrap();
        let requested = temp.path().join("photo.jpg");
        File::create(&requested).unwrap();
        let safe = resolve_destination(&requested, Some("rename"), &HashSet::new()).unwrap();
        assert_eq!(safe, temp.path().join("photo (2).jpg"));
        assert!(!safe.exists());
    }

    #[test]
    fn skip_conflict_preserves_existing_destination() {
        let temp = TempDir::new().unwrap();
        let requested = temp.path().join("photo.jpg");
        fs::write(&requested, b"existing").unwrap();

        assert!(resolve_destination(&requested, Some("skip"), &HashSet::new()).is_err());
        assert_eq!(fs::read(requested).unwrap(), b"existing");
    }

    #[test]
    fn rename_conflict_never_selects_an_existing_path() {
        let temp = TempDir::new().unwrap();
        let requested = temp.path().join("photo.jpg");
        fs::write(&requested, b"existing").unwrap();

        let destination = resolve_destination(&requested, Some("rename"), &HashSet::new()).unwrap();
        assert_eq!(destination, temp.path().join("photo (2).jpg"));
        assert!(!destination.exists());
        assert_eq!(fs::read(requested).unwrap(), b"existing");
    }

    #[test]
    fn rename_conflict_accounts_for_other_planned_destinations() {
        let temp = TempDir::new().unwrap();
        let requested = temp.path().join("photo.jpg");
        let mut reserved = HashSet::new();
        reserved.insert(path_key(&requested));

        let destination = resolve_destination(&requested, Some("rename"), &reserved).unwrap();
        assert_eq!(destination, temp.path().join("photo (2).jpg"));
        assert!(!destination.exists());
    }

    #[test]
    fn root_scope_check_is_strict() {
        let root = Path::new("C:\\Users\\test\\Downloads");
        assert!(is_within(
            Path::new("C:\\Users\\test\\Downloads\\photo.jpg"),
            root
        ));
        assert!(!is_within(
            Path::new("C:\\Users\\test\\Documents\\photo.jpg"),
            root
        ));
    }

    #[test]
    fn existing_files_may_be_moved_between_selected_roots() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let destination_file = destination_root.join("Images").join("photo.jpg");
        fs::create_dir_all(destination_file.parent().unwrap()).unwrap();
        File::create(&destination_file).unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        assert!(
            canonical_path_within_either(
                &destination_file,
                &source_root,
                &destination_root,
                "Source file"
            )
            .is_ok()
        );
        assert!(
            existing_ancestor_within_either(
                destination_file.parent().unwrap(),
                &source_root,
                &destination_root,
                "Original folder"
            )
            .is_ok()
        );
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

        assert!(
            existing_ancestor_within(&inside_path, &canonical_destination, "Destination folder")
                .is_ok()
        );
        assert!(
            existing_ancestor_within(&outside_path, &canonical_destination, "Destination folder")
                .is_err()
        );
        assert!(!destination_root.join("Images").exists());
    }

    #[test]
    fn file_move_and_undo_round_trip_preserves_contents() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let original = source_root.join("report.txt");
        let destination = destination_root.join("Documents").join("report.txt");
        fs::write(&original, b"sample contents").unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        let move_request = MoveRequest {
            file_id: 1,
            from_path: original.to_string_lossy().to_string(),
            to_path: destination.to_string_lossy().to_string(),
            conflict_resolution: None,
        };
        apply_file_move(&move_request, &source_root, &destination_root).unwrap();
        assert!(!original.exists());
        assert_eq!(fs::read(&destination).unwrap(), b"sample contents");

        let undo_request = MoveRequest {
            file_id: 1,
            from_path: destination.to_string_lossy().to_string(),
            to_path: original.to_string_lossy().to_string(),
            conflict_resolution: None,
        };
        undo_file_move(&undo_request, &source_root, &destination_root).unwrap();
        assert!(!destination.exists());
        assert_eq!(fs::read(&original).unwrap(), b"sample contents");
    }

    #[test]
    fn file_move_and_undo_refuse_to_overwrite_existing_files() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let source = source_root.join("source.txt");
        let existing_destination = destination_root.join("existing.txt");
        fs::write(&source, b"source contents").unwrap();
        fs::write(&existing_destination, b"keep destination").unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        let move_request = MoveRequest {
            file_id: 1,
            from_path: source.to_string_lossy().to_string(),
            to_path: existing_destination.to_string_lossy().to_string(),
            conflict_resolution: None,
        };
        assert!(apply_file_move(&move_request, &source_root, &destination_root).is_err());
        assert_eq!(fs::read(&source).unwrap(), b"source contents");
        assert_eq!(
            fs::read(&existing_destination).unwrap(),
            b"keep destination"
        );
        assert!(
            move_without_overwrite(
                &source,
                &existing_destination,
                "Destination conflict",
                "Move"
            )
            .is_err()
        );
        assert_eq!(fs::read(&source).unwrap(), b"source contents");
        assert_eq!(
            fs::read(&existing_destination).unwrap(),
            b"keep destination"
        );

        let moved = destination_root.join("moved.txt");
        let original = source_root.join("original.txt");
        fs::write(&moved, b"moved contents").unwrap();
        fs::write(&original, b"keep original").unwrap();
        let undo_request = MoveRequest {
            file_id: 2,
            from_path: moved.to_string_lossy().to_string(),
            to_path: original.to_string_lossy().to_string(),
            conflict_resolution: None,
        };
        assert!(undo_file_move(&undo_request, &source_root, &destination_root).is_err());
        assert_eq!(fs::read(&moved).unwrap(), b"moved contents");
        assert_eq!(fs::read(&original).unwrap(), b"keep original");
    }

    #[test]
    fn duplicate_undo_paths_are_rejected_before_a_second_move() {
        let mut reserved = HashSet::new();
        let moved = Path::new("C:\\organized\\photo.jpg");
        let original = Path::new("C:\\source\\photo.jpg");

        assert!(reserve_undo_paths(moved, original, &mut reserved));
        assert!(!reserve_undo_paths(moved, original, &mut reserved));
        assert!(!reserve_undo_paths(
            Path::new("c:\\ORGANIZED\\PHOTO.JPG"),
            Path::new("c:\\source\\other.jpg"),
            &mut reserved,
        ));
    }

    fn move_request(file_id: i64, from: &Path, to: &Path) -> MoveRequest {
        MoveRequest {
            file_id,
            from_path: from.to_string_lossy().to_string(),
            to_path: to.to_string_lossy().to_string(),
            conflict_resolution: None,
        }
    }

    #[test]
    fn collision_rename_move_and_undo_preserves_preexisting_file() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(destination_root.join("Images")).unwrap();
        let original = source_root.join("image.jpg");
        let preexisting = destination_root.join("Images").join("image.jpg");
        let renamed = destination_root.join("Images").join("image (2).jpg");
        fs::write(&original, b"moved contents").unwrap();
        fs::write(&preexisting, b"pre-existing contents").unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        // Preview resolves the collision to a "(2)" name; apply uses that path.
        let resolved = resolve_destination(&preexisting, Some("rename"), &HashSet::new()).unwrap();
        assert_eq!(resolved, renamed);

        apply_file_move(
            &move_request(1, &original, &resolved),
            &source_root,
            &destination_root,
        )
        .unwrap();
        assert!(!original.exists());
        assert_eq!(fs::read(&renamed).unwrap(), b"moved contents");
        assert_eq!(fs::read(&preexisting).unwrap(), b"pre-existing contents");

        // Undo restores only the organized file; the pre-existing file is untouched.
        undo_file_move(
            &move_request(1, &renamed, &original),
            &source_root,
            &destination_root,
        )
        .unwrap();
        assert_eq!(fs::read(&original).unwrap(), b"moved contents");
        assert!(!renamed.exists());
        assert_eq!(fs::read(&preexisting).unwrap(), b"pre-existing contents");

        // Exactly two files remain: the restored original and the untouched copy.
        let mut entries = fs::read_dir(destination_root.join("Images"))
            .unwrap()
            .map(|entry| entry.unwrap().file_name().to_string_lossy().to_string())
            .collect::<Vec<_>>();
        entries.sort();
        assert_eq!(entries, vec!["image.jpg".to_string()]);
        assert!(source_root.join("image.jpg").exists());
    }

    #[test]
    fn undo_fails_cleanly_when_moved_file_is_missing() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let original = source_root.join("gone.jpg");
        let moved = destination_root.join("gone.jpg");
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        let error = undo_file_move(
            &move_request(1, &moved, &original),
            &source_root,
            &destination_root,
        )
        .unwrap_err();
        assert!(error.contains("inaccessible"), "unexpected error: {error}");
        assert!(!original.exists());
        assert!(!moved.exists());
    }

    #[test]
    fn undo_reports_distinct_error_when_file_already_at_original() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let original = source_root.join("home.jpg");
        let moved = destination_root.join("home.jpg");
        fs::write(&original, b"already home").unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        let error = undo_file_move(
            &move_request(1, &moved, &original),
            &source_root,
            &destination_root,
        )
        .unwrap_err();
        assert!(
            error.contains("already exists at the original location"),
            "unexpected error: {error}"
        );
        assert_eq!(fs::read(&original).unwrap(), b"already home");
    }

    #[test]
    fn undo_refuses_when_both_paths_exist() {
        let temp = TempDir::new().unwrap();
        let source_root = temp.path().join("source");
        let destination_root = temp.path().join("organized");
        fs::create_dir_all(&source_root).unwrap();
        fs::create_dir_all(&destination_root).unwrap();
        let original = source_root.join("dup.jpg");
        let moved = destination_root.join("dup.jpg");
        fs::write(&original, b"original copy").unwrap();
        fs::write(&moved, b"moved copy").unwrap();
        let source_root = fs::canonicalize(source_root).unwrap();
        let destination_root = fs::canonicalize(destination_root).unwrap();

        let error = undo_file_move(
            &move_request(1, &moved, &original),
            &source_root,
            &destination_root,
        )
        .unwrap_err();
        assert!(
            error.contains("refusing to overwrite"),
            "unexpected error: {error}"
        );
        assert_eq!(fs::read(&original).unwrap(), b"original copy");
        assert_eq!(fs::read(&moved).unwrap(), b"moved copy");
    }

    #[test]
    fn check_path_exists_reports_existing_and_missing_paths() {
        let temp = TempDir::new().unwrap();
        let existing = temp.path().join("present.txt");
        fs::write(&existing, b"data").unwrap();
        let missing = temp.path().join("absent.txt");

        let present = check_path_exists(existing.to_string_lossy().to_string()).unwrap();
        assert!(present.exists);
        assert_eq!(present.path, existing.to_string_lossy());

        let absent = check_path_exists(missing.to_string_lossy().to_string()).unwrap();
        assert!(!absent.exists);
    }

    #[test]
    fn check_path_exists_rejects_parent_traversal() {
        let result = check_path_exists("..\\outside.txt".to_string());
        assert!(result.is_err());
        let result = check_path_exists("../outside.txt".to_string());
        assert!(result.is_err());
    }
}
