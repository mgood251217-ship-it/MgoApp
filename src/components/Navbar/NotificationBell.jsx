import { useEffect, useState } from "react";
import { FiBell } from "react-icons/fi";
import api from "../../api/axios";
import { useSession } from "../../services/session";
import { formatTime } from "../../services/helpers";
import { notificationScope, subscribeNotificationActivity } from "../../services/notificationEvents";
import { getCachedNotifications, updateNotificationReadCache } from "../../services/apiCache";
import { useTabs } from "../../context/TabsContext";
import Modal from "../Modal/Modal";
import Button from "../Button/Button";


const isMaklun = item => ["MAKLUN_IN", "MAKLUN_PROCESS"].includes(item.code);

export default function NotificationBell() {
    const session = useSession();
    const { openTab, activeTabId } = useTabs();
    const scope = notificationScope(session);
    const [snapshot, setSnapshot] = useState(null);
    const [openScope, setOpenScope] = useState(null);
    const [loadingScope, setLoadingScope] = useState(null);
    const [savingScope, setSavingScope] = useState(null);
    const [failure, setFailure] = useState(null);
    const loading = loadingScope === scope;
    const saving = savingScope === scope;
    const error = failure?.scope === scope ? failure.message : "";
    const setError = message => setFailure({ scope, message });
    const data = snapshot?.scope === scope ? snapshot.data : null;
    const open = openScope === scope;
    const storeId = session?.store?.store_id || session?.user?.store_id;
    const valid = () => scope === notificationScope();

    useEffect(() => {
        let active = true;
        const refresh = async (probe = false) => {
            if (document.hidden) return;
            try {
                const result = await getCachedNotifications(false, probe);
                if (active && result) setSnapshot(previous => previous?.scope === scope && previous.data._fetchedAt === result._fetchedAt && previous.data._version === result._version ? previous : { scope, data: result });
            } catch { /* Pembukaan lonceng menyediakan pesan kesalahan dan coba lagi. */ }
        };
        refresh(true);
        const unsubscribe = subscribeNotificationActivity(event => {
            if (event.scope === scope) refresh(event.probe);
        });
        const onActivate = () => refresh(true);
        window.addEventListener("focus", onActivate);
        window.addEventListener("online", onActivate);
        document.addEventListener("visibilitychange", onActivate);
        return () => {
            active = false;
            unsubscribe();
            window.removeEventListener("focus", onActivate);
            window.removeEventListener("online", onActivate);
            document.removeEventListener("visibilitychange", onActivate);
        };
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
        }
    };

    return <>
        <button type="button" className="navbar-button" title="Notifikasi" aria-label={`Notifikasi${data?.unread_count ? `, ${data.unread_count} belum dibaca` : ""}`} onClick={() => { setOpenScope(scope); refresh(); }}>
            <FiBell />
            {data?.unread_count > 0 && <span className="notification-badge">{data.unread_count > 99 ? "99+" : data.unread_count}</span>}
        </button>
        <Modal open={open} title="Notifikasi" size="md" onClose={() => setOpenScope(null)}>
            <div className="notification-toolbar">
                <span>{data?.unread_count || 0} belum dibaca</span>
                <div><Button size="sm" variant="secondary" onClick={() => refresh()} disabled={loading || saving}>Muat ulang</Button>
                    {data?.unread_count > 0 && <Button size="sm" onClick={() => markRead(null)} disabled={loading || saving}>Tandai semua dibaca</Button>}</div>
            </div>
            {error && <p role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
            {loading && <p role="status">Memuat notifikasi...</p>}
            {data?.available === false && <p>Notifikasi belum diaktifkan pada server.</p>}
            {data?.available && !data.items.length && <p>Belum ada notifikasi.</p>}
            <div className="notification-list">
                {((open && data?.items) || []).map(item => <article key={item.id} className={`notification-item${item.read_at ? "" : " notification-unread"}`}>
                    <div className="notification-heading"><strong>{item.title}</strong><span>{item.read_at ? "Sudah dibaca" : "Belum dibaca"}</span></div>
                    <p>{item.message}</p>
                    <small>{formatTime(item.created_at)}</small>
                    {isMaklun(item) && !item.active && <small className="notification-inactive">Maklun sudah dipindahkan, dibatalkan, atau dihapus.</small>}
                    <div className="notification-actions">
                        {isMaklun(item) && item.active && <Button size="sm" onClick={() => openNotification(item)} disabled={saving}>Buka Maklun</Button>}
                        {!item.read_at && <Button size="sm" variant="secondary" onClick={() => markRead(item)} disabled={saving}>Tandai dibaca</Button>}
                    </div>
                </article>)}
            </div>
            {data?.next_cursor && <Button size="sm" variant="secondary" onClick={() => refresh(true)} disabled={loading || saving}>Tampilkan lainnya</Button>}
        </Modal>
    </>;
}
