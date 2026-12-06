import api from '../api/axios';
import { notificationScope } from './notificationEvents';

// Satu koneksi untuk lonceng aplikasi; ditutup saat logout atau cabang berubah.
export function startNotificationRealtime({ scope, storeId, onChange }) {
    let stopped = false;
    let client;
    let starting = false;
    const received = new Set();
    const valid = () => !stopped && notificationScope() === scope;
    const debug = (message, code) => { if (import.meta.env?.DEV) console.warn(message, code ?? ''); };
    const stop = () => {
        stopped = true;
        window.removeEventListener('focus', retry);
        window.removeEventListener('online', retry);
        client?.close();
    };
    const credentials = async () => {
        const response = await api.get('', { params: { action: 'notification_realtime', expected_store_id: storeId } });
        if (!valid()) throw new Error('Sesi notifikasi berubah.');
        if (!response.data?.success) throw new Error('Koneksi realtime belum tersedia.');
        return response.data.data;
    };
    const start = async () => {
        let initial = await credentials();
        if (!valid()) return;
        if (!initial?.enabled) { debug('Ably belum diaktifkan pada API development.'); return; }
        const { createClient } = await import('@ably/pubsub-device');
        if (!valid()) return;
        const channelName = initial.channel, clientId = initial.clientId;
        client = createClient({
            clientId, autoConnect: false, useTokenAuth: true, logLevel: 0,
            authCallback: async (_params, callback) => {
                try {
                    const data = initial || await credentials();
                    initial = null;
                    if (!valid() || !data.enabled || data.channel !== channelName || data.clientId !== clientId) throw new Error('Sesi realtime berubah.');
                    callback(null, data.token);
                } catch (error) {
                    const denied = !valid() || [401, 403].includes(error.response?.status);
                    callback({ message: 'Autentikasi realtime tidak tersedia.', statusCode: denied ? 401 : 503, code: denied ? 40102 : 80003 }, null);
                    if (denied) stop();
                }
            }
        });
        client.connection.on('failed', change => debug('Koneksi Ably gagal:', change.reason?.code));
        client.connection.on('connected', () => { if (valid()) onChange(); });
        const channel = client.channels.get(channelName);
        channel.on('attached', () => { if (valid()) onChange(); });
        client.connect();
        channel.subscribe('changed', message => {
            const data = message.data;
            if (!valid() || String(data?.store_id) !== String(storeId) || !Number.isSafeInteger(data.version)) return;
            // PHP dan Express dapat memiliki penanda cache berbeda; versi kecil bukan event lama.
            if (message.id) {
                if (received.has(message.id)) return;
                received.add(message.id);
                if (received.size > 100) received.delete(received.values().next().value);
            }
            onChange();
        }).catch(error => {
            debug('Langganan notifikasi Ably gagal:', error.code);
            if (!valid() || channel.state === 'failed' || client.connection.state === 'failed') stop();
        });
    };
    const retry = () => {
        if (!valid() || client || starting) return;
        starting = true;
        start().catch(error => debug('Realtime notifikasi belum tersambung:', error.response?.status || error.code))
            .finally(() => { starting = false; });
    };
    window.addEventListener('focus', retry);
    window.addEventListener('online', retry);
    retry(); // Coba lagi saat fokus/online jika konfigurasi awal belum tersedia, tanpa polling.
    return stop;
}
