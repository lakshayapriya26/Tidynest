mod categorization;
mod scanner;
mod commands;

use commands::{
  apply_safe_moves, authorize_folder_path, check_path_exists, clear_destination_folder,
  clear_source_folder, restore_destination_folder, preview_safe_moves,
  restore_source_folder, scan_folder, select_destination_folder, select_folder, undo_safe_moves,
  SelectedFolders,
};
use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let migrations = vec![
    Migration {
      version: 1,
      description: "create_initial_tables",
      sql: include_str!("../../migrations/001_initial.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 2,
      description: "track_watched_folder_status",
      sql: include_str!("../../migrations/002_watched_folder_status.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 3,
      description: "add_operation_type",
      sql: include_str!("../../migrations/003_operation_type.sql"),
      kind: MigrationKind::Up,
    },
    Migration {
      version: 4,
      description: "add_smart_category",
      sql: include_str!("../../migrations/004_smart_category.sql"),
      kind: MigrationKind::Up,
    },
  ];

  tauri::Builder::default()
    .manage(SelectedFolders::default())
    .plugin(tauri_plugin_dialog::init())
    .plugin(
      tauri_plugin_sql::Builder::default()
        .add_migrations("sqlite:tidynest.db", migrations)
        .build(),
    )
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
      restore_source_folder,
      restore_destination_folder,
      clear_source_folder,
      clear_destination_folder,
      scan_folder,
      preview_safe_moves,
      apply_safe_moves,
      undo_safe_moves,
      check_path_exists,
      authorize_folder_path
    ])
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
