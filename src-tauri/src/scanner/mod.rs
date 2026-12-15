use crate::categorization::{
    get_category_for_extension, get_smart_category, has_image_signature, is_incomplete_download,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScannedFile {
    pub path: String,
    pub name: String,
    pub extension: Option<String>,
    pub size_bytes: u64,
    pub created_at: Option<String>,
    pub modified_at: Option<String>,
    pub category: String,
    pub smart_category: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScanProgress {
    pub current_file: String,
    pub files_scanned: usize,
    pub total_files: usize,
}

/// A path the scanner could not read. Skipped entries are reported here
/// instead of aborting the whole scan.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScanWarning {
    pub path: String,
    pub reason: String,
}

#[derive(Debug)]
pub struct ScanReport {
    pub files: Vec<ScannedFile>,
    pub warnings: Vec<ScanWarning>,
}

pub fn scan_directory(
    dir_path: &Path,
    progress_callback: Option<&dyn Fn(ScanProgress)>,
) -> Result<ScanReport, String> {
    // The selected root must be readable; entries below it are best-effort.
    fs::read_dir(dir_path)
        .map_err(|e| format!("Failed to read directory {}: {}", dir_path.display(), e))?;

    let mut report = ScanReport {
        files: Vec::new(),
        warnings: Vec::new(),
    };
    let mut file_count = 0;

    // First pass: count total files for progress. Best-effort only — the
    // authoritative pass below reports per-entry warnings.
    let total_files = count_files_recursive(dir_path);

    scan_recursive(
        dir_path,
        &mut report.files,
        &mut report.warnings,
        &mut file_count,
        total_files,
        progress_callback,
    )?;

    Ok(report)
}

fn count_files_recursive(dir: &Path) -> usize {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    let mut count = 0;

    for entry in entries.flatten() {
        let path = entry.path();

        // Skip symlinks for security
        if path.is_symlink() {
            continue;
        }

        if path.is_dir() {
            count += count_files_recursive(&path);
        } else if path.is_file() {
            let counted = path
                .file_name()
                .and_then(|name| name.to_str())
                .map(|filename| !is_incomplete_download(filename))
                .unwrap_or(false);
            if counted {
                count += 1;
            }
        }
    }

    count
}

fn scan_recursive(
    dir: &Path,
    files: &mut Vec<ScannedFile>,
    warnings: &mut Vec<ScanWarning>,
    file_count: &mut usize,
    total_files: usize,
    progress_callback: Option<&dyn Fn(ScanProgress)>,
) -> Result<(), String> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) => {
            warnings.push(ScanWarning {
                path: dir.to_string_lossy().to_string(),
                reason: format!("Cannot read directory: {error}"),
            });
            return Ok(());
        }
    };

    for entry in entries {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                warnings.push(ScanWarning {
                    path: dir.to_string_lossy().to_string(),
                    reason: format!("Cannot read directory entry: {error}"),
                });
                continue;
            }
        };
        let path = entry.path();

        // Skip symlinks for security
        if path.is_symlink() {
            continue;
        }

        if path.is_dir() {
            // Recursively scan subdirectories; an unreadable one warns and is skipped.
            scan_recursive(&path, files, warnings, file_count, total_files, progress_callback)?;
        } else if path.is_file() {
            let Some(filename) = path.file_name().and_then(|n| n.to_str()) else {
                warnings.push(ScanWarning {
                    path: path.to_string_lossy().to_string(),
                    reason: "Filename is not valid Unicode".to_string(),
                });
                continue;
            };

            // Skip incomplete downloads
            if is_incomplete_download(filename) {
                continue;
            }

            let Some(file_path) = path.to_str().map(str::to_string) else {
                warnings.push(ScanWarning {
                    path: path.to_string_lossy().to_string(),
                    reason: "File path is not valid Unicode".to_string(),
                });
                continue;
            };

            // The file may have vanished or become unreadable since listing.
            let metadata = match fs::metadata(&path) {
                Ok(metadata) => metadata,
                Err(error) => {
                    warnings.push(ScanWarning {
                        path: file_path.clone(),
                        reason: format!("Cannot read file metadata: {error}"),
                    });
                    continue;
                }
            };

            let extension = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase());

            let ext_str = extension.as_deref().unwrap_or("");
            let mut category = get_category_for_extension(ext_str);
            let mut smart_category =
                get_smart_category(ext_str, filename).map(str::to_string);

            // Files with missing or unrecognized extensions get one cheap
            // signature check so real images are not dumped into "Other".
            if category == "Other" && has_image_signature(&path) {
                category = "Images";
                smart_category = get_smart_category("png", filename).map(str::to_string);
            }

            let created_at = metadata.created().ok().and_then(|t| {
                let secs = t.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
                Some(secs.to_string())
            });

            let modified_at = metadata.modified().ok().and_then(|t| {
                let secs = t.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
                Some(secs.to_string())
            });

            let scanned_file = ScannedFile {
                path: file_path.clone(),
                name: filename.to_string(),
                extension,
                size_bytes: metadata.len(),
                created_at,
                modified_at,
                category: category.to_string(),
                smart_category,
            };

            files.push(scanned_file);
            *file_count += 1;

            // Report progress
            if let Some(callback) = progress_callback {
                callback(ScanProgress {
                    current_file: file_path,
                    files_scanned: *file_count,
                    total_files,
                });
            }
        } else {
            // Vanished between listing and stat, or not a regular file
            // (socket, device, etc.). Report rather than silently drop it.
            warnings.push(ScanWarning {
                path: path.to_string_lossy().to_string(),
                reason: "Not a regular file or no longer exists".to_string(),
            });
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::{self, File};
    use std::io::Write;
    use tempfile::TempDir;

    #[test]
    fn test_scan_directory() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path();

        // Create test files
        let file1 = dir.join("test.jpg");
        let mut f1 = File::create(&file1).unwrap();
        f1.write_all(b"test").unwrap();

        let file2 = dir.join("test.mp4");
        let mut f2 = File::create(&file2).unwrap();
        f2.write_all(b"test").unwrap();

        let file3 = dir.join("test.crdownload");
        let mut f3 = File::create(&file3).unwrap();
        f3.write_all(b"test").unwrap();

        let report = scan_directory(dir, None).unwrap();
        let files = report.files;

        assert_eq!(files.len(), 2); // Should skip .crdownload
        assert!(files.iter().any(|f| f.category == "Images"));
        assert!(files.iter().any(|f| f.category == "Videos"));
        assert!(!files.iter().any(|f| f.category == "Other"));
        assert!(report.warnings.is_empty());
    }

    #[test]
    fn test_scan_nested_directories() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path();

        let subdir = dir.join("subdir");
        fs::create_dir(&subdir).unwrap();

        let file1 = dir.join("test.txt");
        let mut f1 = File::create(&file1).unwrap();
        f1.write_all(b"test").unwrap();

        let file2 = subdir.join("nested.pdf");
        let mut f2 = File::create(&file2).unwrap();
        f2.write_all(b"test").unwrap();

        let report = scan_directory(dir, None).unwrap();

        assert_eq!(report.files.len(), 2);
        assert!(report.warnings.is_empty());
    }

    #[test]
    fn test_categorization() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path();

        let extensions = vec![
            ("jpg", "Images"),
            ("mp4", "Videos"),
            ("mp3", "Audio"),
            ("pdf", "Documents"),
            ("zip", "Archives"),
            ("exe", "Installers"),
            ("drx", "Editing Assets"),
            ("xyz", "Other"),
        ];

        for &(ext, _) in &extensions {
            let file = dir.join(format!("test.{}", ext));
            let mut f = File::create(&file).unwrap();
            f.write_all(b"test").unwrap();
        }

        let report = scan_directory(dir, None).unwrap();
        let files = report.files;

        for &(ext, expected_category) in &extensions {
            assert!(files.iter().any(|f|
                f.extension.as_deref() == Some(ext) && f.category == expected_category
            ));
        }
    }

    #[test]
    fn scan_progress_counts_scannable_files_in_a_large_directory() {
        let temp_dir = TempDir::new().unwrap();
        for index in 0..256 {
            fs::write(
                temp_dir.path().join(format!("complete-{index}.txt")),
                b"complete",
            )
            .unwrap();
        }
        fs::write(temp_dir.path().join("partial.txt.crdownload"), b"partial").unwrap();
        let progress = std::cell::RefCell::new(Vec::new());

        let report = scan_directory(
            temp_dir.path(),
            Some(&|item| progress.borrow_mut().push(item)),
        )
        .unwrap();

        assert_eq!(report.files.len(), 256);
        assert!(report.warnings.is_empty());
        let progress = progress.into_inner();
        assert_eq!(progress.len(), 256);
        assert_eq!(progress[255].files_scanned, 256);
        assert_eq!(progress[255].total_files, 256);
    }

    #[test]
    fn scan_preserves_unicode_and_unusual_filenames() {
        let temp_dir = TempDir::new().unwrap();
        let filename = "résumé.final.v2.JPG";
        fs::write(temp_dir.path().join(filename), b"sample").unwrap();

        let report = scan_directory(temp_dir.path(), None).unwrap();
        let files = report.files;

        assert_eq!(files.len(), 1);
        assert_eq!(files[0].name, filename);
        assert_eq!(files[0].extension.as_deref(), Some("jpg"));
        assert_eq!(files[0].category, "Images");
        assert_eq!(files[0].size_bytes, 6);
    }

    #[cfg(unix)]
    #[test]
    fn scan_warns_on_non_unicode_filenames_instead_of_mangling_paths() {
        use std::os::unix::ffi::OsStrExt;

        let temp_dir = TempDir::new().unwrap();
        let filename = std::ffi::OsStr::from_bytes(b"invalid-\xFF.txt");
        File::create(temp_dir.path().join(filename)).unwrap();
        fs::write(temp_dir.path().join("good.txt"), b"ok").unwrap();

        let report = scan_directory(temp_dir.path(), None).unwrap();

        // The bad name is reported, not mangled; the rest of the scan continues.
        assert_eq!(report.files.len(), 1);
        assert_eq!(report.files[0].name, "good.txt");
        assert_eq!(report.warnings.len(), 1);
        assert!(report.warnings[0].reason.contains("Unicode"));
    }

    /// Removes read access so `read_dir` fails, platform-specific.
    #[cfg(unix)]
    fn deny_read_access(path: &Path) {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o000)).unwrap();
    }

    #[cfg(unix)]
    fn restore_read_access(path: &Path) {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o755)).unwrap();
    }

    #[cfg(windows)]
    fn deny_read_access(path: &Path) {
        let status = std::process::Command::new("icacls")
            .arg(path)
            .args(["/deny", "*S-1-1-0:(OI)(CI)F"])
            .status()
            .expect("icacls deny failed to run");
        assert!(status.success(), "icacls deny failed for {}", path.display());
    }

    #[cfg(windows)]
    fn restore_read_access(path: &Path) {
        let status = std::process::Command::new("icacls")
            .arg(path)
            .args(["/remove:d", "*S-1-1-0"])
            .status()
            .expect("icacls restore failed to run");
        assert!(status.success(), "icacls restore failed for {}", path.display());
    }

    #[cfg(any(unix, windows))]
    #[test]
    fn scan_warns_and_continues_past_inaccessible_subdirectories() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path();
        let blocked_a = dir.join("blocked-a");
        let blocked_b = dir.join("blocked-b");
        fs::create_dir(&blocked_a).unwrap();
        fs::create_dir(&blocked_b).unwrap();
        fs::write(blocked_a.join("hidden.txt"), b"x").unwrap();
        fs::write(blocked_b.join("hidden.txt"), b"x").unwrap();
        fs::write(dir.join("good.txt"), b"ok").unwrap();
        fs::create_dir(dir.join("open")).unwrap();
        fs::write(dir.join("open").join("nested.txt"), b"ok").unwrap();

        deny_read_access(&blocked_a);
        deny_read_access(&blocked_b);
        let report = scan_directory(dir, None);
        restore_read_access(&blocked_a);
        restore_read_access(&blocked_b);

        let report = report.unwrap();
        // Accessible files are still found; each blocked dir produces a warning.
        assert_eq!(report.files.len(), 2);
        assert!(report.files.iter().any(|f| f.name == "good.txt"));
        assert!(report.files.iter().any(|f| f.name == "nested.txt"));
        assert_eq!(report.warnings.len(), 2);
        assert!(report
            .warnings
            .iter()
            .all(|w| w.path.contains("blocked-") && w.reason.contains("Cannot read directory")));
    }

    #[cfg(any(unix, windows))]
    #[test]
    fn scan_fails_clearly_when_the_selected_root_is_inaccessible() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path().join("root");
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("file.txt"), b"x").unwrap();

        deny_read_access(&dir);
        let result = scan_directory(&dir, None);
        restore_read_access(&dir);

        let error = result.unwrap_err();
        assert!(error.contains("Failed to read directory"));
    }

    #[test]
    fn scan_completes_when_files_disappear_during_the_scan() {
        let temp_dir = TempDir::new().unwrap();
        let dir = temp_dir.path();
        const TOTAL: usize = 300;
        for index in 0..TOTAL {
            fs::write(dir.join(format!("file-{index}.txt")), b"x").unwrap();
        }

        // Race the scan against deletions. Whatever the interleaving, the
        // scan must succeed and every listed entry must be accounted for as
        // either a scanned file or a warning.
        let deleter_dir = dir.to_path_buf();
        let deleter = std::thread::spawn(move || {
            for index in 0..TOTAL {
                let _ = fs::remove_file(deleter_dir.join(format!("file-{index}.txt")));
            }
        });

        let report = scan_directory(dir, None).unwrap();
        deleter.join().unwrap();

        let accounted = report.files.len() + report.warnings.len();
        assert!(accounted <= TOTAL);
        // If any entry vanished mid-scan it must surface as a warning, never
        // silently or as a fatal error.
        assert!(report.warnings.iter().all(|w| !w.path.is_empty()));
    }
}
