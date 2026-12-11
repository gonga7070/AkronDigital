import axios from "axios";

export const BACKEND = process.env.REACT_APP_BACKEND_URL || window.location.origin;
export const TOKENS = { admin: "ts_admin_token", restaurant: "ts_restaurant_token", desk: "ts_desk_token" };

const make = (kind) => {
  const inst = axios.create({ baseURL: `${BACKEND}/api` });
  inst.interceptors.request.use((c) => {
    const t = kind && localStorage.getItem(TOKENS[kind]);
    if (t) c.headers.Authorization = `Bearer ${t}`;
    return c;
  });
  return inst;
};

export const adminApi = make("admin");
export const restApi = make("restaurant");
export const deskApi = make("desk");
export const publicApi = make(null);

export const getToken = (kind) => localStorage.getItem(TOKENS[kind]);
export const setToken = (kind, t) => { sessionStorage.removeItem("undo_signout"); localStorage.setItem(TOKENS[kind], t); };
export const clearToken = (kind) => localStorage.removeItem(TOKENS[kind]);
export const signOut = (kind) => {
  const token = getToken(kind);
  if (token) sessionStorage.setItem("undo_signout", JSON.stringify({ kind, token, from: window.location.pathname + window.location.search }));
  clearToken(kind);
};
export const undoSignOut = () => {
  const s = JSON.parse(sessionStorage.getItem("undo_signout") || "null");
  if (!s) return null;
  setToken(s.kind, s.token);
  return s.from;
};

export function errMsg(e) {
  const detail = e?.response?.data?.detail;
  if (detail == null) return e?.message || "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((x) => (x && typeof x.msg === "string" ? x.msg : JSON.stringify(x))).join(" ");
  if (typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export const imgSrc = (u) => (!u ? "" : u.startsWith("/api/") ? `${BACKEND}${u}` : u);

export const money = (v, c = "EUR") => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: c }).format(v);
  } catch {
    return `${c} ${Number(v).toFixed(2)}`;
  }
};

export const price = (v, c) => (Number(v) === 0 ? "Free" : money(v, c));

export const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const minutesAgo = (iso) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)} h ${m % 60} min ago`;
};

export const CURRENCIES = ["CAD", "USD", "EUR", "GBP", "CHF", "BRL", "AUD", "AED", "JPY", "INR", "ZAR", "MXN"];
