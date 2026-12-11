use crate::{
    scoped_fs::{selected_directory, valid_component, ProjectDir},
    storage::Store,
    terminal, AppError, AppResult, DirectoryListing, ErrorCode, FilePreview, Project, Settings,
    TerminalReply,
};
use cap_fs_ext::DirExt;
use cap_std::{
    ambient_authority,
    fs::{Dir, OpenOptions},
};
use serde::{Deserialize, Serialize};
use std::{
    io::Write,
    path::Path,
    sync::{Arc, Mutex, MutexGuard},
};

const MANIFEST: &str = "auraia.project.json";

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    schema_version: u32,
    name: String,
}

#[derive(Serialize)]
pub struct Bootstrap {
    pub settings: Settings,
    pub projects: Vec<Project>,
}

pub struct Service(Mutex<Session>);

struct Session {
    store: Store,
    active: Option<(i64, Arc<ProjectDir>)>,
}

impl Service {
    pub fn open(database: &Path) -> AppResult<Self> {
        Ok(Self(Mutex::new(Session {
            store: Store::open(database)?,
            active: None,
        })))
    }

    fn session(&self) -> AppResult<MutexGuard<'_, Session>> {
        self.0.lock().map_err(|_| ErrorCode::Internal.into())
    }

    pub fn bootstrap(&self) -> AppResult<Bootstrap> {
        let session = self.session()?;
        Ok(Bootstrap {
            settings: session.store.settings()?,
            projects: session.store.recent()?,
        })
    }

    pub fn save_settings(&self, settings: Settings) -> AppResult<Settings> {
        self.session()?.store.save_settings(settings)
    }

    pub fn validate_name(name: &str) -> AppResult<&str> {
        let name = name.trim();
        if !valid_component(name) || name.encode_utf16().count() > 80 {
            return Err(ErrorCode::InvalidName.into());
        }
        Ok(name)
    }

    pub fn create_project(&self, parent: &Path, name: &str) -> AppResult<Project> {
        let name = Self::validate_name(name)?;
        let parent = selected_directory(parent)?;
        let parent_dir = Dir::open_ambient_dir(&parent, ambient_authority())?;
        let manifest = Manifest {
            schema_version: 1,
            name: name.to_owned(),
        };
        let mut content = serde_json::to_vec_pretty(&manifest).map_err(|_| ErrorCode::Internal)?;
        content.push(b'\n');

        parent_dir.create_dir(name)?;
        let project_dir = match parent_dir.open_dir_nofollow(name) {
            Ok(directory) => directory,
            Err(error) => {
                let _ = parent_dir.remove_dir(name);
                return Err(error.into());
            }
        };
        let mut file = match project_dir
            .open_with(MANIFEST, OpenOptions::new().write(true).create_new(true))
        {
            Ok(file) => file,
            Err(error) => {
                drop(project_dir);
                let _ = parent_dir.remove_dir(name);
                return Err(error.into());
            }
        };
        if let Err(error) = file.write_all(&content).and_then(|_| file.sync_all()) {
            drop(file);
            let _ = project_dir.remove_file(MANIFEST);
            drop(project_dir);
            let _ = parent_dir.remove_dir(name);
            return Err(error.into());
        }
        // Keep the initialized project available for reopening if indexing fails.
        self.register(&parent.join(name), name, ProjectDir::from(project_dir))
    }

    pub fn open_project(&self, path: &Path) -> AppResult<Project> {
        let root = selected_directory(path)?;
        let directory = ProjectDir::open(&root)?;
        let name = match directory.read(MANIFEST) {
            Ok(file) => parse_manifest(&file.content)?,
            Err(AppError {
                code: ErrorCode::NotFound,
            }) => root
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("AuraIA")
                .to_owned(),
            Err(AppError {
                code: ErrorCode::PermissionDenied | ErrorCode::Io,
            }) => return Err(ErrorCode::Io.into()),
            Err(_) => return Err(ErrorCode::InvalidManifest.into()),
        };
        self.register(&root, &name, directory)
    }

    fn register(&self, root: &Path, name: &str, directory: ProjectDir) -> AppResult<Project> {
        let mut session = self.session()?;
        let project = session
            .store
            .touch(root.to_str().ok_or(ErrorCode::InvalidPath)?, name)?;
        session.active = Some((project.id, Arc::new(directory)));
        Ok(project)
    }

    pub fn open_recent(&self, project_id: i64) -> AppResult<Project> {
        let project = self.session()?.store.project(project_id)?;
        self.open_project(Path::new(&project.path))
    }

    fn directory(&self, project_id: i64) -> AppResult<Arc<ProjectDir>> {
        let session = self.session()?;
        match &session.active {
            Some((id, directory)) if *id == project_id => Ok(Arc::clone(directory)),
            _ => Err(ErrorCode::NoProject.into()),
        }
    }

    pub fn list_files(&self, project_id: i64, path: &str) -> AppResult<DirectoryListing> {
        self.directory(project_id)?.list(path)
    }

    pub fn read_file(&self, project_id: i64, path: &str) -> AppResult<FilePreview> {
        self.directory(project_id)?.read(path)
    }

    pub fn run_terminal(
        &self,
        project_id: i64,
        cwd: &str,
        input: &str,
    ) -> AppResult<TerminalReply> {
        terminal::run(self.directory(project_id)?.as_ref(), cwd, input)
    }
}

fn parse_manifest(content: &str) -> AppResult<String> {
    let manifest: Manifest =
        serde_json::from_str(content).map_err(|_| ErrorCode::InvalidManifest)?;
    if manifest.schema_version != 1 {
        return Err(ErrorCode::InvalidManifest.into());
    }
    Service::validate_name(&manifest.name)
        .map(str::to_owned)
        .map_err(|_| ErrorCode::InvalidManifest.into())
}
