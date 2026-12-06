import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { isDesktop } from './platform';
import { notificationScope } from './notificationEvents';

let permission;
export function prepareDesktopNotifications() {
    if (!isTauri() || !isDesktop) return Promise.resolve(false);
    permission ??= (async () => await isPermissionGranted() || await requestPermission() === 'granted')()
        .catch(() => { permission = null; return false; });
    return permission;
}

export async function showBackgroundNotifications(items, scope) {
    if (!items.length || !isTauri() || !isDesktop || scope !== notificationScope()) return false;
    try {
        const window = getCurrentWindow();
        if (await window.isFocused() && !document.hidden) return false;
        if (!await prepareDesktopNotifications() || scope !== notificationScope()) return false;
        // Pengguna mungkin kembali ke MGO ketika izin sedang diperiksa.
        if (await window.isFocused() && !document.hidden) return false;
        for (const item of items) {
            if (scope !== notificationScope()) return false;
            await sendNotification({ title: `MGO — ${item.title}`, body: item.message });
        }
        return true;
    } catch {
        return false; // Lonceng dan popup dalam aplikasi tetap tersedia.
    }
}
