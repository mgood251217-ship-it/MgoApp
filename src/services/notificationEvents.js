import { getSessionIdentity } from "./helpers";

const listeners = new Set();
let observed = { scope: "", version: null, checkedAt: 0, emittedAt: 0 };

function localSession() {
    try { return JSON.parse(localStorage.getItem("mgo_session") || "null"); }
    catch { return null; }
}

export const notificationScope = (session = localSession()) => JSON.stringify([
    getSessionIdentity(session), session?.token || ""
]);

export const notificationVersion = () => observed.scope === notificationScope() ? observed.version : null;
export const notificationVersionIsRecent = () => observed.scope === notificationScope() && Date.now() - observed.checkedAt < 10000;
export const subscribeNotificationActivity = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export function observeNotificationResponse(response) {
    const scope = notificationScope();
    if (!response.config?._mgoNotificationScope || response.config._mgoNotificationScope !== scope || response.data?.success === false) return;
    const session = localSession();
    const store = String(session?.store?.store_id || session?.user?.store_id || "");
    if (!store) return;
    const action = response.config.params?.action || new URLSearchParams(String(response.config.url || "").split("?")[1]).get("action");
    const headers = response.headers;
    const header = name => headers?.get?.(name) ?? headers?.[name.toLowerCase()];
    const rawVersion = header("X-MGO-Notifications-Version");
    const headerStore = header("X-MGO-Store-ID");
    if (headerStore != null && String(headerStore) !== store) return;
    const version = rawVersion != null && String(rawVersion) !== "" ? Number(rawVersion)
        : action === "check_update_dataset" ? Number(response.data?.data?.notifications_updated_at || 0) : null;
    if (version !== null && (!Number.isSafeInteger(version) || version < 0)) return;
    if (observed.scope !== scope) observed = { scope, version: null, checkedAt: 0, emittedAt: 0 };
    const changed = version !== null && (observed.version === null || version > observed.version);
    if (version !== null) {
        observed.version = Math.max(version, observed.version || 0);
        observed.checkedAt = Date.now();
    }
    // Respons notifikasi sendiri tidak boleh memulai permintaan berikutnya.
    if (["notifications", "read_notification", "notification_realtime"].includes(action)) return;
    if (!changed && observed.emittedAt > 0 && Date.now() - observed.emittedAt < 10000) return;
    observed.emittedAt = Date.now();
    for (const listener of listeners) {
        try { listener({ scope, probe: version === null }); }
        catch { /* Notifikasi tidak boleh menghambat respons utama. */ }
    }
}
