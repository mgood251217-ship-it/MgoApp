mod commands;

use commands::{folder_order, icon_folder, misc, settings, updater_custom, tutorial_video};
use tauri::Manager;

#[cfg(desktop)]
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[cfg(desktop)]
fn toggle_devtools(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_devtools_open() {
            window.close_devtools();
        } else {
            window.open_devtools();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));

    let builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_store::Builder::new().build());

    #[cfg(desktop)]
    let builder = builder.plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, shortcut, event| {
                if event.state() == ShortcutState::Pressed {
                    let ctrl_shift_i =
                        Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyI);
                    if shortcut == &ctrl_shift_i {
                        toggle_devtools(app);
                    }
                }
            })
            .build(),
    );

    #[cfg(desktop)]
    let builder = builder.menu(|app_handle| tauri::menu::Menu::new(app_handle));

    builder
        .setup(|app| {
            let handle = app.handle();

            #[cfg(target_os = "linux")]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                if let Err(error) = handle.deep_link().register_all() {
                    eprintln!("Gagal register deep link Linux: {}", error);
                }
            }

            #[cfg(windows)]
            if let Err(e) = icon_folder::ensure_icons_installed(handle) {
                eprintln!("Gagal setup icons: {}", e);
            }

            #[cfg(desktop)]
            {
                let shortcut_manager = handle.global_shortcut();
                if let Err(e) = shortcut_manager.register(Shortcut::new(
                    Some(Modifiers::CONTROL | Modifiers::SHIFT),
                    Code::KeyI,
                )) {
                    eprintln!("Gagal register shortcut Ctrl+Shift+I: {}", e);
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::notifications::show_persistent_notification,
            misc::pilih_file_order,
            misc::pilih_folder,
            misc::buka_link_eksternal,
            misc::save_pdf_data,
            misc::save_order_backup,
            misc::save_payment_backup,
            misc::simpan_file_dialog,
            misc::print_window,
            misc::simpan_temp_file,
            tutorial_video::get_tutorial_video,
            settings::get_settings,
            settings::save_settings,
            settings::restart_app,
            folder_order::cek_folder_order,
            folder_order::cari_folder_order,
            folder_order::buat_folder_order,
            folder_order::buka_folder,
            folder_order::analisis_folder_order,
            folder_order::pindah_file_ke_folder,
            folder_order::rename_file_order,
            folder_order::delete_file_order,
            icon_folder::set_icon_folder_order,
            updater_custom::download_update,
            updater_custom::jalankan_installer,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
