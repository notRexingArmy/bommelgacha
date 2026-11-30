use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, AES_256_GCM};
use ring::rand::{SecureRandom, SystemRandom};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::{http, AppHandle, Manager};

const MAGIC_HEADER: &[u8; 4] = b"BGC1";
const NONCE_LEN: usize = 12;
const KEY_LEN: usize = 32;
const MAX_CACHE_IMAGE_BYTES: usize = 25 * 1024 * 1024;
const ENC_CACHE_DIR: &str = "cards_enc";
const LEGACY_CACHE_DIR: &str = "cards";
const KEY_FILE_NAME: &str = ".image_cache.key";

static DEVICE_KEY: OnceLock<[u8; KEY_LEN]> = OnceLock::new();

#[derive(Serialize)]
pub struct EncryptedCacheInit {
    pub base_url: String,
    pub full_files: Vec<String>,
    pub thumb_files: Vec<String>,
}

fn cache_base_url() -> String {
    if cfg!(any(target_os = "windows", target_os = "android")) {
        "http://bommelcache.localhost".to_string()
    } else {
        "bommelcache://localhost".to_string()
    }
}

fn validate_variant(variant: &str) -> Result<(&'static str, &'static str), String> {
    match variant {
        "full" => Ok(("full", "full")),
        "thumb" => Ok(("thumb", "thumbs")),
        _ => Err("Invalid cache variant".to_string()),
    }
}

fn validate_name(name: &str) -> Result<&str, String> {
    if name.is_empty() || name.len() > 160 || name.contains("..") {
        return Err("Invalid cache file name".to_string());
    }
    if !name
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-' || b == b'.')
    {
        return Err("Invalid characters in cache file name".to_string());
    }
    Ok(name)
}

fn get_or_create_key(app: &AppHandle) -> Result<[u8; KEY_LEN], String> {
    if let Some(key) = DEVICE_KEY.get() {
        return Ok(*key);
    }

    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&data_dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;

    let key_path = data_dir.join(KEY_FILE_NAME);
    let key_bytes: [u8; KEY_LEN] = match fs::read(&key_path) {
        Ok(existing) if existing.len() == KEY_LEN => {
            let mut arr = [0u8; KEY_LEN];
            arr.copy_from_slice(&existing);
            arr
        }
        _ => {
            let mut arr = [0u8; KEY_LEN];
            SystemRandom::new()
                .fill(&mut arr)
                .map_err(|_| "Failed to generate encryption key".to_string())?;
            fs::write(&key_path, arr).map_err(|e| format!("Failed to persist cache key: {e}"))?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&key_path, fs::Permissions::from_mode(0o600));
            }
            arr
        }
    };

    let _ = DEVICE_KEY.set(key_bytes);
    Ok(*DEVICE_KEY.get().unwrap_or(&key_bytes))
}

fn encrypt_payload(key_bytes: &[u8; KEY_LEN], aad_label: &str, plaintext: &[u8]) -> Result<Vec<u8>, String> {
    let unbound = UnboundKey::new(&AES_256_GCM, key_bytes)
        .map_err(|_| "Failed to initialize cipher key".to_string())?;
    let key = LessSafeKey::new(unbound);

    let mut nonce_bytes = [0u8; NONCE_LEN];
    SystemRandom::new()
        .fill(&mut nonce_bytes)
        .map_err(|_| "Failed to generate nonce".to_string())?;
    let nonce = Nonce::assume_unique_for_key(nonce_bytes);

    let mut in_out = plaintext.to_vec();
    key.seal_in_place_append_tag(nonce, Aad::from(aad_label.as_bytes()), &mut in_out)
        .map_err(|_| "Failed to encrypt image payload".to_string())?;

    let mut out = Vec::with_capacity(MAGIC_HEADER.len() + NONCE_LEN + in_out.len());
    out.extend_from_slice(MAGIC_HEADER);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&in_out);
    Ok(out)
}

fn decrypt_payload(key_bytes: &[u8; KEY_LEN], aad_label: &str, encoded: &[u8]) -> Result<Vec<u8>, String> {
    let header_len = MAGIC_HEADER.len() + NONCE_LEN;
    if encoded.len() <= header_len + AES_256_GCM.tag_len() {
        return Err("Encrypted payload too short".to_string());
    }
    if &encoded[..MAGIC_HEADER.len()] != MAGIC_HEADER {
        return Err("Invalid cache magic header".to_string());
    }

    let mut nonce_bytes = [0u8; NONCE_LEN];
    nonce_bytes.copy_from_slice(&encoded[MAGIC_HEADER.len()..header_len]);
    let nonce = Nonce::assume_unique_for_key(nonce_bytes);

    let unbound = UnboundKey::new(&AES_256_GCM, key_bytes)
        .map_err(|_| "Failed to initialize cipher key".to_string())?;
    let key = LessSafeKey::new(unbound);

    let mut buf = encoded[header_len..].to_vec();
    let plain = key
        .open_in_place(nonce, Aad::from(aad_label.as_bytes()), &mut buf)
        .map_err(|_| "Decryption failed".to_string())?;
    Ok(plain.to_vec())
}

