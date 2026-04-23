import { useEffect, useRef } from "react";

export function useWebSocket(onEvent) {
  const wsRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem("bloodlink_token");
    if (!token) return;
    const backend = process.env.REACT_APP_BACKEND_URL.replace(/^http/, "ws");
    const url = `${backend}/api/ws?token=${encodeURIComponent(token)}`;
    let ws;
    let reconnectTimer;
    const connect = () => {
      ws = new WebSocket(url);
      wsRef.current = ws;
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          onEvent?.(data);
        } catch {}
      };
      ws.onclose = () => {
        reconnectTimer = setTimeout(connect, 3000);
      };
      ws.onerror = () => { try { ws.close(); } catch {} };
    };
    connect();
    return () => {
      clearTimeout(reconnectTimer);
      try { ws && ws.close(); } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return wsRef;
}
