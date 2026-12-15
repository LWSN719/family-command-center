import axios from "axios";

// Every request goes to /api/... on the Vite dev server, which proxies to
// Django (see vite.config.js). Same-origin in the browser, so no CORS.
const api = axios.create({
    baseURL: "/api/",
    headers: {
        "Content-Type": "application/json",
    },
});

// Attach the saved token to every outgoing request. Django REST Framework's
// TokenAuthentication expects the header to read exactly: "Token <key>".
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    if (token) {
        config.headers.Authorization = `Token ${token}`;
    }

    return config;
});

export default api;
