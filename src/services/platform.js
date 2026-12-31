import { isTauri } from "@tauri-apps/api/core";
import { platform } from '@tauri-apps/plugin-os';

function detectBrowserPlatform() {
    const platformName = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
    const value = String(platformName).toLowerCase();

    if (value.includes("android")) return "android";
    if (/iphone|ipad|ipod/.test(value)) return "ios";
    if (value.includes("win")) return "windows";
    if (value.includes("mac")) return "macos";
    if (value.includes("linux")) return "linux";
    return "web";
}

export const currentPlatform = isTauri() ? platform() : detectBrowserPlatform();
export const isMobile = currentPlatform === 'android' || currentPlatform === 'ios';
export const isDesktop = !isMobile;
export const isLinux = currentPlatform === 'linux';
export const isWindows = currentPlatform === 'windows';
export const isMac = currentPlatform === 'macos';