fn cache_dir_for(app: &AppHandle, subdir: &str) -> Result<PathBuf, String> {
    let root = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to resolve app cache dir: {e}"))?;
    Ok(root.join(ENC_CACHE_DIR).join(subdir))
}

fn list_bgc_files(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        if let Some(name) = entry.file_name().to_str() {
            if let Some(stripped) = name.strip_suffix(".bgc") {
                out.push(stripped.to_string());
            }
        }
    }
    out
}

#[tauri::command]
pub fn init_encrypted_cache(app: AppHandle) -> Result<EncryptedCacheInit, String> {
    let _ = get_or_create_key(&app)?;

    let cache_root = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to resolve app cache dir: {e}"))?;
    let legacy_dir = cache_root.join(LEGACY_CACHE_DIR);
    if legacy_dir.exists() {
        let _ = fs::remove_dir_all(&legacy_dir);
    }

    let full_dir = cache_root.join(ENC_CACHE_DIR).join("full");
    let thumb_dir = cache_root.join(ENC_CACHE_DIR).join("thumbs");
    fs::create_dir_all(&full_dir).map_err(|e| format!("Failed to create full cache dir: {e}"))?;
    fs::create_dir_all(&thumb_dir).map_err(|e| format!("Failed to create thumb cache dir: {e}"))?;

    Ok(EncryptedCacheInit {
        base_url: cache_base_url(),
        full_files: list_bgc_files(&full_dir),
        thumb_files: list_bgc_files(&thumb_dir),
    })
}

#[tauri::command]
pub fn write_encrypted_cache_image(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let headers = request.headers();
    let variant_raw = headers
        .get("x-cache-variant")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing x-cache-variant header".to_string())?;
    let name_raw = headers
        .get("x-cache-name")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing x-cache-name header".to_string())?;

    let (variant, subdir) = validate_variant(variant_raw)?;
    let name = validate_name(name_raw)?;

    let raw_bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.as_slice(),
        _ => return Err("Expected raw binary image body".to_string()),
    };

    if raw_bytes.is_empty() || raw_bytes.len() > MAX_CACHE_IMAGE_BYTES {
        return Err("Invalid image size".to_string());
    }

    let key = get_or_create_key(&app)?;
    let aad = format!("{variant}/{name}");
    let encrypted = encrypt_payload(&key, &aad, raw_bytes)?;

    let dir = cache_dir_for(&app, subdir)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to prepare cache dir: {e}"))?;

    let final_path = dir.join(format!("{name}.bgc"));
    let tmp_path = dir.join(format!("{name}.tmp"));
    fs::write(&tmp_path, &encrypted).map_err(|e| format!("Failed to write temp cache file: {e}"))?;
    fs::rename(&tmp_path, &final_path).map_err(|e| format!("Failed to finalize cache file: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn clear_encrypted_cache(app: AppHandle) -> Result<(), String> {
    let cache_root = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Failed to resolve app cache dir: {e}"))?;

    let enc_dir = cache_root.join(ENC_CACHE_DIR);
    if enc_dir.exists() {
        fs::remove_dir_all(&enc_dir).map_err(|e| format!("Failed to clear encrypted cache: {e}"))?;
    }

    let legacy_dir = cache_root.join(LEGACY_CACHE_DIR);
    if legacy_dir.exists() {
        let _ = fs::remove_dir_all(&legacy_dir);
    }

    Ok(())
}

fn error_response(status: u16) -> http::Response<Vec<u8>> {
    http::Response::builder()
        .status(status)
        .header(http::header::CONTENT_TYPE, "text/plain")
        .body(Vec::new())
        .unwrap_or_else(|_| http::Response::new(Vec::new()))
}

pub fn handle_cache_protocol(app: &AppHandle, request: http::Request<Vec<u8>>) -> http::Response<Vec<u8>> {
    let path = request.uri().path().trim_start_matches('/');
    let mut parts = path.splitn(2, '/');
    let Some(variant_raw) = parts.next() else {
        return error_response(400);
    };
    let Some(name_raw) = parts.next() else {
        return error_response(400);
    };

    let Ok((variant, subdir)) = validate_variant(variant_raw) else {
        return error_response(400);
    };
    let Ok(name) = validate_name(name_raw) else {
        return error_response(400);
    };

    let Ok(dir) = cache_dir_for(app, subdir) else {
        return error_response(500);
    };
    let file_path = dir.join(format!("{name}.bgc"));
    let Ok(encoded) = fs::read(&file_path) else {
        return error_response(404);
    };

    let Ok(key) = get_or_create_key(app) else {
        return error_response(500);
    };
    let aad = format!("{variant}/{name}");
    let Ok(plaintext) = decrypt_payload(&key, &aad, &encoded) else {
        let _ = fs::remove_file(&file_path);
        return error_response(404);
    };

    http::Response::builder()
        .status(200)
        .header(http::header::CONTENT_TYPE, "image/webp")
        .header(http::header::CACHE_CONTROL, "public, max-age=31536000, immutable")
        .header(http::header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(plaintext)
        .unwrap_or_else(|_| error_response(500))
}
