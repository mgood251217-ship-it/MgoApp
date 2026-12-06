import { createApiRouting } from '../api/backendRouting';

const serverUrl = (import.meta.env.VITE_SERVER_URL || (import.meta.env.PROD ? 'https://mgood.my.id/admin' : 'http://localhost/MgoAll/admin')).replace(/\/+$/, '');
const routing = createApiRouting({
    serverUrl,
    apiBackend: import.meta.env.VITE_API_BACKEND || 'php',
    expressApiUrl: import.meta.env.VITE_EXPRESS_API_URL || '',
});

const config = {
    appName: 'MGO Desktop',
    version: '2.1.5',
    serverUrl,
    ...routing,
    timeout: 30000,
};

export default config;
