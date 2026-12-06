const apiUrl = (import.meta.env.VITE_EXPRESS_API_URL?.trim()
    || (import.meta.env.PROD ? 'https://api.mgood.my.id/api/' : 'http://localhost:5000/api/'))
    .replace(/\/+$/, '') + '/';

const config = {
    appName: 'MGO Desktop',
    version: '2.1.5',
    apiUrl,
    uploadUrl: (import.meta.env.VITE_UPLOAD_URL?.trim() || 'https://mgood.my.id/uploads').replace(/\/+$/, ''),
    timeout: 30000,
};

export default config;
