pub mod auth_store;
pub mod cache_crypto;

use serde::Serialize;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::Manager;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri_plugin_dialog::DialogExt;

const OAUTH_LOOPBACK_PORT: u16 = 17345;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
const MAX_IMPORT_FILES: usize = 500;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
const MAX_IMPORT_FILE_BYTES: u64 = 25 * 1024 * 1024;
static LOOPBACK_ACTIVE: AtomicBool = AtomicBool::new(false);

#[derive(Serialize)]
struct ImportedDiskFile {
    name: String,
    folder_name: String,
    relative_path: String,
    mime_type: String,
    base64_data: String,
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn detect_import_mime(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "csv" => Some("text/csv"),
        "json" => Some("application/json"),
        _ => None,
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn collect_import_files(root: &Path, current: &Path, out: &mut Vec<ImportedDiskFile>) -> Result<(), String> {
    let entries = fs::read_dir(current).map_err(|e| format!("Failed to read folder: {e}"))?;
    let mut paths: Vec<_> = entries.filter_map(|e| e.ok().map(|entry| entry.path())).collect();
    paths.sort();

    for path in paths {
        if out.len() >= MAX_IMPORT_FILES {
            return Err(format!("Folder exceeds maximum of {MAX_IMPORT_FILES} importable files"));
        }
        if path.is_dir() {
            collect_import_files(root, &path, out)?;
            continue;
        }
        let Some(mime_type) = detect_import_mime(&path) else {
            continue;
        };
        let Some(name) = path.file_name().and_then(|n| n.to_str()).map(|s| s.to_string()) else {
            continue;
        };
        let meta = fs::metadata(&path).map_err(|e| format!("Failed to inspect {name}: {e}"))?;
        if meta.len() > MAX_IMPORT_FILE_BYTES {
            return Err(format!("File {name} exceeds 25 MB limit"));
        }
        let bytes = fs::read(&path).map_err(|e| format!("Failed to read {name}: {e}"))?;
        let rel = path.strip_prefix(root).unwrap_or(&path);
        let relative_path = rel.to_string_lossy().replace('\\', "/");
        let folder_name = path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();

        out.push(ImportedDiskFile {
            name,
            folder_name,
            relative_path,
            mime_type: mime_type.to_string(),
            base64_data: encode_base64(&bytes),
        });
    }
    Ok(())
}

#[tauri::command]
async fn pick_import_folder(app: AppHandle) -> Result<Vec<ImportedDiskFile>, String> {
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = app;
        return Err("Folder import is only available on desktop".to_string());
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let picked = tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await
            .map_err(|e| format!("Folder dialog task failed: {e}"))?;

        let Some(file_path) = picked else {
            return Ok(Vec::new());
        };

        let root = file_path.into_path().map_err(|e| format!("Invalid folder path: {e}"))?;

        tauri::async_runtime::spawn_blocking(move || {
            let mut results = Vec::new();
            collect_import_files(&root, &root, &mut results)?;
            Ok(results)
        })
        .await
        .map_err(|e| format!("Folder scan failed: {e}"))?
    }
}

#[tauri::command]
fn start_oauth_loopback(app: AppHandle) -> Result<u16, String> {
    if LOOPBACK_ACTIVE
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(OAUTH_LOOPBACK_PORT);
    }

    let listener = match TcpListener::bind(("127.0.0.1", OAUTH_LOOPBACK_PORT)) {
        Ok(l) => l,
        Err(err) => {
            LOOPBACK_ACTIVE.store(false, Ordering::SeqCst);
            return Err(format!("Failed to bind OAuth loopback port: {err}"));
        }
    };

    if let Err(err) = listener.set_nonblocking(true) {
        LOOPBACK_ACTIVE.store(false, Ordering::SeqCst);
        return Err(format!("Failed to configure OAuth loopback listener: {err}"));
    }

    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        while Instant::now() < deadline {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                    let mut buf = [0u8; 4096];
                    let bytes_read = stream.read(&mut buf).unwrap_or(0);
                    if bytes_read == 0 {
                        continue;
                    }
                    let request = String::from_utf8_lossy(&buf[..bytes_read]);
                    let mut req_parts = request
                        .lines()
                        .next()
                        .unwrap_or("")
                        .split_whitespace();
                    let method = req_parts.next().unwrap_or("");
                    let path = req_parts.next().unwrap_or("");

                    if method == "GET"
                        && path.starts_with("/auth/callback")
                        && path.len() <= 2048
                        && (path.contains("code=") || path.contains("error="))
                    {
                        let body = "<!doctype html><html><body style=\"font-family:system-ui;background:#0f1117;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0\"><div style=\"text-align:center\"><h2>Signed in to Bommel Gacha</h2><p>You can close this tab and return to the app.</p></div></body></html>";
                        let response = format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            body.len(),
                            body
                        );
                        let _ = stream.write_all(response.as_bytes());
                        let _ = stream.flush();

                        let callback_url = format!("http://127.0.0.1:{OAUTH_LOOPBACK_PORT}{path}");
                        let _ = app.emit("auth-callback", callback_url);
                        #[cfg(not(any(target_os = "android", target_os = "ios")))]
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                        break;
                    } else {
                        let _ = stream.write_all(
                            b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                        );
                    }
                }
                Err(err) if err.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(50));
                }
                Err(_) => break,
            }
        }
        LOOPBACK_ACTIVE.store(false, Ordering::SeqCst);
    });

    Ok(OAUTH_LOOPBACK_PORT)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default();

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
                for arg in args {
                    if arg.starts_with("bommelgacha://") {
                        let _ = app.emit("auth-callback", arg);
                    }
                }
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }))
            .plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .register_uri_scheme_protocol("bommelcache", |ctx, request| {
            cache_crypto::handle_cache_protocol(ctx.app_handle(), request)
        })
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            start_oauth_loopback,
            pick_import_folder,
            auth_store::auth_storage_get,
            auth_store::auth_storage_set,
            auth_store::auth_storage_remove,
            cache_crypto::init_encrypted_cache,
            cache_crypto::write_encrypted_cache_image,
            cache_crypto::clear_encrypted_cache
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}