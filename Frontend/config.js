const host = window.location.hostname;
const splitLocal = ["127.0.0.1", "localhost"].includes(host) && ["5500", "5173"].includes(window.location.port);
window.API_BASE = splitLocal ? "http://" + host + ":5000" : window.location.origin;

window.escapeMarkup = value => String(value ?? "").replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
