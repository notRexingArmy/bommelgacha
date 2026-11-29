use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

const AUTH_STORE_FILE: &str = "auth_store.json";
const MAX_KEY_LEN: usize = 256;
const MAX_VALUE_BYTES: usize = 512 * 1024;
const MAX_STORE_KEYS: usize = 64;

static STORE_LOCK: Mutex<()> = Mutex::new(());

fn resolve_store_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&data_dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(data_dir.join(AUTH_STORE_FILE))
}

fn read_map(path: &PathBuf) -> HashMap<String, String> {
    match fs::read_to_string(path) {
        Ok(raw) => serde_json::from_str::<HashMap<String, String>>(&raw).unwrap_or_default(),
        Err(_) => HashMap::new(),
    }
}

fn write_map(path: &PathBuf, map: &HashMap<String, String>) -> Result<(), String> {
    let serialized =
        serde_json::to_string(map).map_err(|e| format!("Failed to serialize auth store: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, serialized).map_err(|e| format!("Failed to write auth store: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp_path, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp_path, path).map_err(|e| format!("Failed to commit auth store: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn auth_storage_get(app: AppHandle, key: String) -> Result<Option<String>, String> {
    if key.is_empty() || key.len() > MAX_KEY_LEN {
        return Ok(None);
    }
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = resolve_store_path(&app)?;
    let map = read_map(&path);
    Ok(map.get(&key).cloned())
}

#[tauri::command]
pub fn auth_storage_set(app: AppHandle, key: String, value: String) -> Result<(), String> {
    if key.is_empty() || key.len() > MAX_KEY_LEN {
        return Err("Invalid auth storage key".to_string());
    }
    if value.len() > MAX_VALUE_BYTES {
        return Err("Auth storage value too large".to_string());
    }
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = resolve_store_path(&app)?;
    let mut map = read_map(&path);
    if !map.contains_key(&key) && map.len() >= MAX_STORE_KEYS {
        return Err("Auth storage key limit exceeded".to_string());
    }
    map.insert(key, value);
    write_map(&path, &map)
}

#[tauri::command]
pub fn auth_storage_remove(app: AppHandle, key: String) -> Result<(), String> {
    if key.is_empty() || key.len() > MAX_KEY_LEN {
        return Ok(());
    }
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = resolve_store_path(&app)?;
    let mut map = read_map(&path);
    if map.remove(&key).is_some() {
        write_map(&path, &map)?;
    }
    Ok(())
}
