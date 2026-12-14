mod background;
mod commands;
mod db;
mod indexer;
mod models;
mod paddle_runtime;
mod search;
mod smb;
mod startup;
mod updater;
mod utils;
mod watcher;

use commands::ocr_control::OcrTaskManager;
use commands::rapid_ocr::RapidOcrWorkerPool;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_sql::Builder::new().build())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // Initialize logging
            app.handle().plugin(
                tauri_plugin_log::Builder::default()
                    .level(log::LevelFilter::Info)
                    .level_for("tantivy", log::LevelFilter::Warn)
                    .max_file_size(5 * 1024 * 1024)
                    .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepSome(3))
                    .build(),
            )?;

            app.manage(startup::StartupState::default());
            app.manage(updater::UpdateManager::default());
            app.manage(OcrTaskManager::default());
            app.manage(RapidOcrWorkerPool::default());
            startup::start(app.handle().clone())?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Folders
            commands::folders::add_folder,
            commands::folders::remove_folder,
            commands::folders::list_folders,
            commands::folders::update_folder,
            // Files
            commands::files::list_files,
            commands::files::get_file,
            commands::files::delete_file_record,
            commands::files::get_file_count,
            // Index
            commands::index::start_indexing,
            commands::index::pause_indexing,
            commands::index::get_index_status,
            commands::index::reindex_file,
            // Search
            commands::search::search,
            commands::search::analyze_search_query,
            startup::get_startup_status,
            updater::get_app_update_status,
            updater::check_app_update,
            updater::download_app_update,
            updater::install_app_update,
            // Runtime logs
            commands::logs::get_runtime_logs,
            // Viewer
            commands::viewer::read_file_bytes,
            commands::viewer::read_file_bytes_range,
            commands::viewer::show_in_folder,
            commands::viewer::save_pdf_as,
            // OCR
            commands::ocr::check_ocr_health,
            commands::ocr::submit_ocr_task,
            commands::ocr::query_ocr_task,
            commands::ocr::get_ocr_result,
            commands::ocr::sync_ocr_parse,
            commands::ocr::get_windows_ocr_status,
            commands::ocr::run_windows_ocr,
            commands::ocr::cancel_ocr_task,
            commands::ocr::cancel_all_ocr_tasks,
            commands::paddle_ocr::get_paddle_ocr_status,
            commands::paddle_ocr::install_paddle_ocr,
            commands::paddle_ocr::run_paddle_ocr,
            commands::rapid_ocr::get_rapid_ocr_status,
            commands::rapid_ocr::install_rapid_ocr,
            commands::rapid_ocr::run_rapid_ocr,
            commands::ocr::get_ocr_output_dir,
            commands::ocr::list_ocr_candidates,
            commands::ocr::list_ocr_candidate_refs,
            // Settings
            commands::settings::get_setting,
            commands::settings::set_setting,
            commands::settings::get_db_path,
            commands::settings::vacuum_database,
            commands::settings::get_openai_config,
            commands::settings::set_openai_config,
            commands::settings::test_openai_connection,
            commands::settings::get_search_backend_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn find_elasticsearch_distribution<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("resources").join("elasticsearch"));
        candidates.push(resource_dir.join("elasticsearch"));
    }

    #[cfg(debug_assertions)]
    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("elasticsearch"),
    );

    candidates
        .into_iter()
        .find_map(resolve_elasticsearch_distribution)
}

fn resolve_elasticsearch_distribution(path: PathBuf) -> Option<PathBuf> {
    if is_elasticsearch_distribution(&path) {
        return Some(path);
    }

    std::fs::read_dir(path)
        .ok()?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .find(|candidate| is_elasticsearch_distribution(candidate))
}

fn is_elasticsearch_distribution(path: &Path) -> bool {
    path.join("bin")
        .join(if cfg!(windows) {
            "elasticsearch.bat"
        } else {
            "elasticsearch"
        })
        .is_file()
}
