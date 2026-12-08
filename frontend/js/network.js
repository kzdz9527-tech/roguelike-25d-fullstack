(function (global) {
  class GameNetwork {
    constructor(onMessage, onStatusChange) {
      this.ws = null;
      this.onMessage = onMessage;
      this.onStatusChange = onStatusChange;
      this.connected = false;
      this._reconnectTimer = null;
      this._lastInputSent = 0;
    }

    async fetchConfig() {
      const res = await fetch(`${global.APP_CONFIG.API_BASE}/api/config`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    async fetchRuns(limit = 15) {
      const res = await fetch(`${global.APP_CONFIG.API_BASE}/api/runs?limit=${limit}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    async fetchProfile() {
      const res = await fetch(`${global.APP_CONFIG.API_BASE}/api/profile`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    async saveProfile(patch) {
      const res = await fetch(`${global.APP_CONFIG.API_BASE}/api/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    connect() {
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      if (this.onStatusChange) this.onStatusChange('connecting');

      const ws = new WebSocket(global.APP_CONFIG.WS_URL);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        if (this._reconnectTimer) {
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = null;
        }
        if (this.onStatusChange) this.onStatusChange('connected');
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (this.onMessage) this.onMessage(msg);
        } catch (err) {
          console.error('[WS] Failed to parse message', err);
        }
      };

      ws.onclose = () => {
        this.connected = false;
        if (this.onStatusChange) this.onStatusChange('disconnected');
        if (!this._reconnectTimer) {
          this._reconnectTimer = setTimeout(() => {
            this._reconnectTimer = null;
            this.connect();
          }, 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    send(msg) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(msg));
      }
    }

    sendInput(payload) {
      this.send({ type: 'input', payload });
    }
  }

  global.GameNetwork = GameNetwork;
})(window);
