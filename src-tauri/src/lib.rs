mod categorization;
mod scanner;
mod commands;

use commands::{
  apply_safe_moves, scan_folder, select_destination_folder, select_folder, undo_safe_moves,
  SelectedFolders,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(SelectedFolders::default())
    .plugin(tauri_plugin_dialog::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      select_folder,
      select_destination_folder,
      scan_folder,
      apply_safe_moves,
      undo_safe_moves
    ])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
