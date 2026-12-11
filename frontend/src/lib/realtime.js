import { useEffect, useRef, useState } from "react";
import { BACKEND, TOKENS } from "./api";

export function useRealtime(kind, onEvent, enabled = true, onAuthLost, hello) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  const lost = useRef(onAuthLost);
  const helloRef = useRef(hello);
  const socket = useRef(null);
  useEffect(() => {
    handler.current = onEvent;
    lost.current = onAuthLost;
  }, [onEvent, onAuthLost]);
  useEffect(() => {
    helloRef.current = hello;
    if (hello !== undefined && socket.current?.readyState === 1) socket.current.send(hello);
  }, [hello]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let ws;
    let ping;
    let retry;
    let closed = false;
    let attempt = 0;
    const open = () => {
      const token = localStorage.getItem(TOKENS[kind]);
      if (!token) return;
      ws = new WebSocket(`${BACKEND.replace(/^http/, "ws")}/api/ws?token=${encodeURIComponent(token)}`);
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        ws.send("ping");
        if (helloRef.current !== undefined) ws.send(helloRef.current);
        ping = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000);
      };
      ws.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data);
          if (m.type !== "pong") handler.current?.(m);
        } catch (err) {
          /* ignore malformed */
        }
      };
      ws.onclose = (e) => {
        setConnected(false);
        clearInterval(ping);
        if ([4401, 4403].includes(e.code)) {
          closed = true;
          lost.current?.();
          return;
        }
        if (!closed) {
          attempt += 1;
          retry = setTimeout(open, Math.min(15000, 1000 * 2 ** attempt));
        }
      };
    };
    open();
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      if (ws) ws.close();
    };
  }, [kind, enabled]);

  return connected;
}

export function useInterval(fn, ms) {
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  }, [fn]);
  useEffect(() => {
    const id = setInterval(() => saved.current(), ms);
    return () => {
      clearInterval(id);
    };
  }, [ms]);
}
