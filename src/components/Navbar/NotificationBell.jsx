import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiBell, FiPackage, FiRefreshCw, FiFileText, FiCreditCard, FiTrash2, FiUserPlus, FiUsers, FiHome, FiPlusCircle, FiCheck, FiCheckCircle, FiArrowUpRight, FiX } from "react-icons/fi";
import api from "../../api/axios";
import { useSession } from "../../services/session";
import { notificationScope, subscribeNotificationActivity } from "../../services/notificationEvents";
import { getCachedNotifications, updateNotificationReadCache } from "../../services/apiCache";
import { useTabs } from "../../context/TabsContext";
import Modal from "../Modal/Modal";
import Button from "../Button/Button";
import { startNotificationRealtime } from "../../services/notificationRealtime";
import { prepareDesktopNotifications, showBackgroundNotifications } from "../../services/desktopNotifications";
import { NOTIFICATION_SETTINGS_EVENT, notificationPreferences } from "../../services/notificationPreferences";
import { tauriApi } from "../../lib/tauriApi";


const notificationDateFormat = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

const formatNotificationTime = value => {
    if (!value) return "-";
    // Cache lama menyimpan DATETIME tanpa penanda zona waktu.
    const timestamp = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
        ? value.replace(" ", "T") + "+07:00" : value;
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "-";
    const parts = Object.fromEntries(notificationDateFormat.formatToParts(date).map(part => [part.type, part.value]));
    return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute} WIB`;
};

const notificationStyles = {
    MAKLUN_IN: { icon: FiPackage, tone: "primary" },
    MAKLUN_PROCESS: { icon: FiRefreshCw, tone: "primary" },
    MAKLUN_FILE: { icon: FiFileText, tone: "primary" },
    STOCK_TRANSFER_IN: { icon: FiPackage, tone: "success" },
    ORDER_DELETE: { icon: FiTrash2, tone: "danger" },
    PAYMENT_UPDATE: { icon: FiCreditCard, tone: "primary" },
    PAYMENT_DELETE: { icon: FiCreditCard, tone: "danger" },
    USER_CREATE: { icon: FiUserPlus, tone: "success" },
    USER_MOVE: { icon: FiUsers, tone: "primary" },
    STORE_UPDATE: { icon: FiHome, tone: "primary" },
    PRODUCT_CREATE: { icon: FiPlusCircle, tone: "success" }
};

const isMaklun = item => ["MAKLUN_IN", "MAKLUN_PROCESS", "MAKLUN_FILE"].includes(item.code);

function NotificationToast({ item, onClose, onOpen, persistent }) {
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const { icon: Icon, tone } = notificationStyles[item.code] || { icon: FiBell, tone: "primary" };

    useEffect(() => {
        if (persistent || hovered || focused) return;
        const timer = setTimeout(() => onClose(item.id), 8000);
        return () => clearTimeout(timer);
    }, [item.id, onClose, hovered, focused, persistent]);

    return <article className="notification-toast"
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        <span className={`notification-icon notification-icon-${tone}`} aria-hidden="true"><Icon /></span>
        <button type="button" className="notification-toast-open" onClick={() => onOpen(item)}>
            <span className="notification-toast-app">MGO</span>
            <strong>{item.title}</strong>
            <span className="notification-toast-message">{item.message}</span>
            <time className="notification-toast-time">{formatNotificationTime(item.created_at)}</time>
        </button>
        <button type="button" className="notification-toast-close" aria-label={`Tutup notifikasi ${item.title}`} onClick={() => onClose(item.id)}><FiX aria-hidden="true" /></button>
    </article>;
}

export default function NotificationBell() {
    const session = useSession();
    const { openTab, activeTabId } = useTabs();
    const scope = notificationScope(session);
    const [snapshot, setSnapshot] = useState(null);
    const [openScope, setOpenScope] = useState(null);
    const [loadingScope, setLoadingScope] = useState(null);
    const [savingScope, setSavingScope] = useState(null);
    const [failure, setFailure] = useState(null);
    const [toastSnapshot, setToastSnapshot] = useState(null);
    const [preferences, setPreferences] = useState(null);
    const preferencesRef = useRef(null);
    const toastCursor = useRef({ scope: null, latestId: null });
    const loading = loadingScope === scope;
    const saving = savingScope === scope;
    const error = failure?.scope === scope ? failure.message : "";
    const setError = message => setFailure({ scope, message });
    const data = snapshot?.scope === scope ? snapshot.data : null;
    const open = openScope === scope;
    const storeId = session?.store?.store_id || session?.user?.store_id;
    const valid = () => scope === notificationScope();
    const toasts = preferences?.notifications_enabled && toastSnapshot?.scope === scope
        ? toastSnapshot.items.filter(item => !data?.items.some(row => row.id === item.id && row.read_at)).slice(0, 3) : [];
    const dismissToast = useCallback(id => {
        const currentScope = notificationScope();
        setToastSnapshot(previous => previous?.scope !== currentScope ? previous : ({ ...previous, items: previous.items.filter(item => item.id !== id) }));
    }, []);

    useEffect(() => {
        let active = true, changed = false;
        const apply = settings => {
            if (!active) return;
            const next = notificationPreferences(settings);
            preferencesRef.current = next;
            setPreferences(previous => previous?.notifications_enabled === next.notifications_enabled
                && previous?.notifications_persistent === next.notifications_persistent ? previous : next);
            if (!next.notifications_enabled) setToastSnapshot(null);
        };
        const onSettings = event => { changed = true; apply(event.detail); };
        window.addEventListener(NOTIFICATION_SETTINGS_EVENT, onSettings);
        tauriApi.getSettings().then(settings => { if (!changed) apply(settings); })
            .catch(() => { if (!changed) apply({}); });
        return () => { active = false; window.removeEventListener(NOTIFICATION_SETTINGS_EVENT, onSettings); };
    }, []);

    useEffect(() => {
        if (preferences?.notifications_enabled) prepareDesktopNotifications();
    }, [preferences?.notifications_enabled]);

    useEffect(() => {
        if (toastCursor.current.scope !== scope) toastCursor.current = { scope, latestId: null };
        if (!data?.available) return;
        // Pembacaan pertama hanya menjadi patokan; riwayat lama tetap di lonceng.
        // Gunakan ID yang benar-benar dimuat agar pagination tidak melewatkan pesan baru.
        const latestId = Math.max(0, ...data.items.map(item => item.id));
        const previousId = toastCursor.current.latestId;
        toastCursor.current.latestId = Math.max(previousId ?? 0, latestId);
        if (previousId === null || !preferences?.notifications_enabled) return;
        const incoming = data.items.filter(item => item.id > previousId && !item.read_at).sort((a, b) => a.id - b.id).slice(-3);
        if (!incoming.length) return;
        showBackgroundNotifications(incoming, scope, preferences.notifications_persistent,
            () => preferencesRef.current?.notifications_enabled === true).then(shown => {
            if (shown || open || scope !== notificationScope() || !preferencesRef.current?.notifications_enabled) return;
            setToastSnapshot(previous => ({ scope, items: [...new Map([...(previous?.scope === scope ? previous.items : []), ...incoming].map(item => [item.id, item])).values()] }));
        });
    }, [scope, data, open, preferences]);

    useEffect(() => {
        let active = true;
        let realtimeTimer;
        const refresh = async (probe = false, force = false) => {
            if (document.hidden && !force) return;
            try {
                const result = await getCachedNotifications(force, probe);
                if (active && result) setSnapshot(previous => previous?.scope === scope && previous.data._fetchedAt === result._fetchedAt && previous.data._version === result._version ? previous : { scope, data: result });
            } catch { /* Pembukaan lonceng menyediakan pesan kesalahan dan coba lagi. */ }
        };
        refresh(true);
        const stopRealtime = startNotificationRealtime({ scope, storeId, onChange: () => {
            clearTimeout(realtimeTimer);
            realtimeTimer = setTimeout(() => refresh(false, true), 250);
        } });
        const unsubscribe = subscribeNotificationActivity(event => {
            if (event.scope === scope) refresh(event.probe);
        });
        const onActivate = () => refresh(true);
        window.addEventListener("focus", onActivate);
        window.addEventListener("online", onActivate);
        document.addEventListener("visibilitychange", onActivate);
        return () => {
            active = false;
            clearTimeout(realtimeTimer);
            stopRealtime();
            unsubscribe();
            window.removeEventListener("focus", onActivate);
            window.removeEventListener("online", onActivate);
            document.removeEventListener("visibilitychange", onActivate);
        };
    }, [scope, storeId]);

    useEffect(() => {
        // Pindah tab tetap mengecek cache tanpa membuka koneksi Ably baru.
        if (!document.hidden) getCachedNotifications(false, true).then(result => {
            if (result && scope === notificationScope()) setSnapshot({ scope, data: result });
        }).catch(() => {});
    }, [scope, activeTabId]);

    const refresh = async (more = false) => {
        if (loading || !valid()) return;
        setLoadingScope(scope); setError("");
        try {
            let result;
            if (more) {
                const response = await api.get("", { params: { action: "notifications", before_id: data.next_cursor, expected_store_id: storeId } });
                if (!response.data?.success) throw new Error(response.data?.message || "Gagal memuat notifikasi.");
                result = response.data.data;
            } else result = await getCachedNotifications(true);
            if (!valid() || !result) return;
            setSnapshot(previous => {
                const items = more ? [...(previous?.scope === scope ? previous.data.items : []), ...result.items] : result.items;
                return { scope, data: { ...result, items: [...new Map(items.map(item => [item.id, item])).values()] } };
            });
        } catch (err) { if (valid()) setError(err.response?.data?.message || err.message || "Gagal memuat notifikasi."); }
        finally { if (valid()) setLoadingScope(null); }
    };

    const markRead = async item => {
        if (saving || !valid()) return false;
        setSavingScope(scope); setError("");
        const throughId = data.latest_id;
        try {
            const body = new URLSearchParams({ store_id: String(storeId), ...(item ? { id: String(item.id) } : { all: "1", through_id: String(throughId) }) });
            const response = await api.post("", body, { params: { action: "read_notification" } });
            if (!response.data?.success) throw new Error(response.data?.message || "Gagal menandai notifikasi.");
            if (!valid()) return false;
            const cached = updateNotificationReadCache(response.data.data, item?.id, throughId);
            setSnapshot(previous => previous?.scope !== scope ? previous : ({ scope, data: {
                ...previous.data, ...response.data.data,
                _fetchedAt: cached?._fetchedAt ?? previous.data._fetchedAt, _version: cached?._version ?? previous.data._version,
                items: previous.data.items.map(row => (item ? row.id === item.id : row.id <= throughId) ? { ...row, read_at: row.read_at || new Date().toISOString() } : row)
            } }));
            return true;
        } catch (err) { if (valid()) setError(err.response?.data?.message || err.message || "Gagal menandai notifikasi."); return false; }
        finally { if (valid()) setSavingScope(null); }
    };

    const openNotification = async item => {
        if (!item.read_at && !(await markRead(item))) return;
        if (!valid()) return;
        setOpenScope(null);
        if (isMaklun(item) && item.active) {
            const params = new URLSearchParams({ start_date: item.order_date, end_date: item.order_date, tab: item.code === "MAKLUN_PROCESS" ? "keluar" : "masuk" });
            openTab(`/maklun?${params}`, "Maklun");
        } else if (item.code === "STOCK_TRANSFER_IN") {
            openTab("/global-stocks", "Stok Opname");
        }
    };

    return <>
        <button type="button" className="navbar-button" title="Notifikasi" aria-label={`Notifikasi${data?.unread_count ? `, ${data.unread_count} belum dibaca` : ""}`} onClick={() => { setOpenScope(scope); setToastSnapshot(null); refresh(); }}>
            <FiBell />
            {data?.unread_count > 0 && <span className="notification-badge">{data.unread_count > 99 ? "99+" : data.unread_count}</span>}
        </button>
        {toasts.length > 0 && createPortal(<section className="notification-toasts" aria-label="Notifikasi terbaru" aria-live="polite" aria-relevant="additions">
            {toasts.map(item => <NotificationToast key={item.id} item={item} persistent={preferences.notifications_persistent} onClose={dismissToast} onOpen={() => { dismissToast(item.id); setOpenScope(scope); }} />)}
        </section>, document.body)}
        <Modal open={open} title="Notifikasi" size="md" onClose={() => setOpenScope(null)}>
            <div className="notification-toolbar">
                <div className="notification-summary"><span className="notification-summary-icon" aria-hidden="true"><FiBell /></span>
                    <div><strong>{data?.unread_count || 0} belum dibaca</strong><span>Notifikasi cabang Anda</span></div>
                </div>
                <div className="notification-toolbar-actions">
                    <Button size="sm" variant="secondary" icon={<FiRefreshCw aria-hidden="true" />} onClick={() => refresh()} disabled={loading || saving}>Muat ulang</Button>
                    {data?.unread_count > 0 && <Button size="sm" icon={<FiCheckCircle aria-hidden="true" />} onClick={() => markRead(null)} disabled={loading || saving}>Tandai semua dibaca</Button>}
                </div>
            </div>
            {error && <p role="alert" className="notification-error">{error}</p>}
            {loading && <p role="status" className="notification-feedback">Memuat notifikasi...</p>}
            {data?.available === false && <div className="notification-empty"><FiBell aria-hidden="true" /><p>Notifikasi belum diaktifkan pada server.</p></div>}
            {data?.available && !data.items.length && !loading && <div className="notification-empty"><FiCheckCircle aria-hidden="true" /><strong>Belum ada notifikasi</strong><p>Notifikasi terbaru akan muncul di sini.</p></div>}
            <div className="notification-list">
                {((open && data?.items) || []).map(item => {
                    const { icon: Icon, tone } = notificationStyles[item.code] || { icon: FiBell, tone: "primary" };
                    return <article key={item.id} className={`notification-item${item.read_at ? "" : " notification-unread"}`}>
                        <span className={`notification-icon notification-icon-${tone}`} aria-hidden="true"><Icon /></span>
                        <div className="notification-content">
                            <div className="notification-heading"><strong>{item.title}</strong>
                                <span className={`notification-status${item.read_at ? "" : " notification-status-new"}`}>{item.read_at ? <FiCheck aria-hidden="true" /> : <span className="notification-status-dot" aria-hidden="true" />}{item.read_at ? "Sudah dibaca" : "Belum dibaca"}</span>
                            </div>
                            <p>{item.message}</p>
                            {isMaklun(item) && !item.active && <small className="notification-inactive">Maklun sudah dipindahkan, dibatalkan, atau dihapus.</small>}
                        </div>
                        <div className="notification-footer">
                            <div className="notification-actions">
                                {isMaklun(item) && item.active && <Button size="sm" icon={<FiArrowUpRight aria-hidden="true" />} onClick={() => openNotification(item)} disabled={saving}>Buka Maklun</Button>}
                                {!item.read_at && <Button size="sm" variant="secondary" icon={<FiCheck aria-hidden="true" />} onClick={() => markRead(item)} disabled={saving}>Tandai dibaca</Button>}
                            </div>
                            <time className="notification-time">{formatNotificationTime(item.created_at)}</time>
                        </div>
                    </article>;
                })}
            </div>
            {data?.next_cursor && <div className="notification-more"><Button size="sm" variant="secondary" onClick={() => refresh(true)} disabled={loading || saving}>Tampilkan lainnya</Button></div>}
        </Modal>
    </>;
}
