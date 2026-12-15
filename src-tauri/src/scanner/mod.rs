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

pub fn scan_directory(
    dir_path: &Path,
    progress_callback: Option<&dyn Fn(ScanProgress)>,
) -> Result<Vec<ScannedFile>, String> {
    let mut files = Vec::new();
    let mut file_count = 0;

    // First pass: count total files for progress
    let total_files = count_files_recursive(dir_path)?;

    // Second pass: actually scan
    scan_recursive(
        dir_path,
        &mut files,
        &mut file_count,
        total_files,
        progress_callback,
    )?;

    Ok(files)
}

fn count_files_recursive(dir: &Path) -> Result<usize, String> {
    let mut count = 0;

    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory {}: {}", dir.display(), e))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();

        // Skip symlinks for security
        if path.is_symlink() {
            continue;
        }

        if path.is_dir() {
            count += count_files_recursive(&path)?;
        } else if path.is_file() {
            let filename = path
                .file_name()
                .and_then(|name| name.to_str())
                .ok_or_else(|| format!("Filename is not valid Unicode: {}", path.display()))?;
            if !is_incomplete_download(filename) {
                count += 1;
            }
        }
    }

    Ok(count)
}

fn scan_recursive(
    dir: &Path,
    files: &mut Vec<ScannedFile>,
    file_count: &mut usize,
    total_files: usize,
    progress_callback: Option<&dyn Fn(ScanProgress)>,
) -> Result<(), String> {
    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory {}: {}", dir.display(), e))?;

    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read entry: {}", e))?;
        let path = entry.path();

        // Skip symlinks for security
        if path.is_symlink() {
            continue;
        }

        if path.is_dir() {
            // Recursively scan subdirectories
            scan_recursive(&path, files, file_count, total_files, progress_callback)?;
        } else if path.is_file() {
            let filename = path
                .file_name()
                .and_then(|n| n.to_str())
                .ok_or_else(|| format!("Filename is not valid Unicode: {}", path.display()))?;

            // Skip incomplete downloads
            if is_incomplete_download(filename) {
                continue;
            }

            let file_path = path
                .to_str()
                .ok_or_else(|| format!("File path is not valid Unicode: {}", path.display()))?
                .to_string();

            // Try to get file metadata
            let metadata = fs::metadata(&path)
                .map_err(|e| format!("Failed to read metadata for {}: {}", path.display(), e))?;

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

        let files = scan_directory(dir, None).unwrap();

        assert_eq!(files.len(), 2); // Should skip .crdownload
        assert!(files.iter().any(|f| f.category == "Images"));
        assert!(files.iter().any(|f| f.category == "Videos"));
        assert!(!files.iter().any(|f| f.category == "Other"));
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

        let files = scan_directory(dir, None).unwrap();

        assert_eq!(files.len(), 2);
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

        let files = scan_directory(dir, None).unwrap();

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

        let files = scan_directory(
            temp_dir.path(),
            Some(&|item| progress.borrow_mut().push(item)),
        )
        .unwrap();

        assert_eq!(files.len(), 256);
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

        let files = scan_directory(temp_dir.path(), None).unwrap();

        assert_eq!(files.len(), 1);
        assert_eq!(files[0].name, filename);
        assert_eq!(files[0].extension.as_deref(), Some("jpg"));
        assert_eq!(files[0].category, "Images");
        assert_eq!(files[0].size_bytes, 6);
    }

    #[cfg(unix)]
    #[test]
    fn scan_rejects_non_unicode_filenames_instead_of_mangling_paths() {
        use std::os::unix::ffi::OsStrExt;

        let temp_dir = TempDir::new().unwrap();
        let filename = std::ffi::OsStr::from_bytes(b"invalid-\xFF.txt");
        File::create(temp_dir.path().join(filename)).unwrap();

        let error = scan_directory(temp_dir.path(), None).unwrap_err();

        assert!(error.contains("Filename is not valid Unicode"));
    }
}
