use tauri::AppHandle;

#[cfg(windows)]
fn reminder_xml(title: &str, body: &str) -> String {
    let escape = |text: &str| {
        text.replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;")
            .replace('"', "&quot;")
            .replace('\'', "&apos;")
    };
    format!(
        r#"<toast scenario="reminder"><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual><actions><action content="Tutup" activationType="system" arguments="dismiss"/></actions><audio src="ms-winsoundevent:Notification.Default"/></toast>"#,
        escape(title),
        escape(body)
    )
}

#[tauri::command]
pub fn show_persistent_notification(
    app: AppHandle,
    title: String,
    body: String,
) -> Result<(), String> {
    let settings = super::settings::get_settings(app.clone());
    if settings
        .get("notifications_enabled")
        .and_then(|value| value.as_bool())
        == Some(false)
    {
        return Ok(());
    }
    #[cfg(windows)]
    {
        use windows::{
            core::HSTRING,
            Data::Xml::Dom::XmlDocument,
            UI::Notifications::{ToastNotification, ToastNotificationManager},
        };
        let show = || -> windows::core::Result<()> {
            let app_id = if cfg!(debug_assertions) {
                r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
            } else {
                &app.config().identifier
            };
            let xml = XmlDocument::new()?;
            xml.LoadXml(&HSTRING::from(reminder_xml(&title, &body)))?;
            let notification = ToastNotification::CreateToastNotification(&xml)?;
            ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app_id))?
                .Show(&notification)
        };
        show().map_err(|error| error.to_string())
    }
    #[cfg(not(windows))]
    {
        use tauri_plugin_notification::NotificationExt;
        app.notification()
            .builder()
            .title(title)
            .body(body)
            .show()
            .map_err(|error| error.to_string())
    }
}
