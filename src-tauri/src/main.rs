#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
fn prepare_linux_runtime() {
    if std::env::var_os("PULSE_PROP_application.name").is_none() {
        std::env::set_var("PULSE_PROP_application.name", "Bommel Gacha");
    }
    if std::env::var_os("PULSE_PROP_application.icon_name").is_none() {
        std::env::set_var("PULSE_PROP_application.icon_name", "bommel-gacha");
    }
    if std::env::var_os("PIPEWIRE_PROPS").is_none() {
        std::env::set_var("PIPEWIRE_PROPS", "{ application.name = \"Bommel Gacha\" }");
    }

    if let Some(appimage_os) = std::env::var_os("APPIMAGE") {
        let current = std::path::PathBuf::from(&appimage_os);
        let file_name = current.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if file_name.ends_with(".AppImage") && file_name != "Bommel Gacha.AppImage" {
            if let Some(parent) = current.parent() {
                let target = parent.join("Bommel Gacha.AppImage");
                if !target.exists() && std::fs::rename(&current, &target).is_ok() {
                    std::env::set_var("APPIMAGE", &target);
                }
            }
        }
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    prepare_linux_runtime();
    bommel_gacha_lib::run();
}