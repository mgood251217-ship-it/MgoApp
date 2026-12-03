import { useEffect, useState } from "react";
import { FiBell } from "react-icons/fi";
import api from "../../api/axios";
import { authStore, useSession } from "../../services/session";
import { getSessionIdentity, formatTime } from "../../services/helpers";
import { getCachedNotifications, clearNotificationsCache } from "../../services/apiCache";
import { useTabs } from "../../context/TabsContext";
import Modal from "../Modal/Modal";
import Button from "../Button/Button";

const currentScope = () => {
    const session = authStore.getUser();
    return JSON.stringify([getSessionIdentity(session), session?.token || ""]);
};

export default function NotificationBell() {
    const session = useSession();
    const { openTab } = useTabs();
    const scope = JSON.stringify([getSessionIdentity(session), session?.token || ""]);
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
    const valid = () => scope === currentScope();

    useEffect(() => {
        let active = true;
        const refresh = async () => {
            if (document.hidden) return;
            try {
                const result = await getCachedNotifications();
                if (active && result) setSnapshot({ scope, data: result });
            } catch { /* Pembukaan lonceng menampilkan kesalahan dan menyediakan coba lagi. */ }
        };
        refresh();
        const timer = setInterval(refresh, 30000);
        window.addEventListener("focus", refresh);
        window.addEventListener("online", refresh);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener("focus", refresh);
            window.removeEventListener("online", refresh);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [scope]);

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
        try {
            const body = new URLSearchParams({ store_id: String(storeId), ...(item ? { id: String(item.id) } : { all: "1", through_id: String(data.latest_id) }) });
            const response = await api.post("", body, { params: { action: "read_notification" } });
            if (!response.data?.success) throw new Error(response.data?.message || "Gagal menandai notifikasi.");
            if (!valid()) return false;
            clearNotificationsCache();
            setSnapshot(previous => previous?.scope !== scope ? previous : ({ scope, data: {
                ...previous.data, ...response.data.data,
                items: previous.data.items.map(row => !item || row.id === item.id ? { ...row, read_at: row.read_at || new Date().toISOString() } : row)
            } }));
            return true;
        } catch (err) { if (valid()) setError(err.response?.data?.message || err.message || "Gagal menandai notifikasi."); return false; }
        finally { if (valid()) setSavingScope(null); }
    };

    const openNotification = async item => {
        if (!item.read_at && !(await markRead(item))) return;
        if (!valid()) return;
        setOpenScope(null);
        if (item.code === "MAKLUN_IN" && item.active) {
            const params = new URLSearchParams({ start_date: item.order_date, end_date: item.order_date });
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
                {(data?.items || []).map(item => <article key={item.id} className={`notification-item${item.read_at ? "" : " notification-unread"}`}>
                    <div className="notification-heading"><strong>{item.title}</strong><span>{item.read_at ? "Sudah dibaca" : "Belum dibaca"}</span></div>
                    <p>{item.message}</p>
                    <small>{formatTime(item.created_at)}</small>
                    {item.code === "MAKLUN_IN" && !item.active && <small className="notification-inactive">Maklun sudah dipindahkan, dibatalkan, atau dihapus.</small>}
                    <div className="notification-actions">
                        {item.code === "MAKLUN_IN" && item.active && <Button size="sm" onClick={() => openNotification(item)} disabled={saving}>Buka Maklun</Button>}
                        {!item.read_at && <Button size="sm" variant="secondary" onClick={() => markRead(item)} disabled={saving}>Tandai dibaca</Button>}
                    </div>
                </article>)}
            </div>
            {data?.next_cursor && <Button size="sm" variant="secondary" onClick={() => refresh(true)} disabled={loading || saving}>Tampilkan lainnya</Button>}
        </Modal>
    </>;
}
