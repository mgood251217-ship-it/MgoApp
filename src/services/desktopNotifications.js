import { isTauri, invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { isDesktop, isWindows } from './platform';
import { notificationScope } from './notificationEvents';

let permission;
export function prepareDesktopNotifications() {
    if (!isTauri() || !isDesktop) return Promise.resolve(false);
    permission ??= (async () => await isPermissionGranted() || await requestPermission() === 'granted')()
        .catch(() => { permission = null; return false; });
    return permission;
}

export async function showBackgroundNotifications(items, scope, persistent = true, isEnabled = () => true) {
    const valid = () => scope === notificationScope() && isEnabled();
    if (!items.length || !isTauri() || !isDesktop || !valid()) return false;
    try {
        const window = getCurrentWindow();
        if (await window.isFocused() && !document.hidden) return false;
        if (!await prepareDesktopNotifications() || !valid()) return false;
        // Pengguna mungkin kembali ke MGO ketika izin sedang diperiksa.
        if (await window.isFocused() && !document.hidden) return false;
        for (const item of items) {
            if (!valid()) return false;
            const title = `MGO — ${item.title}`, body = item.message;
            if (isWindows && persistent) await invoke('show_persistent_notification', { title, body });
            else await sendNotification({ title, body });
        }
        return true;
    } catch {
        return false; // Lonceng dan popup dalam aplikasi tetap tersedia.
    }
}
