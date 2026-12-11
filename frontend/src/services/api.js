import axios from 'axios';

// Point to your Django backend REST API base URL
const API = axios.create({
    baseURL: '/api/',
    headers: {
        'Content-Type': 'application/json',
    },
});

API.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    const sessionKey = localStorage.getItem('session_key');
    if (sessionKey) {
        config.headers['X-Session-Key'] = sessionKey;
    }
    return config;
});

export default API;