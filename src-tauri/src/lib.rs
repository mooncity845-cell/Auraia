use auraia_core::{
    AppResult, Bootstrap, DirectoryListing, ErrorCode, FilePreview, Project, Service, Settings,
    TerminalReply,
};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

struct Backend {
    database: Option<PathBuf>,
    session: Mutex<Option<Arc<Service>>>,
}

impl Backend {
    fn service(&self) -> AppResult<Arc<Service>> {
        let mut session = self.session.lock().map_err(|_| ErrorCode::Internal)?;
        if let Some(service) = session.as_ref() {
            return Ok(Arc::clone(service));
        }
        let directory = self.database.as_ref().ok_or(ErrorCode::Storage)?;
        std::fs::create_dir_all(directory).map_err(|_| ErrorCode::Storage)?;
        let service = Arc::new(Service::open(&directory.join("auraia.sqlite3"))?);
        *session = Some(Arc::clone(&service));
        Ok(service)
    }
}

async fn with_service<T: Send + 'static>(
    state: State<'_, Arc<Backend>>,
    op: impl FnOnce(&Service) -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    let state = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
        let service = state.service()?;
        op(&service)
    })
    .await
    .map_err(|_| ErrorCode::Internal)?
}

#[tauri::command]
async fn bootstrap(state: State<'_, Arc<Backend>>) -> AppResult<Bootstrap> {
    with_service(state, Service::bootstrap).await
}

#[tauri::command]
async fn save_settings(state: State<'_, Arc<Backend>>, settings: Settings) -> AppResult<Settings> {
    with_service(state, move |service| service.save_settings(settings)).await
}

#[tauri::command]
async fn create_project(
    app: AppHandle,
    state: State<'_, Arc<Backend>>,
    name: String,
) -> AppResult<Option<Project>> {
    let name = Service::validate_name(&name)?.to_owned();
    with_service(state, move |service| {
        let Some(parent) = app.dialog().file().blocking_pick_folder() else {
            return Ok(None);
        };
        let parent = parent.into_path().map_err(|_| ErrorCode::InvalidPath)?;
        service.create_project(&parent, &name).map(Some)
    })
    .await
}

#[tauri::command]
async fn open_project(
    app: AppHandle,
    state: State<'_, Arc<Backend>>,
) -> AppResult<Option<Project>> {
    with_service(state, move |service| {
        let Some(folder) = app.dialog().file().blocking_pick_folder() else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|_| ErrorCode::InvalidPath)?;
        service.open_project(&folder).map(Some)
    })
    .await
}

#[tauri::command]
async fn open_recent(state: State<'_, Arc<Backend>>, project_id: i64) -> AppResult<Project> {
    with_service(state, move |service| service.open_recent(project_id)).await
}

#[tauri::command]
async fn list_files(
    state: State<'_, Arc<Backend>>,
    project_id: i64,
    path: String,
) -> AppResult<DirectoryListing> {
    with_service(state, move |service| service.list_files(project_id, &path)).await
}

#[tauri::command]
async fn read_file(
    state: State<'_, Arc<Backend>>,
    project_id: i64,
    path: String,
) -> AppResult<FilePreview> {
    with_service(state, move |service| service.read_file(project_id, &path)).await
}

#[tauri::command]
async fn run_terminal(
    state: State<'_, Arc<Backend>>,
    project_id: i64,
    cwd: String,
    input: String,
) -> AppResult<TerminalReply> {
    with_service(state, move |service| {
        service.run_terminal(project_id, &cwd, &input)
    })
    .await
}

pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            app.manage(Arc::new(Backend {
                database: app.path().app_local_data_dir().ok(),
                session: Mutex::new(None),
            }));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            save_settings,
            create_project,
            open_project,
            open_recent,
            list_files,
            read_file,
            run_terminal,
        ])
        .run(tauri::generate_context!())
}
