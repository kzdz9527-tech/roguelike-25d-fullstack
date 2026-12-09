(function (global) {
  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = window.innerWidth;
      this.height = window.innerHeight;

      ISO.initBlockSprites();
      if (global.ASSETS) global.ASSETS.loadAll();

      this.state = 'start';
      this.planetId = 'ice';
      this.time = 0;
      this.fps = 60;
      this._fpsFrames = 0;
      this._fpsTimer = 0;
      this.connectionStatus = 'connecting';

      this.cam = { x: 0, y: 0, shake: 0 };

      this.gm = {
        godMode: false,
        noCooldown: false,
        oneHitKill: false,
        fullMagnet: false,
        freezeEnemies: false,
        infiniteJump: false,
        debugDraw: false,
        difficultyId: 'normal',
        speedMult: 1,
        damageMult: 1,
        attackSpeedMult: 1,
        timeScale: 1
      };

      this.keys = {};
      this.mouse = { x: this.width * 0.5, y: this.height * 0.5, leftDown: false, rightDown: false, active: false };

      this.world = new VoxelWorld(12345, 'ice');
      this.player = null;
      this.dangerLevel = 1;
      this.nextBossKills = 35;

      this.enemies = [];
      this.projectiles = [];
      this.meteors = [];
      this.hazards = [];
      this.shockwaves = [];
      this.slashes = [];
      this.lightnings = [];
      this.afterimages = [];
      this.pickups = [];
      this.lootDrops = [];
      this.battleships = [];

      // Local 60fps VFX & reusable zero-closure render queue
      this.particles = [];
      this.floatingTexts = [];
      this._drawables = [];
      this._enemyPrevMap = new Map();
      this._beamSprites = new Map();
      this._lootBadgeCache = new Map();
      this._rebuildBeamSprites();

      this._lastInputSendAt = 0;
      this._inputDirty = false;
      this._configLoaded = false;

      this.network = new GameNetwork(
        (msg) => this._onServerMessage(msg),
        (status) => this._onConnectionStatus(status)
      );

      this._resize();
      window.addEventListener('resize', () => this._resize());
      this._bindInputs();
    }

    async _loadRemoteConfig() {
      try {
        const cfg = await this.network.fetchConfig();
        if (cfg && cfg.DIFFICULTIES) {
          global.GAME_DATA = cfg;
          this._configLoaded = true;
          this._rebuildBeamSprites();
          this._lootBadgeCache.clear();
          if (global.GameUI) {
            global.GameUI.onConfigLoaded();
            global.GameUI.refreshLeaderboard();
          }
        }
      } catch {
        // Backend may not be started yet; will auto-retry when WebSocket connects
      }

      try {
        const prof = await this.network.fetchProfile();
        if (prof && prof.profile && global.GameUI) {
          global.GameUI.applyProfile(prof.profile);
        }
      } catch {
        // Ignore if backend is still starting
      }
    }

    async boot() {
      await this._loadRemoteConfig();
      this.network.connect();
    }

    _onConnectionStatus(status) {
      this.connectionStatus = status;
      if (global.GameUI) global.GameUI.updateConnectionBadge(status);
      if (status === 'connected' && !this._configLoaded) {
        this._loadRemoteConfig();
      }
    }

    _onServerMessage(msg) {
      if (msg.type === 'init') {
        this.planetId = msg.planetId || (msg.snapshot && msg.snapshot.planetId) || 'ice';
        this.world = new VoxelWorld(msg.seed || 12345, this.planetId);
        if (Array.isArray(msg.mutations)) {
          for (const m of msg.mutations) this.world.applyMutation(m);
        }
        this._applySnapshot(msg.snapshot, true);
        this._processEvents(msg.events);
        if (global.GameUI) {
          global.GameUI.hideModals(this.state === 'start');
          global.GameUI.syncAll();
        }
      } else if (msg.type === 'tick') {
        this._applySnapshot(msg.snapshot, false);
        this._processEvents(msg.events);
      } else if (msg.type === 'configUpdate' && msg.config) {
        global.GAME_DATA = msg.config;
        this._configLoaded = true;
        this._rebuildBeamSprites();
        this._lootBadgeCache.clear();
        if (global.GameUI) global.GameUI.onConfigLoaded();
      }
    }

    _applySnapshot(snap, snapCam = false) {
      if (!snap) return;
      const prevState = this.state;

      this.state = snap.state;
      if (snap.planetId) this.planetId = snap.planetId;
      this.time = snap.time;
      this.dangerLevel = snap.dangerLevel;
      this.nextBossKills = snap.nextBossKills;
      this.gm = snap.gm;

      const prevPlayer = this.player;
      const incomingPlayer = snap.player;
      if (incomingPlayer) {
        if (incomingPlayer.equipment === undefined && prevPlayer) {
          incomingPlayer.equipment = prevPlayer.equipment;
          incomingPlayer.inventory = prevPlayer.inventory;
          incomingPlayer.activeGearSkills = prevPlayer.activeGearSkills;
          incomingPlayer.activeSets = prevPlayer.activeSets;
        }
        incomingPlayer._tx = incomingPlayer.x;
        incomingPlayer._ty = incomingPlayer.y;
        incomingPlayer._tz = incomingPlayer.z;
        if (!snapCam && prevPlayer && Math.hypot(incomingPlayer.x - prevPlayer.x, incomingPlayer.y - prevPlayer.y) < 3.0) {
          incomingPlayer.x = prevPlayer.x;
          incomingPlayer.y = prevPlayer.y;
          incomingPlayer.z = prevPlayer.z;
        }
      }
      this.player = incomingPlayer;

      const prevEnemies = this._enemyPrevMap;
      const nextEnemies = snap.enemies || [];
      const newMap = new Map();
      for (let i = 0; i < nextEnemies.length; i++) {
        const e = nextEnemies[i];
        e._tx = e.x;
        e._ty = e.y;
        e._tz = e.z;
        const prev = prevEnemies.get(e.id);
        if (!snapCam && prev && Math.hypot(e.x - prev.x, e.y - prev.y) < 3.0) {
          e.x = prev.x;
          e.y = prev.y;
          e.z = prev.z;
        }
        newMap.set(e.id, e);
      }
      this._enemyPrevMap = newMap;
      this.enemies = nextEnemies;

      this.projectiles = snap.projectiles || [];
      this.meteors = snap.meteors || [];
      this.hazards = snap.hazards || [];
      this.shockwaves = snap.shockwaves || [];
      this.slashes = snap.slashes || [];
      this.lightnings = snap.lightnings || [];
      this.afterimages = snap.afterimages || [];
      this.pickups = snap.pickups || [];
      this.lootDrops = snap.lootDrops || [];

      const ships = snap.battleships || [];
      const prevById = new Map((this.battleships || []).map((s) => [s.id, s]));
      this.battleships = ships.map((s) => {
        const prev = prevById.get(s.id);
        const targetX = this.width * s.anchorRx + s.jitterX + Math.sin(s.elapsed * 0.55 + s.cruisePhase) * 65;
        const targetY = Math.max(92, this.height * s.anchorRy + s.jitterY) + Math.cos(s.elapsed * 0.8 + s.cruisePhase) * 14;
        const screenX = prev ? prev.screenX + (targetX - prev.screenX) * 0.35 : targetX;
        const screenY = prev ? prev.screenY + (targetY - prev.screenY) * 0.35 : targetY;
        return { ...s, screenX, screenY };
      });

      if (snapCam && this.player) {
        const pScr = ISO.project(this.player.x, this.player.y, this.player.z, { x: 0, y: 0 }, 0, 0);
        this.cam.x = pScr.x;
        this.cam.y = pScr.y;
      }

      if (global.GameUI && prevState !== this.state) {
        if (this.state === 'playing' && prevState === 'start') {
          global.GameUI.hideModals(false);
        } else if (this.state === 'start') {
          global.GameUI.hideModals(true);
        }
        global.GameUI.syncAll();
      }
    }

    _processEvents(events) {
      if (!Array.isArray(events) || events.length === 0) return;
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        switch (ev.type) {
          case 'sfx':
            if (global.SFX && typeof global.SFX[ev.name] === 'function') {
              global.SFX[ev.name]();
            }
            if (global.HeroRig) global.HeroRig.onAction(ev.name, this.player);
            break;
          case 'particles':
            this._burstParticles(ev.x, ev.y, ev.z, ev.color, ev.count || 10);
            break;
          case 'floatingText':
            this.addFloatingText(ev.x, ev.y, ev.z, ev.text, ev.color, ev.size);
            break;
          case 'toast':
            this.toast(ev.msg);
            break;
          case 'shake':
            this.cam.shake = Math.max(this.cam.shake, ev.amount || 5);
            break;
          case 'worldMutation':
            this.world.applyMutation(ev.mutation);
            break;
          case 'worldReset':
            this.planetId = ev.planetId || this.planetId || 'ice';
            this.world = new VoxelWorld(ev.seed || 12345, this.planetId);
            if (Array.isArray(ev.mutations)) {
              for (const m of ev.mutations) this.world.applyMutation(m);
            }
            this.particles.length = 0;
            this.floatingTexts.length = 0;
            this._enemyPrevMap.clear();
            if (global.HeroRig) global.HeroRig.reset();
            if (this.player) {
              const pScr = ISO.project(this.player.x, this.player.y, this.player.z, { x: 0, y: 0 }, 0, 0);
              this.cam.x = pScr.x;
              this.cam.y = pScr.y;
            }
            break;
          case 'snapCamera':
            if (this.player) {
              const pScr = ISO.project(this.player.x, this.player.y, this.player.z, { x: 0, y: 0 }, 0, 0);
              this.cam.x = pScr.x;
              this.cam.y = pScr.y;
            }
            break;
          case 'skillPulse':
            if (global.GameUI) global.GameUI.pulseSkillSlot(ev.skillId);
            break;
          case 'gearSkillPulse':
            if (global.GameUI && typeof global.GameUI.pulseGearSkillSlot === 'function') {
              global.GameUI.pulseGearSkillSlot(ev.skillId);
            }
            break;
          case 'gameover':
            if (global.GameUI) global.GameUI.showGameOver(ev.summary);
            break;
          case 'lootPickup':
            if (global.GameUI && typeof global.GameUI.onLootPickedUp === 'function') {
              global.GameUI.onLootPickedUp(ev.item);
            }
            break;
        }
      }
    }

    _resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    _bindInputs() {
      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const code = e.code;

        if (code === 'F1' || code === 'Backquote' || code === 'KeyG') {
          e.preventDefault();
          if (global.GameUI) global.GameUI.toggleGM();
          return;
        }

        if (code === 'KeyB' || code === 'KeyI') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            if (global.GameUI) global.GameUI.toggleBag();
          }
          return;
        }

        if (code === 'KeyH') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            if (global.GameUI) global.GameUI.toggleHelp();
          }
          return;
        }

        if (code === 'KeyT') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            this.toggleAutoCastGearSkills();
          }
          return;
        }

        if (code === 'KeyM') {
          if (global.GameUI) global.GameUI.toggleMute();
          return;
        }

        if (code === 'KeyP' || code === 'Escape') {
          if (code === 'Escape' && global.GameUI) {
            if (global.GameUI.bagOpen) {
              global.GameUI.toggleBag(false);
              return;
            }
            if (global.GameUI.helpOpen) {
              global.GameUI.toggleHelp(false);
              return;
            }
          }
          if (this.state === 'playing' || this.state === 'paused') {
            this.togglePause();
          }
          return;
        }

        const wasDown = !!this.keys[code];
        this.keys[code] = true;
        this._inputDirty = true;

        if (this.state !== 'playing') return;

        if (code === 'Space' && !wasDown) {
          e.preventDefault();
          this.network.send({ type: 'jump' });
          return;
        }

        if (code === 'Digit1' || code === 'Numpad1') this.castSkill('blink');
        else if (code === 'Digit2' || code === 'Numpad2') this.castSkill('haste');
        else if (code === 'Digit3' || code === 'Numpad3') this.castSkill('nova');
        else if (code === 'Digit4' || code === 'Numpad4') this.castSkill('lance');
        else if (code === 'Digit5' || code === 'Numpad5') this.castSkill('meteor');
        else if (code === 'Digit6' || code === 'Numpad6' || code === 'KeyR') this.castSkill('battleship');
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
        this._inputDirty = true;
      });

      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.x = e.clientX - rect.left;
        this.mouse.y = e.clientY - rect.top;
        this.mouse.active = true;
        this._inputDirty = true;
      });

      window.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) {
          this.mouse.leftDown = true;
          this._inputDirty = true;
          SFX.init();
        } else if (e.button === 2) {
          e.preventDefault();
          this.mouse.rightDown = true;
          this._inputDirty = true;
          SFX.init();
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) {
          this.mouse.leftDown = false;
          this._inputDirty = true;
        } else if (e.button === 2) {
          this.mouse.rightDown = false;
          this._inputDirty = true;
        }
      });
    }

    _sendInputIfNeeded(force = false) {
      if (!this.player) return;
      const now = performance.now();
      if (!force && !this._inputDirty && now - this._lastInputSendAt < 65) return;
      if (!force && now - this._lastInputSendAt < 40) return;

      this._lastInputSendAt = now;
      this._inputDirty = false;

      const p = this.player;
      let aimX = p.aimX;
      let aimY = p.aimY;
      let cursorWorldX = p.x + aimX * 4;
      let cursorWorldY = p.y + aimY * 4;
      let facingLeftHint = null;

      if (this.mouse.active) {
        const mw = ISO.unproject(this.mouse.x, this.mouse.y, p.groundZ, this.cam, this.width, this.height);
        cursorWorldX = mw.x;
        cursorWorldY = mw.y;
        const adx = mw.x - p.x;
        const ady = mw.y - p.y;
        const alen = Math.hypot(adx, ady);
        if (alen > 0.05) {
          aimX = adx / alen;
          aimY = ady / alen;
        }
        const pScr = ISO.project(p.x, p.y, p.z, this.cam, this.width, this.height);
        facingLeftHint = this.mouse.x < pScr.x;
      }

      this.network.sendInput({
        up: !!(this.keys['KeyW'] || this.keys['ArrowUp']),
        down: !!(this.keys['KeyS'] || this.keys['ArrowDown']),
        left: !!(this.keys['KeyA'] || this.keys['ArrowLeft']),
        right: !!(this.keys['KeyD'] || this.keys['ArrowRight']),
        leftDown: !!(this.mouse.leftDown || this.keys['KeyJ']),
        rightDown: !!(this.mouse.rightDown || this.keys['KeyK']),
        aimActive: this.mouse.active,
        aimX,
        aimY,
        cursorWorldX,
        cursorWorldY,
        facingLeftHint
      });
    }

    getDifficulty() {
      const list = global.GAME_DATA.DIFFICULTIES || [];
      return (
        list.find((d) => d.id === this.gm.difficultyId) ||
        list[1] || {
          id: 'normal',
          name: '⚔️ 标准怪潮',
          desc: '四面八方持续涌来',
          maxEnemies: 52,
          hpMult: 1,
          dmgMult: 1,
          speedMult: 1
        }
      );
    }

    setDifficulty(diffId) {
      this.network.send({ type: 'set_difficulty', difficultyId: diffId });
      this.network.saveProfile({ preferredDifficulty: diffId }).catch(() => {});
    }

    startNewRun(planetId = null, playerName = null) {
      SFX.init();
      const targetPlanet = planetId || this.planetId || 'ice';
      this.planetId = targetPlanet;
      const nameInput = document.getElementById('player-name-input');
      const finalName = playerName || (nameInput ? nameInput.value.trim() : '') || '大肥鱼';
      this.network.saveProfile({ playerName: finalName }).catch(() => {});
      this.network.send({ type: 'start_run', planetId: targetPlanet, playerName: finalName });
      if (global.GameUI) global.GameUI.hideModals(false);
    }

    returnToPlanetSelect() {
      this.mouse.leftDown = false;
      this.mouse.rightDown = false;
      this.network.send({ type: 'return_to_planets' });
      this.state = 'start';
      if (global.GameUI) global.GameUI.hideModals(true);
    }

    togglePause() {
      this.network.send({ type: 'toggle_pause' });
    }

    castSkill(skillId) {
      if (this.state !== 'playing') return;
      this.network.send({ type: 'cast_skill', skillId });
    }

    _performLotusSingleShot() {
      if (this.state !== 'playing') return;
      this.network.send({ type: 'lotus_single' });
    }

    _performLotusFanAttack() {
      if (this.state !== 'playing') return;
      this.network.send({ type: 'lotus_fan' });
    }

    setGMFlag(key, value) {
      this.gm[key] = value;
      this.network.send({ type: 'set_gm', key, value });
    }

    gmAction(action) {
      this.network.send({ type: 'gm_action', action });
    }

    equipItem(uid) {
      this.network.send({ type: 'equip_item', uid });
    }

    unequipSlot(slot) {
      this.network.send({ type: 'unequip_slot', slot });
    }

    useItem(uid) {
      this.network.send({ type: 'use_item', uid });
    }

    salvageItem(uid) {
      this.network.send({ type: 'salvage_item', uid });
    }

    autoEquipBest() {
      this.network.send({ type: 'auto_equip_best' });
    }

    salvageLowRarity() {
      this.network.send({ type: 'salvage_low_rarity' });
    }

    castGearSkill(skillId) {
      if (this.state !== 'playing' || !skillId) return;
      this.network.send({ type: 'cast_gear_skill', skillId });
    }

    toggleAutoCastGearSkills() {
      const cur = this.player ? this.player.autoCastGearSkills !== false : true;
      this.network.send({ type: 'toggle_auto_cast', enabled: !cur });
    }

    getSkillCooldown(skillId) {
      if (this.gm.noCooldown || !this.player) return 0;
      const def = (global.GAME_DATA.SKILLS || []).find((s) => s.id === skillId);
      if (!def) return 1;
      const lv = this.player.skillLevels[skillId] || 1;
      const hasteFactor = this.player.hasteTimer > 0 ? 0.85 : 1;
      const levelFactor = Math.max(0.55, 1 - (lv - 1) * 0.08);
      return def.baseCd * this.player.cdrMult * hasteFactor * levelFactor;
    }

    getFanCooldown() {
      if (this.gm.noCooldown || !this.player) return 0;
      const p = this.player;
      const hasteFactor = p.hasteTimer > 0 ? 0.78 : 1;
      return Math.max(0.22, p.fanBaseCd * p.fanCdMult * p.cdrMult * hasteFactor / Math.max(0.5, this.gm.attackSpeedMult * 0.6 + 0.4));
    }

    _rebuildBeamSprites() {
      this._beamSprites.clear();
      const defaults = [
        { id: 'green', color: '#22c55e', beamColor: '#4ade80', beamH: 90, beamW: 14 },
        { id: 'blue', color: '#3b82f6', beamColor: '#60a5fa', beamH: 120, beamW: 18 },
        { id: 'purple', color: '#a855f7', beamColor: '#c084fc', beamH: 155, beamW: 22 },
        { id: 'orange', color: '#f97316', beamColor: '#fb923c', beamH: 195, beamW: 26 },
        { id: 'red', color: '#ef4444', beamColor: '#f87171', beamH: 245, beamW: 32 },
        { id: 'platinum', color: '#f5d77f', beamColor: '#fffbeb', beamH: 300, beamW: 40 }
      ];
      const list = (global.GAME_DATA && Array.isArray(global.GAME_DATA.RARITIES) && global.GAME_DATA.RARITIES.length)
        ? global.GAME_DATA.RARITIES
        : defaults;

      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const bw = Math.max(8, Math.round(r.beamW || 16));
        const bh = Math.max(40, Math.round(r.beamH || 110));
        const cw = bw + 6;
        const ch = bh + 4;
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const x = canvas.getContext('2d');
        const cx = cw * 0.5;
        const by = ch - 2;
        const topY = by - bh;
        const col = r.color || '#22c55e';
        const bCol = r.beamColor || col;

        const outerGrad = x.createLinearGradient(cx, by, cx, topY);
        outerGrad.addColorStop(0, col + 'bb');
        outerGrad.addColorStop(0.35, bCol + '77');
        outerGrad.addColorStop(0.75, bCol + '28');
        outerGrad.addColorStop(1, col + '00');
        x.fillStyle = outerGrad;
        x.fillRect(cx - bw * 0.5, topY, bw, bh);

        const coreW = Math.max(3, bw * 0.34);
        const coreGrad = x.createLinearGradient(cx, by, cx, topY + bh * 0.12);
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
        coreGrad.addColorStop(0.45, bCol + 'cc');
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        x.fillStyle = coreGrad;
        x.fillRect(cx - coreW * 0.5, topY + bh * 0.12, coreW, bh * 0.88);

        this._beamSprites.set(r.id, { canvas, w: cw, h: ch, hw: cw * 0.5, bh });
      }
    }

    _getLootBadgeSprite(d) {
      const key = `${d.rarity}_${d.icon || ''}_${d.name || ''}`;
      let sp = this._lootBadgeCache.get(key);
      if (sp) return sp;
      if (this._lootBadgeCache.size >= 128) {
        const firstKey = this._lootBadgeCache.keys().next().value;
        this._lootBadgeCache.delete(firstKey);
      }

      const isHigh = d.rarity === 'orange' || d.rarity === 'red' || d.rarity === 'platinum';
      const w = 168;
      const h = 58;
      const cx = w * 0.5;
      const cy = h - 18;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const x = canvas.getContext('2d');

      x.fillStyle = 'rgba(10, 15, 26, 0.88)';
      x.strokeStyle = d.color || '#22c55e';
      x.lineWidth = isHigh ? 2.4 : 1.8;
      x.beginPath();
      x.arc(cx, cy, isHigh ? 14 : 12, 0, Math.PI * 2);
      x.fill();
      x.stroke();

      x.font = `${isHigh ? 15 : 13}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(d.icon || '🎁', cx, cy + 1);
      x.textBaseline = 'alphabetic';

      const label = `[${d.rarityShort || ''}] ${d.name || ''}`;
      x.font = `bold ${isHigh ? 12 : 11}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      x.textAlign = 'center';
      x.lineWidth = 3;
      x.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      x.strokeText(label, cx, cy - (isHigh ? 20 : 17));
      x.fillStyle = d.beamColor || d.color || '#ffffff';
      x.fillText(label, cx, cy - (isHigh ? 20 : 17));

      sp = { canvas, cx, cy };
      this._lootBadgeCache.set(key, sp);
      return sp;
    }

    _burstParticles(x, y, z, color, count = 10) {
      const maxParticles = 75;
      const avail = maxParticles - this.particles.length;
      if (avail <= 0) return;
      const n = Math.min(count, avail);
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1 + Math.random() * 4.4;
        this.particles.push({
          x,
          y,
          z,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vz: 1.5 + Math.random() * 3.4,
          size: 3 + Math.random() * 3.5,
          color,
          life: 0.26 + Math.random() * 0.3,
          maxLife: 0.56
        });
      }
    }

    addFloatingText(x, y, z, text, color = '#fff', size = 13) {
      if (this.floatingTexts.length >= 18) this.floatingTexts.shift();
      this.floatingTexts.push({ x, y, z, text, color, size, life: 0.85, maxLife: 0.85 });
    }

    toast(msg) {
      if (global.GameUI) global.GameUI.toast(msg);
    }

    update(rawDt) {
      this._fpsFrames++;
      this._fpsTimer += rawDt;
      if (this._fpsTimer >= 0.4) {
        this.fps = Math.round(this._fpsFrames / this._fpsTimer);
        this._fpsFrames = 0;
        this._fpsTimer = 0;
      }

      if (this.state === 'start') return;

      const dt = Math.min(0.05, rawDt);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z = Math.max(0.5, pt.z + pt.vz * dt);
        pt.vz -= 6.5 * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life -= dt;
        ft.z += dt * 1.2;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }

      const lerpFactor = Math.min(1, dt * 16);
      if (this.player) {
        if (this.player._tx !== undefined) {
          this.player.x += (this.player._tx - this.player.x) * lerpFactor;
          this.player.y += (this.player._ty - this.player.y) * lerpFactor;
          this.player.z += (this.player._tz - this.player.z) * lerpFactor;
        }
        const targetScreen = ISO.project(this.player.x, this.player.y, this.player.groundZ, { x: 0, y: 0 }, 0, 0);
        this.cam.x += (targetScreen.x - this.cam.x) * Math.min(1, dt * 8.5);
        this.cam.y += (targetScreen.y - this.cam.y) * Math.min(1, dt * 8.5);
        if (global.HeroRig) {
          global.HeroRig.update(this.player, dt, this.time, (x, y, z, col, cnt) => this._burstParticles(x, y, z, col, cnt));
        }
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e._tx !== undefined) {
          e.x += (e._tx - e.x) * lerpFactor;
          e.y += (e._ty - e.y) * lerpFactor;
          e.z += (e._tz - e.z) * lerpFactor;
        }
      }
      if (this.particles.length < 45 && this.projectiles.length > 0) {
        for (let i = 0; i < this.projectiles.length; i++) {
          const pr = this.projectiles[i];
          if (pr.kind === 'lotus' && Math.random() < dt * 8) {
            this._burstParticles(pr.x, pr.y, pr.z, Math.random() < 0.6 ? '#fde047' : '#e879f9', 1);
            if (this.particles.length >= 45) break;
          }
        }
      }

      if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 28);

      if (this.state === 'playing') {
        this._sendInputIfNeeded(false);
      }

      if (global.GameUI) global.GameUI.syncHUD();
    }

    render() {
      const ctx = this.ctx;
      const cw = this.width;
      const ch = this.height;

      if (this.state === 'start' || !this.world || !this.player) {
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, cw, ch);
        return;
      }

      const cam = {
        x: Math.round(this.cam.x + (Math.random() - 0.5) * this.cam.shake),
        y: Math.round(this.cam.y + (Math.random() - 0.5) * this.cam.shake)
      };

      const planetDef = (global.GAME_DATA.BIOMES && global.GAME_DATA.BIOMES[this.planetId]) || { bgColor: '#102030', skyTint: 'rgba(0,0,0,0)' };
      ctx.fillStyle = planetDef.bgColor || '#14241c';
      ctx.fillRect(0, 0, cw, ch);

      const drawables = this._drawables;
      drawables.length = 0;
      this.world.renderTerrainAndCollectProps(ctx, cam, cw, ch, drawables, this.time);
      this._renderGroundEffects(ctx, cam, cw, ch);

      const halfW = cw * 0.5 - cam.x;
      const halfH = ch * 0.5 - cam.y;

      // Push flat tagged drawables with screen-bounds frustum culling (ZERO closures!)
      for (let i = 0; i < this.afterimages.length; i++) {
        const ai = this.afterimages[i];
        const sx = (ai.x - ai.y) * 32 + halfW;
        const sy = (ai.x + ai.y) * 16 - ai.z * 26 + halfH;
        if (sx < -90 || sx > cw + 90 || sy < -100 || sy > ch + 100) continue;
        drawables.push({ depth: ai.x + ai.y + ai.z * 0.99 - 0.04, kind: 2, ref: ai });
      }
      for (let i = 0; i < this.lootDrops.length; i++) {
        const d = this.lootDrops[i];
        const sx = (d.x - d.y) * 32 + halfW;
        const sy = (d.x + d.y) * 16 - d.groundZ * 26 + halfH;
        if (sx < -120 || sx > cw + 120 || sy < -120 || sy > ch + 300) continue;
        drawables.push({ depth: d.x + d.y + d.z * 0.99 + 0.04, kind: 3, ref: d });
      }
      for (let i = 0; i < this.pickups.length; i++) {
        const pk = this.pickups[i];
        const sx = (pk.x - pk.y) * 32 + halfW;
        const sy = (pk.x + pk.y) * 16 - pk.z * 26 + halfH;
        if (sx < -60 || sx > cw + 60 || sy < -60 || sy > ch + 60) continue;
        drawables.push({ depth: pk.x + pk.y + pk.z * 0.99 + 0.04, kind: 4, ref: pk });
      }

      drawables.push({ depth: this.player.x + this.player.y + this.player.z * 0.99 + 0.04, kind: 5, ref: this.player });

      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        const sx = (e.x - e.y) * 32 + halfW;
        const sy = (e.x + e.y) * 16 - e.z * 26 + halfH;
        if (sx < -120 || sx > cw + 120 || sy < -140 || sy > ch + 140) continue;
        drawables.push({ depth: e.x + e.y + e.z * 0.99 + 0.04, kind: 6, ref: e });
      }
      for (let i = 0; i < this.projectiles.length; i++) {
        const pr = this.projectiles[i];
        const sx = (pr.x - pr.y) * 32 + halfW;
        const sy = (pr.x + pr.y) * 16 - pr.z * 26 + halfH;
        if (sx < -80 || sx > cw + 80 || sy < -80 || sy > ch + 80) continue;
        drawables.push({ depth: pr.x + pr.y + pr.z * 0.99 + 0.14, kind: 7, ref: pr });
      }
      for (let i = 0; i < this.meteors.length; i++) {
        const m = this.meteors[i];
        if (m.delay > 0) continue;
        drawables.push({ depth: m.x + m.y + m.z * 0.99 + 4.04, kind: 8, ref: m });
      }

      drawables.sort((a, b) => a.depth - b.depth);

      const time = this.time;
      for (let i = 0; i < drawables.length; i++) {
        const item = drawables[i];
        const kind = item.kind;
        if (kind === 0) {
          ISO.drawBlock(ctx, item.sp, item.ix, item.iy, item.lz, cam, cw, ch);
        } else if (kind === 1) {
          this.world._drawProp(ctx, item.prop, item.ix, item.iy, item.baseH, cam, cw, ch, time);
        } else if (kind === 6) {
          Entities.drawEnemyModel(ctx, item.ref, cam, cw, ch, time);
        } else if (kind === 5) {
          ISO.drawVoxelHero(ctx, item.ref, cam, cw, ch, time);
        } else if (kind === 3) {
          this._drawLootDrop(ctx, item.ref, cam, cw, ch, time);
        } else if (kind === 7) {
          this._drawProjectile(ctx, item.ref, cam, cw, ch, time);
        } else if (kind === 4) {
          this._drawPickup(ctx, item.ref, cam, cw, ch, time);
        } else if (kind === 2) {
          this._drawAfterimage(ctx, item.ref, cam, cw, ch);
        } else if (kind === 8) {
          this._drawMeteor(ctx, item.ref, cam, cw, ch);
        }
      }

      this._renderOverlayVFX(ctx, cam, cw, ch);

      if (this.battleships && this.battleships.length > 0) {
        for (let i = 0; i < this.battleships.length; i++) {
          ISO.drawOrbitalBattleship(ctx, this.battleships[i], cam, cw, ch, time);
        }
      }

      if (this.gm.debugDraw) this._renderDebug(ctx, cam, cw, ch);
    }

    _drawAfterimage(c, ai, cam, cw, ch) {
      const pos = ISO.project(ai.x, ai.y, ai.z, cam, cw, ch);
      c.save();
      c.translate(pos.x | 0, pos.y | 0);
      if (ai.facingLeft) c.scale(-1, 1);
      c.globalAlpha = (ai.life / ai.maxLife) * 0.62;
      if (global.ASSETS && global.ASSETS.heroReady) {
        const tinted = global.ASSETS.getTintedCanvas('hero_fish', global.ASSETS.heroImg, ai.color);
        const drawH = 68;
        const drawW = Math.round((tinted.width / tinted.height) * drawH);
        c.drawImage(tinted, -drawW * 0.5, -drawH + 6, drawW, drawH);
      }
      c.restore();
    }

    _drawLootDrop(c, d, cam, cw, ch, time) {
      const floatZ = d.z + 0.16 + Math.sin(time * 4.5 + (d.phase || 0)) * 0.1;
      const pulse = 0.88 + Math.sin(time * 6 + (d.phase || 0)) * 0.12;
      const isHigh = d.rarity === 'orange' || d.rarity === 'red' || d.rarity === 'platinum';
      const isEpicPlus = isHigh || d.rarity === 'purple';

      // 1. Ground shadow & pulsing rarity beacon ring (fast pre-baked shadow)
      ISO.drawShadow(c, d.x, d.y, d.groundZ, isHigh ? 0.46 : 0.32, cam, cw, ch, 0.34);
      if (isEpicPlus) {
        ISO.drawGroundRing(
          c,
          d.x,
          d.y,
          d.groundZ,
          (d.rarity === 'platinum' ? 0.78 : isHigh ? 0.62 : 0.44) + Math.sin(time * 5 + (d.phase || 0)) * 0.05,
          cam,
          cw,
          ch,
          (d.rarity === 'platinum' ? '#fffbeb' : d.color) + 'dd',
          d.rarity === 'platinum' ? 2.6 : isHigh ? 2.2 : 1.6,
          null
        );
      }

      const basePos = ISO.project(d.x, d.y, d.groundZ + 0.05, cam, cw, ch);
      const itemPos = ISO.project(d.x, d.y, floatZ, cam, cw, ch);
      const bx = basePos.x | 0;
      const by = basePos.y | 0;

      // 2. Pre-baked Vertical Rarity Light Beam (ZERO per-frame gradient allocations!)
      const beamSp = this._beamSprites.get(d.rarity) || this._beamSprites.get('green');
      if (beamSp) {
        c.globalAlpha = pulse;
        c.drawImage(beamSp.canvas, (bx - beamSp.hw) | 0, (by - beamSp.h + 2) | 0);
        if (isEpicPlus) {
          const moteCount = d.rarity === 'platinum' ? 4 : d.rarity === 'red' ? 3 : 2;
          c.fillStyle = d.rarity === 'platinum' ? '#fef08a' : '#ffffff';
          for (let m = 0; m < moteCount; m++) {
            const frac = (time * 0.65 + (d.phase || 0) * 0.3 + m / moteCount) % 1;
            const my = by - frac * beamSp.bh * 0.9;
            const mx = bx + Math.sin(time * 5 + m * 2.1 + (d.phase || 0)) * (beamSp.hw * 0.55);
            const sz = (1 - frac) * (d.rarity === 'platinum' ? 4.8 : d.rarity === 'red' ? 4 : 3);
            c.globalAlpha = (1 - frac) * 0.9;
            c.fillRect(mx - sz * 0.5, my - sz * 0.5, sz, sz);
          }
        }
        c.globalAlpha = 1;
      }

      // 3. Pre-baked Loot Icon Badge + Outlined CJK Label (ZERO per-frame emoji/strokeText!)
      const badge = this._getLootBadgeSprite(d);
      const ix = itemPos.x | 0;
      const iy = (itemPos.y - 10) | 0;
      c.drawImage(badge.canvas, (ix - badge.cx) | 0, (iy - badge.cy) | 0);
    }

    _drawPickup(c, pk, cam, cw, ch, time) {
      const fz = pk.z + Math.sin(time * 6 + pk.x) * 0.08;
      ISO.drawShadow(c, pk.x, pk.y, pk.groundZ, 0.22, cam, cw, ch, 0.34);
      const pos = ISO.project(pk.x, pk.y, fz, cam, cw, ch);
      const col = pk.type === 'xp' ? '#a3e635' : pk.type === 'gold' ? '#34d399' : '#fb7185';
      c.fillStyle = col;
      c.fillRect(pos.x - 5, pos.y - 10, 10, 10);
      c.fillStyle = '#ffffff';
      c.fillRect(pos.x - 2, pos.y - 8, 3, 3);
    }

    _drawProjectile(c, pr, cam, cw, ch, time) {
      const pos = ISO.project(pr.x, pr.y, pr.z, cam, cw, ch);
      if (pr.kind === 'lotus') {
        const gz = this.world.getGroundZ(pr.x, pr.y);
        ISO.drawShadow(c, pr.x, pr.y, gz, 0.3, cam, cw, ch, 0.28);
        const bob = Math.sin(time * 16 + pr.spin) * 2.5;
        const pulse = (pr.scale || 1) * (0.96 + Math.sin(time * 18 + pr.spin) * 0.06);
        if (global.ASSETS && global.ASSETS.lotusReady) {
          const img = global.ASSETS.lotusImg;
          const drawW = Math.round(46 * pulse);
          const drawH = Math.round((img.height / img.width) * drawW);
          c.drawImage(img, (pos.x - drawW * 0.5) | 0, (pos.y + bob - drawH * 0.5) | 0, drawW, drawH);
        } else {
          c.fillStyle = '#fde047';
          c.beginPath();
          c.arc(pos.x, pos.y + bob, 12, 0, Math.PI * 2);
          c.fill();
        }
        return;
      }
      const tip = ISO.project(pr.x - pr.vx * 0.045, pr.y - pr.vy * 0.045, pr.z, cam, cw, ch);
      c.strokeStyle = pr.color;
      c.lineWidth = pr.kind === 'lance' ? 5.5 : pr.kind === 'wave' ? 7 : 4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(tip.x, tip.y);
      c.lineTo(pos.x, pos.y);
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(pos.x, pos.y, 4, 0, Math.PI * 2);
      c.fill();
    }

    _drawMeteor(c, m, cam, cw, ch) {
      const pos = ISO.project(m.x, m.y, m.z, cam, cw, ch);
      c.fillStyle = 'rgba(217, 70, 239, 0.35)';
      c.fillRect(pos.x - 21, pos.y - 21, 42, 42);
      c.fillStyle = '#a855f7';
      c.fillRect(pos.x - 16, pos.y - 16, 32, 32);
      c.fillStyle = '#f5d0fe';
      c.fillRect(pos.x - 9, pos.y - 9, 18, 18);
    }

    _renderGroundEffects(ctx, cam, cw, ch) {
      if (this.mouse.active && this.state === 'playing') {
        const mw = ISO.unproject(this.mouse.x, this.mouse.y, this.player.groundZ, cam, cw, ch);
        const gz = this.world.getGroundZ(mw.x, mw.y);
        ISO.drawGroundRing(ctx, mw.x, mw.y, gz, 0.36, cam, cw, ch, 'rgba(216, 180, 254, 0.72)', 1.8);
      }
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        const prog = 1 - h.timer / h.maxTimer;
        ISO.drawGroundRing(ctx, h.x, h.y, h.z, h.radius, cam, cw, ch, 'rgba(217, 70, 239, 0.9)', 2, 'rgba(168, 85, 247, 0.14)');
        ISO.drawGroundRing(ctx, h.x, h.y, h.z, h.radius * prog, cam, cw, ch, null, 0, 'rgba(244, 63, 94, 0.25)');
      }
      for (let i = 0; i < this.meteors.length; i++) {
        const m = this.meteors[i];
        ISO.drawGroundRing(ctx, m.x, m.y, m.groundZ, m.radius, cam, cw, ch, 'rgba(244, 63, 94, 0.9)', 2.2, 'rgba(244, 63, 94, 0.18)');
      }
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ISO.drawGroundRing(ctx, sw.x, sw.y, sw.z, sw.radius, cam, cw, ch, sw.color, 4, sw.color + '28');
        ctx.restore();
      }
    }

    _renderOverlayVFX(ctx, cam, cw, ch) {
      for (let i = 0; i < this.slashes.length; i++) {
        ISO.drawPurpleConstellationSlash(ctx, this.slashes[i], cam, cw, ch);
      }

      for (let i = 0; i < this.lightnings.length; i++) {
        const ln = this.lightnings[i];
        const a = ISO.project(ln.x1, ln.y1, ln.z1, cam, cw, ch);
        const b = ISO.project(ln.x2, ln.y2, ln.z2, cam, cw, ch);
        ctx.save();
        ctx.globalAlpha = ln.life / ln.maxLife;
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          ctx.lineTo(a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 16, a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 16);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        const pos = ISO.project(pt.x, pt.y, pt.z, cam, cw, ch);
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pos.x - pt.size * 0.5, pos.y - pt.size * 0.5, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      if (this.floatingTexts.length > 0) {
        ctx.textAlign = 'center';
        let lastSize = -1;
        for (let i = 0; i < this.floatingTexts.length; i++) {
          const ft = this.floatingTexts[i];
          const pos = ISO.project(ft.x, ft.y, ft.z, cam, cw, ch);
          const px = pos.x | 0;
          const py = pos.y | 0;
          ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
          if (ft.size !== lastSize) {
            ctx.font = `900 ${ft.size}px "Segoe UI", "Microsoft YaHei", sans-serif`;
            lastSize = ft.size;
          }
          ctx.fillStyle = 'rgba(0,0,0,0.85)';
          ctx.fillText(ft.text, px + 1, py + 1);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, px, py);
        }
        ctx.globalAlpha = 1;
      }
    }

    _renderDebug(ctx, cam, cw, ch) {
      ISO.drawGroundRing(ctx, this.player.x, this.player.y, this.player.groundZ, this.player.radius, cam, cw, ch, '#22c55e', 1.8);
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        ISO.drawGroundRing(ctx, e.x, e.y, e.groundZ, e.radius, cam, cw, ch, '#f43f5e', 1.5);
      }
      const pPos = ISO.project(this.player.x, this.player.y, this.player.z + 2.4, cam, cw, ch);
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(
        `X:${this.player.x.toFixed(1)} Y:${this.player.y.toFixed(1)} Z:${this.player.z.toFixed(2)} ${this.player.onGround ? 'GROUND' : 'AIR'}`,
        pPos.x,
        pPos.y
      );
    }

    startLoop() {
      let last = performance.now();
      const frame = (now) => {
        const dt = (now - last) / 1000;
        last = now;
        this.update(dt);
        this.render();
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }

  global.Game = Game;
})(window);
