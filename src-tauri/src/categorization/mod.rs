use std::collections::HashMap;

pub fn get_category_for_extension(extension: &str) -> &'static str {
    let ext = extension.to_lowercase();
    
    match ext.as_str() {
        // Images
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "svg" | "bmp" => "Images",
        
        // Videos
        "mp4" | "mov" | "avi" | "mkv" | "webm" => "Videos",
        
        // Audio
        "mp3" | "wav" | "m4a" | "flac" | "ogg" | "aac" => "Audio",
        
        // Documents
        "pdf" | "doc" | "docx" | "txt" | "ppt" | "pptx" | "xls" | "xlsx" => "Documents",
        
        // Archives
        "zip" | "rar" | "7z" | "tar" | "gz" => "Archives",
        
        // Editing Assets and Plugins (DaVinci Resolve, etc.)
        "drx" | "drfx" | "cube" | "lut" => "Editing Assets",
        
        // Installers
        "exe" | "msi" => "Installers",
        
        // Default
        _ => "Other",
    }
}

pub fn is_incomplete_download(filename: &str) -> bool {
    let lowercase = filename.to_lowercase();
    let incomplete_extensions = [
        ".crdownload",
        ".part",
        ".tmp",
        ".download",
        ".!ut",
        ".dl",
    ];
    
    incomplete_extensions.iter().any(|ext| lowercase.ends_with(ext))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_image_extensions() {
        assert_eq!(get_category_for_extension("jpg"), "Images");
        assert_eq!(get_category_for_extension("PNG"), "Images");
        assert_eq!(get_category_for_extension("svg"), "Images");
    }

    #[test]
    fn test_video_extensions() {
        assert_eq!(get_category_for_extension("mp4"), "Videos");
        assert_eq!(get_category_for_extension("MKV"), "Videos");
    }

    #[test]
    fn test_audio_extensions() {
        assert_eq!(get_category_for_extension("mp3"), "Audio");
        assert_eq!(get_category_for_extension("FLAC"), "Audio");
    }

    #[test]
    fn test_document_extensions() {
        assert_eq!(get_category_for_extension("pdf"), "Documents");
        assert_eq!(get_category_for_extension("docx"), "Documents");
    }

    #[test]
    fn test_archive_extensions() {
        assert_eq!(get_category_for_extension("zip"), "Archives");
        assert_eq!(get_category_for_extension("7z"), "Archives");
    }

    #[test]
    fn test_installer_extensions() {
        assert_eq!(get_category_for_extension("exe"), "Installers");
        assert_eq!(get_category_for_extension("msi"), "Installers");
    }

    #[test]
    fn test_editing_asset_extensions() {
        assert_eq!(get_category_for_extension("drx"), "Editing Assets");
        assert_eq!(get_category_for_extension("cube"), "Editing Assets");
    }

    #[test]
    fn test_other_extensions() {
        assert_eq!(get_category_for_extension("xyz"), "Other");
        assert_eq!(get_category_for_extension(""), "Other");
    }

    #[test]
    fn test_incomplete_downloads() {
        assert!(is_incomplete_download("file.crdownload"));
        assert!(is_incomplete_download("file.part"));
        assert!(is_incomplete_download("file.tmp"));
        assert!(is_incomplete_download("file.download"));
        assert!(is_incomplete_download("FILE.CRDOWNLOAD"));
    }

    #[test]
    fn test_complete_files() {
        assert!(!is_incomplete_download("file.jpg"));
        assert!(!is_incomplete_download("file.mp4"));
        assert!(!is_incomplete_download("file"));
    }
}
