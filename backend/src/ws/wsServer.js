const { WebSocketServer, WebSocket } = require('ws');
const { GameSession } = require('../engine/gameSession');
const store = require('../storage/store');

const TICK_HZ = 20;
const SUBSTEP_DT = 1 / (TICK_HZ * 2);

function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', perMessageDeflate: false });
  const sessions = new Map();

  wss.on('connection', (ws) => {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const profile = store.getProfile();

    const session = new GameSession(sessionId, {
      playerName: profile.playerName || '大肥鱼',
      difficultyId: profile.preferredDifficulty || 'normal',
      onGameOver(summary) {
        store.addRun(summary);
        const cur = store.getProfile();
        store.updateProfile({
          totalRuns: (cur.totalRuns || 0) + 1,
          bestScore: Math.max(cur.bestScore || 0, summary.score || 0),
          totalKills: (cur.totalKills || 0) + (summary.kills || 0)
        });
      }
    });

    const entry = {
      ws,
      session,
      timer: null
    };
    sessions.set(sessionId, entry);

    const sendJson = (payload) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    // Send initial state + world seed + mutations
    sendJson({
      type: 'init',
      sessionId,
      seed: session.world.seed,
      planetId: session.planetId,
      mutations: session.world.mutations,
      snapshot: session.getSnapshot(),
      events: session.consumeEvents()
    });

    // Authoritative 20Hz broadcast with 2x 0.025s physics substeps
    let lastSentState = session.state;
    let idleTickCounter = 0;

    entry.timer = setInterval(() => {
      session.step(SUBSTEP_DT);
      session.step(SUBSTEP_DT);
      const events = session.consumeEvents();
      const stateChanged = session.state !== lastSentState;

      if (session.state !== 'playing' && events.length === 0 && !stateChanged) {
        idleTickCounter++;
        if (idleTickCounter < 10) return;
      }
      idleTickCounter = 0;
      lastSentState = session.state;

      sendJson({
        type: 'tick',
        snapshot: session.getSnapshot(),
        events
      });
    }, Math.round(1000 / TICK_HZ));

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case 'input':
          session.setInput(msg.payload || {});
          break;
        case 'jump':
          session.triggerJump();
          break;
        case 'cast_skill':
          if (msg.skillId) session.castSkill(msg.skillId);
          break;
        case 'lotus_single':
          session.performLotusSingleShot();
          break;
        case 'lotus_fan':
          session.performLotusFanAttack();
          break;
        case 'select_draft':
          session.selectDraftOption(Number(msg.index));
          break;
        case 'set_difficulty':
          if (msg.difficultyId) session.setDifficulty(msg.difficultyId);
          break;
        case 'set_gm':
          if (msg.key !== undefined) session.setGMFlag(msg.key, msg.value);
          break;
        case 'gm_action':
          if (msg.action) session.gmAction(msg.action);
          break;
        case 'start_run':
          if (typeof msg.playerName === 'string' && msg.playerName.trim()) {
            session.playerName = msg.playerName.trim().slice(0, 24);
          }
          session.startNewRun(msg.planetId || null);
          break;
        case 'return_to_planets':
          session.returnToPlanets();
          break;
        case 'toggle_pause':
          session.togglePause();
          break;
      }
    });

    ws.on('close', () => {
      if (entry.timer) clearInterval(entry.timer);
      sessions.delete(sessionId);
    });
  });

  return wss;
}

module.exports = { attachWebSocketServer };
