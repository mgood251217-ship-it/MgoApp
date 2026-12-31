import api from "../api/axios";
import config from "./config";
import { isMobile, isLinux, isMac } from "./platform";

const validVersion = value => typeof value === 'string' && /^\d+(?:\.\d+){0,3}$/.test(value);

function compareVersions(a, b) {
    const pa = String(a).split(".").map(Number);
    const pb = String(b).split(".").map(Number);
    const len = Math.max(pa.length, pb.length);

    for (let i = 0; i < len; i++) {
        const na = pa[i] || 0;
        const nb = pb[i] || 0;
        if (na > nb) return 1;
        if (na < nb) return -1;
    }
    return 0;
}

export async function checkUpdate() {
    try {
        const { data } = await api.get("/app/version");

        if (!data?.success || !data?.data) {
            return { hasUpdate: false, latestVersion: config.version };
        }

        const info = data.data;
        const suffix = isLinux ? '_linux' : isMac ? '_macos' : isMobile ? '_mobile' : '';
        const downloadUrl = info[`download_url${suffix}`];
        const latestVersion = info[`version${suffix}`] || info.version;
        const minRequiredVersion = info[`min_required_version${suffix}`]
            || (isLinux ? latestVersion : info.min_required_version) || latestVersion;
        if (!validVersion(latestVersion) || !validVersion(minRequiredVersion) || typeof downloadUrl !== 'string') {
            return { hasUpdate: false, latestVersion: config.version };
        }
        const url = new URL(downloadUrl);
        const extension = isLinux ? '.deb' : isMac ? '.dmg' : isMobile ? '.apk' : '.exe';
        if (!['https:', 'http:'].includes(url.protocol) || !url.pathname.toLowerCase().endsWith(extension)) {
            return { hasUpdate: false, latestVersion: config.version };
        }
        const notes = info[`release_notes${suffix}`] || info.release_notes;
        const releaseNotes = Array.isArray(notes) ? notes : [];

        const hasUpdate = compareVersions(config.version, latestVersion) < 0;
        const forceUpdate = hasUpdate && ((info[`force_update${suffix}`] ?? info.force_update) === true
            || compareVersions(config.version, minRequiredVersion) < 0);

        return { hasUpdate, latestVersion, downloadUrl, forceUpdate, minRequiredVersion, releaseNotes };
    } catch {
        return { hasUpdate: false, latestVersion: config.version };
    }
}
