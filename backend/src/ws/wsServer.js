const { WebSocketServer, WebSocket } = require('ws');
const { GameSession } = require('../engine/gameSession');
const { getClientConfig } = require('../config/gameData');
const tuning = require('../config/tuning');
const store = require('../storage/store');

const TICK_HZ = 20;
const SUBSTEP_DT = 1 / (TICK_HZ * 2);

function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', perMessageDeflate: false });
  const sessions = new Map();

  // Hot-apply tuning changes to all live sessions and connected frontends!
  tuning.onChange((_newTuning, prevPlayer) => {
    const clientCfg = getClientConfig();
    for (const entry of sessions.values()) {
      entry.session.applyLiveTuning(prevPlayer);
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(JSON.stringify({ type: 'configUpdate', config: clientCfg }));
      }
    }
  });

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
    let lastSentInvVersion = session.player ? (session.player.invVersion || 1) : -1;
    sendJson({
      type: 'init',
      sessionId,
      seed: session.world.seed,
      planetId: session.planetId,
      mutations: session.world.mutations,
      snapshot: session.getSnapshot(true),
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

      const curInvVer = session.player ? (session.player.invVersion || 1) : -1;
      const needInv = curInvVer !== lastSentInvVersion;
      if (needInv) lastSentInvVersion = curInvVer;

      sendJson({
        type: 'tick',
        snapshot: session.getSnapshot(needInv),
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
        case 'equip_item':
          if (msg.uid) session.equipItem(msg.uid);
          break;
        case 'unequip_slot':
          if (msg.slot) session.unequipSlot(msg.slot);
          break;
        case 'use_item':
          if (msg.uid) session.useItem(msg.uid);
          break;
        case 'salvage_item':
          if (msg.uid) session.salvageItem(msg.uid);
          break;
        case 'auto_equip_best':
          session.autoEquipBest();
          break;
        case 'salvage_low_rarity':
          session.salvageLowRarity();
          break;
        case 'cast_gear_skill':
          if (msg.skillId) session.castGearSkill(msg.skillId, false);
          break;
        case 'toggle_auto_cast':
          session.setAutoCastGearSkills(
            msg.enabled !== undefined ? !!msg.enabled : !(session.player && session.player.autoCastGearSkills !== false)
          );
          break;
      }
    });

    ws.on('close', () => {
      if (entry.timer) clearInterval(entry.timer);
      sessions.delete(sessionId);
    });
  });

  return {
    wss,
    getActiveSessionsSummary() {
      const list = [];
      for (const [id, entry] of sessions.entries()) {
        const s = entry.session;
        const p = s.player || {};
        list.push({
          sessionId: id,
          playerName: s.playerName,
          planetId: s.planetId,
          difficultyId: s.gm.difficultyId,
          state: s.state,
          timeSec: Math.round(s.time || 0),
          hp: Math.ceil(p.hp || 0),
          maxHp: p.maxHp || 0,
          atk: p.baseDamage || 0,
          gearPower: p.gearPower || 0,
          kills: p.kills || 0,
          gold: p.gold || 0,
          enemies: s.enemies.length,
          lootDrops: s.lootDrops.length,
          bagCount: Array.isArray(p.inventory) ? p.inventory.length : 0
        });
      }
      return list;
    },
    runActionOnSessions(action, targetSessionId = null) {
      let affected = 0;
      for (const [id, entry] of sessions.entries()) {
        if (targetSessionId && id !== targetSessionId) continue;
        entry.session.gmAction(action);
        affected++;
      }
      return affected;
    }
  };
}

module.exports = { attachWebSocketServer };
