import { notificationScope } from './notificationEvents';

const listeners = new Set();
const mutations = new Set([
    'create_order', 'update_order', 'delete_order', 'trigger_order_update',
    'create_order_item', 'update_item', 'delete_order_item', 'delete_order_discount',
    'create_payment', 'update_payment', 'delete_payment', 'update_project',
    'update_maklun', 'update_maklun_process', 'update_customer_note', 'update_detail_note'
]);

export const subscribeOrderChanges = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export function notifyOrderChanges(scope, storeId) {
    if (scope !== notificationScope()) return;
    let session;
    try { session = JSON.parse(localStorage.getItem('mgo_session') || 'null'); }
    catch { return; }
    const store = String(session?.store?.store_id || session?.user?.store_id || '');
    if (!store || (storeId != null && String(storeId) !== store)) return;
    for (const listener of listeners) listener({ scope });
}

export function observeOrderResponse(response) {
    const config = response.config;
    if (config?.method?.toLowerCase() !== 'post' || response.data?.success === false) return;
    const action = config.params?.action || new URLSearchParams(String(config.url || '').split('?')[1]).get('action');
    if (mutations.has(action)) notifyOrderChanges(config._mgoNotificationScope);
}

// Hanya daftar yang terlihat melakukan fetch. Perubahan beruntun digabung;
// satu refresh tambahan menangani perubahan yang datang saat request berjalan.
export function watchOrderRefresh({ scope, refresh, isVisible = () => !document.hidden }) {
    let stopped = false, running = false, dirty = true, timer;
    const valid = () => !stopped && scope === notificationScope();
    const schedule = () => {
        if (!valid() || !isVisible()) return;
        clearTimeout(timer);
        timer = setTimeout(run, 250);
    };
    const run = async () => {
        timer = null;
        if (!valid() || !isVisible() || running) return;
        dirty = false;
        running = true;
        try { await refresh(); }
        catch { /* Daftar terakhir tetap tersedia ketika jaringan terputus. */ }
        finally { running = false; if (dirty) schedule(); }
    };
    const activate = () => { dirty = true; schedule(); };
    const unsubscribe = subscribeOrderChanges(event => { if (event.scope === scope) activate(); });
    window.addEventListener('focus', activate);
    window.addEventListener('online', activate);
    document.addEventListener('visibilitychange', activate);
    schedule();
    return () => {
        stopped = true;
        clearTimeout(timer);
        unsubscribe();
        window.removeEventListener('focus', activate);
        window.removeEventListener('online', activate);
        document.removeEventListener('visibilitychange', activate);
    };
}
