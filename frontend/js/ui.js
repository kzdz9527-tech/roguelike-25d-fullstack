(function (global) {
  const SKILL_SVGS = {
    blink: '<svg viewBox="0 0 24 24" fill="none"><path d="M5 17L12 10M12 10L19 3M19 3H13.5M19 3V8.5M4 11L9 6M15 18L20 13" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    haste: '<svg viewBox="0 0 24 24" fill="none"><path d="M3 8H15C17.2 8 18.8 6.6 18.8 4.8C18.8 3.2 17.4 2 15.6 2.2M3 13H18.5C20.4 13 21.6 14.3 21.6 16C21.6 17.7 20.3 19 18.4 19M3 18H12.5" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/></svg>',
    nova: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="7.5" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="3 2.5"/><path d="M12 3V7M12 17V21M3 12H7M17 12H21M5.6 5.6L8.5 8.5M15.5 15.5L18.4 18.4M18.4 5.6L15.5 8.5M8.5 15.5L5.6 18.4" stroke="#f5d0fe" stroke-width="1.8" stroke-linecap="round"/></svg>',
    lance: '<svg viewBox="0 0 24 24" fill="none"><path d="M13 2L4 14H11.5L10.5 22L20 10H12.5L13 2Z" stroke="#fde047" stroke-width="1.8" fill="#fde047" fill-opacity="0.2" stroke-linejoin="round"/></svg>',
    meteor: '<svg viewBox="0 0 24 24" fill="none"><circle cx="9.5" cy="14.5" r="5" stroke="#fb7185" stroke-width="1.8" fill="#f43f5e" fill-opacity="0.25"/><path d="M13 11L20.5 3.5M10.5 7.5L16.5 2.5M16.5 13.5L21.5 8.5" stroke="#fb923c" stroke-width="1.9" stroke-linecap="round"/></svg>'
  };

  const SLOT_SVGS = {
    weapon: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><path d="M3 13L12.5 3.5M9.5 3.5H12.5V6.5M3.5 9.5L6.5 12.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    helmet: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><path d="M3 9.5C3 5.8 5.2 3.2 8 3.2C10.8 3.2 13 5.8 13 9.5V12.5H10.2V10H5.8V12.5H3V9.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    armor: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><path d="M8 2L13 4.2V8.2C13 11.2 10.8 13.2 8 14.2C5.2 13.2 3 11.2 3 8.2V4.2L8 2Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>',
    boots: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><path d="M5 3V9.5L3 11.2V13H13V10.8L9.5 9.5V3H5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    ring: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="9.2" r="4.2" stroke="currentColor" stroke-width="1.4"/><path d="M6.2 4.6L8 2.5L9.8 4.6" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    amulet: '<svg class="slot-svg" viewBox="0 0 16 16" fill="none"><path d="M4.2 3C5 5.5 6.3 6.8 8 6.8C9.7 6.8 11 5.5 11.8 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M8 6.8L10.8 10.2L8 13.8L5.2 10.2L8 6.8Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>'
  };

  const ITEM_FEED_SVG = '<svg viewBox="0 0 16 16" fill="none"><path d="M8 2L13 5V11L8 14L3 11V5L8 2Z" stroke="currentColor" stroke-width="1.35" fill="currentColor" fill-opacity="0.18"/><path d="M8 2V14M3 5L8 8L13 5" stroke="currentColor" stroke-width="1.1"/></svg>';
  const PAUSE_SVG = '<svg class="btn-svg" viewBox="0 0 18 18" fill="none"><rect x="4.5" y="3.5" width="3.2" height="11" rx="1" fill="currentColor"/><rect x="10.3" y="3.5" width="3.2" height="11" rx="1" fill="currentColor"/></svg>';
  const PLAY_SVG = '<svg class="btn-svg" viewBox="0 0 18 18" fill="none"><path d="M5.2 3.8L14.2 9L5.2 14.2V3.8Z" fill="currentColor"/></svg>';
  const SOUND_ON_SVG = '<svg class="btn-svg" viewBox="0 0 18 18" fill="none"><path d="M3 7.2H6L9.8 4V14L6 10.8H3V7.2Z" stroke="currentColor" stroke-width="1.4" fill="currentColor" fill-opacity="0.18" stroke-linejoin="round"/><path d="M12.4 6.6C13.3 7.4 13.8 8.1 13.8 9C13.8 9.9 13.3 10.6 12.4 11.4M14.4 4.8C15.7 6 16.3 7.4 16.3 9C16.3 10.6 15.7 12 14.4 13.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>';
  const SOUND_OFF_SVG = '<svg class="btn-svg" viewBox="0 0 18 18" fill="none"><path d="M3 7.2H6L9.8 4V14L6 10.8H3V7.2Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 6.8L16 11.2M16 6.8L12 11.2" stroke="#fb7185" stroke-width="1.5" stroke-linecap="round"/></svg>';

  class UIController {
    constructor(game) {
      this.game = game;
      this.gmOpen = false;
      this.bagOpen = false;
      this.helpOpen = false;
      this.bagFilter = 'all';
      this._lastBagHash = '';
      this._lastGearSkillsKey = '';
      this.skillSlots = {};
      this.gearSkillSlots = {};
      this._lastHudSync = 0;
      this._lastMinimapSync = 0;
      this._lastMmX = -99999;
      this._lastMmY = -99999;
      this._lastBuffsHtml = '';
      this._hudCache = {};
      this._warping = false;
      this._lbOpen = false;
      this._canvasAnimTimer = 0;

      this._cacheElements();
      this._initGalaxyScene();
      this._buildSkillBar();
      this._bindEvents();
      this._enableGMDrag();
      this.syncAll();
      this.refreshLeaderboard();
    }

    _cacheElements() {
      this.elLevel = document.getElementById('hud-level');
      this.elBiome = document.getElementById('hud-biome');
      this.elHpText = document.getElementById('hud-hp-text');
      this.elHpBar = document.getElementById('hud-hp-bar');
      this.elXpText = document.getElementById('hud-xp-text');
      this.elXpBar = document.getElementById('hud-xp-bar');
      this.elGold = document.getElementById('hud-gold');
      this.elKills = document.getElementById('hud-kills');
      this.elAtk = document.getElementById('hud-atk');
      this.elSpd = document.getElementById('hud-spd');
      this.elBuffs = document.getElementById('active-buffs');
      this.elLootFeed = document.getElementById('loot-feed');

      this.elWaveBanner = document.getElementById('wave-banner');
      this.elBossWrap = document.getElementById('boss-bar-wrap');
      this.elBossName = document.getElementById('boss-name');
      this.elBossBar = document.getElementById('boss-hp-bar');
      this.elToasts = document.getElementById('toast-container');

      this.elMinimapCanvas = document.getElementById('minimap-canvas');
      this.minimapCtx = this.elMinimapCanvas.getContext('2d');
      this.elMinimapCoords = document.getElementById('minimap-coords');

      this.elSkillBar = document.getElementById('skill-bar');
      this.elGearSkillStrip = document.getElementById('gear-skill-strip');
      this.elGearSkillBar = document.getElementById('gear-skill-bar');
      this.elAutoCastBtn = document.getElementById('btn-autocast-toggle');
      this.elAutoCastLabel = document.getElementById('autocast-label');
      this.elBagSetsPanel = document.getElementById('bag-sets-panel');
      this.elGmDiffGrid = document.getElementById('gm-difficulty-grid');
      this.elGmDiffInfo = document.getElementById('gm-diff-info');
      this.elGmPanel = document.getElementById('gm-panel');
      this.elGmToggleBtn = document.getElementById('btn-gm-toggle');
      this.elGmFps = document.getElementById('gm-fps');
      this.elPauseBtn = document.getElementById('btn-pause');
      this.elMuteBtn = document.getElementById('btn-mute');
      this.elPlanetMapBtn = document.getElementById('btn-planet-map');
      this.elBagToggleBtn = document.getElementById('btn-bag-toggle');
      this.elBagBadge = document.getElementById('bag-badge');
      this.elBagModal = document.getElementById('bag-modal');
      this.elBagPowerBadge = document.getElementById('bag-power-badge');
      this.elBagCapBadge = document.getElementById('bag-cap-badge');
      this.elBagHeroPower = document.getElementById('bag-hero-power');
      this.elEquipSlotsGrid = document.getElementById('equip-slots-grid');
      this.elBagStatsSummary = document.getElementById('bag-stats-summary');
      this.elBagInventoryGrid = document.getElementById('bag-inventory-grid');
      this.elConnBadge = document.getElementById('conn-badge');
      this.elHudFps = document.getElementById('hud-fps-badge');
      this.elHelpBtn = document.getElementById('btn-help-toggle');
      this.elControlsPopover = document.getElementById('controls-popover');
      this.elPauseModal = document.getElementById('pause-modal');
      this.elPauseMeta = document.getElementById('pause-meta');
      this.elCanvas = document.getElementById('game-canvas');

      this.elStartModal = document.getElementById('start-modal');
      this.elGalaxyStage = document.getElementById('galaxy-stage');
      this.elGalaxyLbBtn = document.getElementById('btn-galaxy-lb');
      this.elGalaxyLbClose = document.getElementById('btn-galaxy-lb-close');
      this.elLeaderboardPopover = document.getElementById('leaderboard-popover');
      this.elGameOverModal = document.getElementById('gameover-modal');
      this.elGameOverStats = document.getElementById('gameover-stats');
      this.elLeaderboardList = document.getElementById('leaderboard-list');
      this.elGameOverLeaderboard = document.getElementById('gameover-leaderboard');
      this.elPlayerNameInput = document.getElementById('player-name-input');
    }

    onConfigLoaded() {
      if (global.GalaxyScene) {
        global.GalaxyScene.setPlanets(this._getOrderedPlanets());
      }
      this._buildSkillBar();
      this.syncAll();
    }

    _getOrderedPlanets() {
      const order = ['ice', 'lava', 'jungle', 'desert', 'ocean'];
      const list = Array.isArray(GAME_DATA.PLANETS) ? GAME_DATA.PLANETS : [];
      const byId = new Map(list.map((p) => [p.id, p]));
      const ordered = [];
      for (const id of order) {
        if (byId.has(id)) ordered.push(byId.get(id));
      }
      for (const p of list) {
        if (!order.includes(p.id)) ordered.push(p);
      }
      return ordered;
    }

    _initGalaxyScene() {
      if (!global.GalaxyScene) return;
      global.GalaxyScene.setPlanets(this._getOrderedPlanets());
      global.GalaxyScene.onSelectPlanet((planetId) => this.enterPlanetWithAnimation(planetId));
      if (this.elStartModal && !this.elStartModal.classList.contains('hidden')) {
        global.GalaxyScene.start();
      }
    }

    toggleLeaderboardPopover(force) {
      if (!this.elLeaderboardPopover) return;
      this._lbOpen = typeof force === 'boolean' ? force : !this._lbOpen;
      this.elLeaderboardPopover.classList.toggle('hidden', !this._lbOpen);
      if (this.elGalaxyLbBtn) {
        this.elGalaxyLbBtn.classList.toggle('active', this._lbOpen);
        this.elGalaxyLbBtn.setAttribute('aria-expanded', String(this._lbOpen));
      }
      if (this._lbOpen) {
        this.refreshLeaderboard();
      }
    }

    enterPlanetWithAnimation(planetId) {
      if (this._warping) return;
      this._warping = true;
      this.toggleLeaderboardPopover(false);

      if (this._canvasAnimTimer) {
        clearTimeout(this._canvasAnimTimer);
        this._canvasAnimTimer = 0;
      }

      if (this.elGalaxyStage) {
        this.elGalaxyStage.classList.add('transitioning');
      }

      if (!global.GalaxyScene) {
        this._warping = false;
        if (this.elGalaxyStage) this.elGalaxyStage.classList.remove('transitioning');
        this.game.startNewRun(planetId);
        return;
      }

      global.GalaxyScene.triggerTransition(
        planetId,
        (pid) => {
          this.game.startNewRun(pid);
        },
        () => {
          if (this.elCanvas) {
            this.elCanvas.classList.remove('canvas-warp-enter');
            void this.elCanvas.offsetWidth;
            this.elCanvas.classList.add('canvas-warp-enter');
            this._canvasAnimTimer = setTimeout(() => {
              if (this.elCanvas) this.elCanvas.classList.remove('canvas-warp-enter');
              this._canvasAnimTimer = 0;
            }, 460);
          }

          if (this.elStartModal) this.elStartModal.classList.add('hidden');
          if (this.elGalaxyStage) this.elGalaxyStage.classList.remove('transitioning');
          global.GalaxyScene.stop();
          this._warping = false;
        }
      );
    }

    applyProfile(profile) {
      if (this.elPlayerNameInput && profile.playerName) {
        this.elPlayerNameInput.value = profile.playerName;
      }
      if (typeof profile.muted === 'boolean' && profile.muted !== SFX.muted) {
        this.toggleMute();
      }
    }

    _cleanLabel(str) {
      return String(str || '')
        .replace(/^[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F\s]+/gu, '')
        .trim() || String(str || '');
    }

    _formatDuration(sec) {
      const s = Math.max(0, Math.floor(sec || 0));
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      return `${mm}:${ss}`;
    }

    updateConnectionBadge(status) {
      if (!this.elConnBadge) return;
      this.elConnBadge.className = `conn-dot ${status}`;
      this.elConnBadge.title =
        status === 'connected' ? '联机后端已连接' : status === 'connecting' ? '正在连接后端...' : '后端断开，自动重连中';
    }

    async refreshLeaderboard() {
      try {
        const data = await this.game.network.fetchRuns(8);
        const runs = data.runs || [];
        const html = runs.length
          ? runs
              .map(
                (r, idx) =>
                  `<div class="lb-row">
                    <span class="lb-rank${idx < 3 ? ' lb-rank-' + (idx + 1) : ''}">#${idx + 1}</span>
                    <span class="lb-name">${this._esc(r.playerName)}</span>
                    <span class="lb-meta">Lv.${r.level} · ${r.kills}击杀 · ${this._esc(this._cleanLabel(r.difficultyName))}</span>
                    <span class="lb-score">${r.score} 分</span>
                  </div>`
              )
              .join('')
          : '<div class="lb-empty">暂无战绩，开启你的第一局冒险吧</div>';
        if (this.elLeaderboardList) this.elLeaderboardList.innerHTML = html;
        if (this.elGameOverLeaderboard) this.elGameOverLeaderboard.innerHTML = html;
      } catch {
        // Ignore if backend not ready yet
      }
    }

    _esc(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    _buildSkillBar() {
      this.elSkillBar.innerHTML = '';

      const lmbSlot = document.createElement('div');
      lmbSlot.className = 'skill-slot lotus-slot ready';
      lmbSlot.title = '[鼠标左键 / J] 发射 1 朵金莲';
      lmbSlot.innerHTML = `
        <span class="skill-key">左键</span>
        <span class="skill-lv">×1</span>
        <img class="skill-icon-img" src="assets/lotus.png" alt="金莲" />
        <div class="skill-name">金莲单射</div>
      `;
      lmbSlot.addEventListener('click', () => {
        if (this.game.state === 'playing') this.game._performLotusSingleShot();
      });
      this.elSkillBar.appendChild(lmbSlot);

      const rmbSlot = document.createElement('div');
      rmbSlot.className = 'skill-slot lotus-slot ready';
      rmbSlot.title = '[鼠标右键 / K] 扇形齐射多朵金莲 + 紫色星轨';
      rmbSlot.innerHTML = `
        <span class="skill-key">右键</span>
        <span class="skill-lv" id="fan-count-badge">×5</span>
        <img class="skill-icon-img" src="assets/lotus.png" alt="扇形金莲" />
        <div class="skill-name">扇形莲雨</div>
        <div class="skill-cd-overlay"></div>
        <div class="skill-cd-text hidden"></div>
      `;
      rmbSlot.addEventListener('click', () => {
        if (this.game.state === 'playing' && (this.game.gm.noCooldown || (this.game.player && this.game.player.fanTimer <= 0))) {
          this.game._performLotusFanAttack();
        }
      });
      this.elSkillBar.appendChild(rmbSlot);
      this.fanSlot = {
        root: rmbSlot,
        badge: rmbSlot.querySelector('#fan-count-badge'),
        overlay: rmbSlot.querySelector('.skill-cd-overlay'),
        cdText: rmbSlot.querySelector('.skill-cd-text')
      };

      const divider = document.createElement('div');
      divider.className = 'skill-divider';
      this.elSkillBar.appendChild(divider);

      (GAME_DATA.SKILLS || []).forEach((sk) => {
        const slot = document.createElement('div');
        slot.className = `skill-slot ready${sk.isUltimate ? ' ult-slot' : ''}`;
        slot.title = `[${sk.key}${sk.altKey ? '/' + sk.altKey : ''}] ${sk.name}：${sk.desc}`;
        const iconHtml = sk.imgIcon
          ? `<img class="skill-icon-img ult-icon-img" src="${sk.imgIcon}" alt="${sk.name}" />`
          : `<div class="skill-svg-wrap">${SKILL_SVGS[sk.id] || sk.icon}</div>`;
        slot.innerHTML = `
          <span class="skill-key">${sk.altKey || sk.key}</span>
          <span class="skill-lv">Lv.1</span>
          ${iconHtml}
          <div class="skill-name">${sk.name}</div>
          <div class="skill-cd-overlay"></div>
          <div class="skill-cd-text hidden"></div>
        `;
        slot.addEventListener('click', () => this.game.castSkill(sk.id));
        this.elSkillBar.appendChild(slot);
        this.skillSlots[sk.id] = {
          root: slot,
          lv: slot.querySelector('.skill-lv'),
          overlay: slot.querySelector('.skill-cd-overlay'),
          cdText: slot.querySelector('.skill-cd-text')
        };
      });

      this._buildDifficultyButtons();
    }

    _buildDifficultyButtons() {
      if (!this.elGmDiffGrid) return;
      this.elGmDiffGrid.innerHTML = '';
      this.diffButtons = {};
      (GAME_DATA.DIFFICULTIES || []).forEach((d) => {
        const btn = document.createElement('button');
        btn.className = 'gm-diff-btn';
        btn.textContent = d.name;
        btn.title = d.desc;
        btn.addEventListener('click', () => this.game.setDifficulty(d.id));
        this.elGmDiffGrid.appendChild(btn);
        this.diffButtons[d.id] = btn;
      });
    }

    _bindEvents() {
      const btnStart = document.getElementById('btn-start-game');
      if (btnStart) btnStart.addEventListener('click', () => this.enterPlanetWithAnimation(this.game.planetId || 'ice'));

      const btnRestart = document.getElementById('btn-restart-game');
      if (btnRestart) btnRestart.addEventListener('click', () => this.game.startNewRun(this.game.planetId || 'ice'));

      const btnGameOverPlanets = document.getElementById('btn-gameover-planets');
      if (btnGameOverPlanets) btnGameOverPlanets.addEventListener('click', () => this.game.returnToPlanetSelect());

      if (this.elPlanetMapBtn) {
        this.elPlanetMapBtn.addEventListener('click', () => this.game.returnToPlanetSelect());
      }

      if (this.elGalaxyLbBtn) {
        this.elGalaxyLbBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleLeaderboardPopover();
        });
      }
      if (this.elGalaxyLbClose) {
        this.elGalaxyLbClose.addEventListener('click', () => this.toggleLeaderboardPopover(false));
      }
      document.addEventListener('click', (e) => {
        if (this._lbOpen && this.elLeaderboardPopover) {
          if (
            !this.elLeaderboardPopover.contains(e.target) &&
            (!this.elGalaxyLbBtn || !this.elGalaxyLbBtn.contains(e.target))
          ) {
            this.toggleLeaderboardPopover(false);
          }
        }
        if (this.helpOpen && this.elControlsPopover) {
          if (
            !this.elControlsPopover.contains(e.target) &&
            (!this.elHelpBtn || !this.elHelpBtn.contains(e.target))
          ) {
            this.toggleHelp(false);
          }
        }
      });

      if (this.elHelpBtn) {
        this.elHelpBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleHelp();
        });
      }
      const btnHelpClose = document.getElementById('btn-help-close');
      if (btnHelpClose) btnHelpClose.addEventListener('click', () => this.toggleHelp(false));

      const btnPauseResume = document.getElementById('btn-pause-resume');
      if (btnPauseResume) btnPauseResume.addEventListener('click', () => this.game.togglePause());
      const btnPauseBag = document.getElementById('btn-pause-bag');
      if (btnPauseBag) btnPauseBag.addEventListener('click', () => this.toggleBag(true));
      const btnPausePlanets = document.getElementById('btn-pause-planets');
      if (btnPausePlanets) btnPausePlanets.addEventListener('click', () => this.game.returnToPlanetSelect());
      const btnPauseRestart = document.getElementById('btn-pause-restart');
      if (btnPauseRestart) btnPauseRestart.addEventListener('click', () => this.game.startNewRun(this.game.planetId || 'ice'));

      this.elGmToggleBtn.addEventListener('click', () => this.toggleGM());
      if (this.elAutoCastBtn) {
        this.elAutoCastBtn.addEventListener('click', () => this.game.toggleAutoCastGearSkills());
      }
      document.getElementById('btn-gm-close').addEventListener('click', () => this.toggleGM(false));
      if (this.elBagToggleBtn) this.elBagToggleBtn.addEventListener('click', () => this.toggleBag());
      const btnBagClose = document.getElementById('btn-bag-close');
      if (btnBagClose) btnBagClose.addEventListener('click', () => this.toggleBag(false));
      const btnAutoEquip = document.getElementById('btn-auto-equip');
      if (btnAutoEquip) btnAutoEquip.addEventListener('click', () => this.game.autoEquipBest());
      const btnSalvageLow = document.getElementById('btn-salvage-low');
      if (btnSalvageLow) btnSalvageLow.addEventListener('click', () => this.game.salvageLowRarity());
      document.querySelectorAll('.bag-filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.bagFilter = btn.getAttribute('data-bag-filter') || 'all';
          document.querySelectorAll('.bag-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
          this._lastBagHash = '';
          this.renderBagModal(true);
        });
      });
      if (this.elBagModal) {
        this.elBagModal.addEventListener('click', (e) => {
          if (e.target === this.elBagModal) this.toggleBag(false);
        });
      }
      this.elPauseBtn.addEventListener('click', () => this.game.togglePause());
      this.elMuteBtn.addEventListener('click', () => this.toggleMute());

      const bindToggle = (id, key, label) => {
        const el = document.getElementById(id);
        el.addEventListener('change', () => {
          this.game.setGMFlag(key, el.checked);
          this.toast(`🛠️ ${label}：${el.checked ? '开启' : '关闭'}`);
          this.syncHUD();
        });
      };

      bindToggle('gm-god', 'godMode', '无敌模式');
      bindToggle('gm-nocd', 'noCooldown', '技能无CD');
      bindToggle('gm-onehit', 'oneHitKill', '一击必杀');
      bindToggle('gm-magnet', 'fullMagnet', '全图吸取');
      bindToggle('gm-freeze', 'freezeEnemies', '冻结怪物');
      bindToggle('gm-infjump', 'infiniteJump', '无限连跳');
      bindToggle('gm-debug', 'debugDraw', '坐标网格');

      const bindSlider = (sliderId, valId, key) => {
        const slider = document.getElementById(sliderId);
        const valEl = document.getElementById(valId);
        slider.addEventListener('input', () => {
          const v = parseFloat(slider.value);
          this.game.setGMFlag(key, v);
          valEl.textContent = `${v.toFixed(key === 'timeScale' || key === 'attackSpeedMult' ? 2 : 1)}x`;
          this.syncHUD();
        });
      };

      bindSlider('gm-slider-spd', 'gm-val-spd', 'speedMult');
      bindSlider('gm-slider-dmg', 'gm-val-dmg', 'damageMult');
      bindSlider('gm-slider-aspd', 'gm-val-aspd', 'attackSpeedMult');
      bindSlider('gm-slider-time', 'gm-val-time', 'timeScale');

      document.querySelectorAll('.gm-action-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.game.gmAction(btn.getAttribute('data-gm')));
      });
    }

    _enableGMDrag() {
      const handle = document.getElementById('gm-drag-handle');
      const panel = this.elGmPanel;
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origLeft = 0;
      let origTop = 0;

      handle.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        dragging = true;
        const rect = panel.getBoundingClientRect();
        panel.style.right = 'auto';
        panel.style.left = `${rect.left}px`;
        panel.style.top = `${rect.top}px`;
        startX = e.clientX;
        startY = e.clientY;
        origLeft = rect.left;
        origTop = rect.top;
      });

      window.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const nx = Math.max(8, Math.min(window.innerWidth - panel.offsetWidth - 8, origLeft + (e.clientX - startX)));
        const ny = Math.max(8, Math.min(window.innerHeight - 60, origTop + (e.clientY - startY)));
        panel.style.left = `${nx}px`;
        panel.style.top = `${ny}px`;
      });

      window.addEventListener('mouseup', () => {
        dragging = false;
      });
    }

    toggleGM(force) {
      this.gmOpen = typeof force === 'boolean' ? force : !this.gmOpen;
      this.elGmPanel.classList.toggle('hidden', !this.gmOpen);
      this.elGmToggleBtn.classList.toggle('active', this.gmOpen);
    }

    toggleHelp(force) {
      this.helpOpen = typeof force === 'boolean' ? force : !this.helpOpen;
      if (this.elControlsPopover) this.elControlsPopover.classList.toggle('hidden', !this.helpOpen);
      if (this.elHelpBtn) this.elHelpBtn.classList.toggle('active', this.helpOpen);
    }

    toggleMute() {
      const muted = SFX.toggleMute();
      this.elMuteBtn.innerHTML = muted ? SOUND_OFF_SVG : SOUND_ON_SVG;
      this.elMuteBtn.title = muted ? '取消静音 (M)' : '静音 (M)';
      this.game.network.saveProfile({ muted }).catch(() => {});
    }

    updatePauseButton() {
      const paused = this.game.state === 'paused';
      this.elPauseBtn.innerHTML = paused ? PLAY_SVG : PAUSE_SVG;
      this.elPauseBtn.title = paused ? '继续战斗 (P / Esc)' : '暂停战斗 (P / Esc)';
      this.elPauseBtn.classList.toggle('active', paused);
      if (this.elPauseModal) {
        this.elPauseModal.classList.toggle('hidden', !paused);
        if (paused && this.elPauseMeta) {
          const bInfo = (GAME_DATA.BIOMES && GAME_DATA.BIOMES[this.game.planetId]) || { name: '冰雪星球' };
          this.elPauseMeta.textContent = `${this._cleanLabel(bInfo.name)} · 已存活 ${this._formatDuration(this.game.time)}`;
        }
      }
    }

    pulseSkillSlot(skillId) {
      const slot = this.skillSlots[skillId];
      if (!slot) return;
      slot.root.classList.add('casting');
      setTimeout(() => slot.root.classList.remove('casting'), 140);
    }

    pulseGearSkillSlot(skillId) {
      const slot = this.gearSkillSlots[skillId];
      if (!slot) return;
      slot.root.classList.add('casting');
      setTimeout(() => slot.root.classList.remove('casting'), 180);
    }

    _syncGearSkillBar(p) {
      if (!this.elGearSkillStrip || !this.elGearSkillBar) return;
      const skills = Array.isArray(p.activeGearSkills) ? p.activeGearSkills : [];
      if (skills.length === 0) {
        if (this._hudCache.gearStripVis !== false) {
          this._hudCache.gearStripVis = false;
          this.elGearSkillStrip.classList.add('hidden');
        }
        return;
      }

      if (this._hudCache.gearStripVis !== true) {
        this._hudCache.gearStripVis = true;
        this.elGearSkillStrip.classList.remove('hidden');
      }

      const autoOn = p.autoCastGearSkills !== false;
      if (this._hudCache.autoCastOn !== autoOn && this.elAutoCastBtn) {
        this._hudCache.autoCastOn = autoOn;
        this.elAutoCastBtn.classList.toggle('on', autoOn);
        this.elAutoCastBtn.classList.toggle('off', !autoOn);
        if (this.elAutoCastLabel) this.elAutoCastLabel.textContent = autoOn ? '自动施法: 开' : '自动施法: 关';
      }

      const key = skills.map((s) => `${s.id}:${s.tier}`).join('|');
      if (key !== this._lastGearSkillsKey) {
        this._lastGearSkillsKey = key;
        this.elGearSkillBar.innerHTML = '';
        this.gearSkillSlots = {};
        const tagMap = { red: '红装技', platinum: '白金技', set4: '4件套技', set6: '6件终极' };
        for (let i = 0; i < skills.length; i++) {
          const sk = skills[i];
          const el = document.createElement('div');
          el.className = `gear-skill-slot tier-${sk.tier || 'red'}`;
          el.title = `${sk.name}（CD ${sk.cd}s · ${sk.sourceName || ''}）\n${sk.desc || ''}\n点击可手动释放`;
          el.innerHTML = `
            <span class="gear-sk-tag">${tagMap[sk.tier] || '特效技'}</span>
            <span class="gear-sk-name">${this._esc(sk.name)}</span>
            <div class="gear-sk-cd-overlay"></div>
            <div class="gear-sk-cd-text hidden"></div>
          `;
          el.addEventListener('click', () => this.game.castGearSkill(sk.id));
          this.elGearSkillBar.appendChild(el);
          this.gearSkillSlots[sk.id] = {
            root: el,
            overlay: el.querySelector('.gear-sk-cd-overlay'),
            cdText: el.querySelector('.gear-sk-cd-text'),
            maxCd: Math.max(1, sk.cd || 5)
          };
        }
      }

      const cds = p.gearSkillCooldowns || {};
      for (let i = 0; i < skills.length; i++) {
        const sk = skills[i];
        const slot = this.gearSkillSlots[sk.id];
        if (!slot) continue;
        const cd = cds[sk.id] || 0;
        const maxCd = Math.max(0.5, slot.maxCd * (p.cdrMult || 1));
        if (cd > 0.05) {
          this._setStyle(slot.overlay, 'height', `gskH_${sk.id}`, `${Math.min(100, Math.round((cd / maxCd) * 100))}%`);
          this._setText(slot.cdText, `gskCd_${sk.id}`, cd >= 1 ? String(Math.ceil(cd)) : cd.toFixed(1));
          if (this._hudCache[`gskR_${sk.id}`] !== false) {
            this._hudCache[`gskR_${sk.id}`] = false;
            slot.cdText.classList.remove('hidden');
          }
        } else {
          this._setStyle(slot.overlay, 'height', `gskH_${sk.id}`, '0%');
          if (this._hudCache[`gskR_${sk.id}`] !== true) {
            this._hudCache[`gskR_${sk.id}`] = true;
            slot.cdText.classList.add('hidden');
          }
        }
      }
    }

    syncGMSliders() {
      const g = this.game.gm;
      document.getElementById('gm-slider-spd').value = g.speedMult;
      document.getElementById('gm-val-spd').textContent = `${g.speedMult.toFixed(1)}x`;
      document.getElementById('gm-slider-dmg').value = g.damageMult;
      document.getElementById('gm-val-dmg').textContent = `${g.damageMult.toFixed(1)}x`;
      document.getElementById('gm-slider-aspd').value = g.attackSpeedMult;
      document.getElementById('gm-val-aspd').textContent = `${g.attackSpeedMult.toFixed(2)}x`;
      document.getElementById('gm-slider-time').value = g.timeScale;
      document.getElementById('gm-val-time').textContent = `${g.timeScale.toFixed(2)}x`;
    }

    syncAll() {
      this.syncGMSliders();
      this.syncDifficultyUI();
      this.syncHUD(true);
      this.updatePauseButton();
    }

    syncDifficultyUI() {
      const diff = this.game.getDifficulty();
      if (this.diffButtons) {
        for (const [id, btn] of Object.entries(this.diffButtons)) {
          btn.classList.toggle('active', id === diff.id);
        }
      }
      if (this.elGmDiffInfo) {
        this.elGmDiffInfo.textContent =
          `${diff.desc} ｜ 同屏上限 ${diff.maxEnemies} ｜ 血量 ${diff.hpMult}x ｜ 伤害 ${diff.dmgMult}x ｜ 移速 ${diff.speedMult}x`;
      }
    }

    _setText(el, key, val) {
      if (!el) return;
      if (this._hudCache[key] === val) return;
      this._hudCache[key] = val;
      el.textContent = val;
    }

    _setStyle(el, prop, key, val) {
      if (!el) return;
      if (this._hudCache[key] === val) return;
      this._hudCache[key] = val;
      el.style[prop] = val;
    }

    syncHUD(force = false) {
      const g = this.game;
      const p = g.player;
      if (!p || !g.world) return;

      const now = performance.now();
      if (!force && now - this._lastHudSync < 100) return;
      this._lastHudSync = now;

      const ix = Math.floor(p.x);
      const iy = Math.floor(p.y);
      const biomeId = g.world.getBiomeAt(ix, iy);
      const biomeInfo =
        (GAME_DATA.BIOMES && (GAME_DATA.BIOMES[biomeId] || GAME_DATA.BIOMES[g.planetId])) ||
        { name: '❄️ 冰雪星球' };
      const biomeName = this._cleanLabel(biomeInfo.name);

      this._setText(this.elLevel, 'lv', `Lv.${p.level}`);
      this._setText(this.elBiome, 'biome', `${biomeName} · 海拔 ${Math.round(p.z)}m`);
      this._setText(this.elMinimapCoords, 'coords', `${ix}, ${iy} · H${Math.round(p.z)}`);

      this._setText(this.elHpText, 'hpTxt', `${Math.ceil(p.hp)} / ${p.maxHp}`);
      this._setStyle(this.elHpBar, 'width', 'hpW', `${Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)))}%`);

      const eqMap = p.equipment || {};
      let equippedCount = 0;
      for (const k in eqMap) {
        if (eqMap[k]) equippedCount++;
      }
      const invCount = Array.isArray(p.inventory) ? p.inventory.length : 0;
      const power = p.gearPower || 0;
      this._setText(this.elXpText, 'xpTxt', `战力 ${power} · 已穿 ${equippedCount}/6`);
      this._setStyle(this.elXpBar, 'width', 'xpW', `${Math.min(100, Math.round((equippedCount / 6) * 100))}%`);
      this._setText(this.elBagBadge, 'bagCnt', String(invCount));

      this._setText(this.elGold, 'gold', String(p.gold));
      this._setText(this.elKills, 'kills', String(p.kills));
      const furyMult = p.furyTimer > 0 ? (p.furyAtkMult || 1.4) : 1;
      this._setText(this.elAtk, 'atk', g.gm.oneHitKill ? '∞' : String(Math.round(p.baseDamage * furyMult * g.gm.damageMult)));
      const speedPct = Math.round(p.moveSpeedMult * (p.hasteTimer > 0 ? 1.65 : 1) * g.gm.speedMult * 100);
      this._setText(this.elSpd, 'spd', `${speedPct}%`);

      const buffs = [];
      if (p.hasteTimer > 0) buffs.push(`<span class="buff-tag">迅捷加速 ${p.hasteTimer.toFixed(1)}s</span>`);
      if (p.furyTimer > 0) buffs.push(`<span class="buff-tag ult">狂暴合剂 ${p.furyTimer.toFixed(1)}s</span>`);
      if (g.battleships && g.battleships.length > 0) {
        let maxRem = 0;
        for (let i = 0; i < g.battleships.length; i++) {
          if (g.battleships[i].remaining > maxRem) maxRem = g.battleships[i].remaining;
        }
        const label =
          g.battleships.length > 1
            ? `星舰舰队 ×${g.battleships.length} · ${maxRem.toFixed(1)}s`
            : `星舰轰炸 ${maxRem.toFixed(1)}s`;
        buffs.push(`<span class="buff-tag ult">${label}</span>`);
      }
      if (g.gm.godMode) buffs.push(`<span class="buff-tag god">GM 无敌</span>`);
      if (g.gm.noCooldown) buffs.push(`<span class="buff-tag god">无冷却</span>`);
      if (g.gm.oneHitKill) buffs.push(`<span class="buff-tag god">一击必杀</span>`);
      if (g.gm.infiniteJump) buffs.push(`<span class="buff-tag god">无限连跳</span>`);
      const buffsHtml = buffs.join('');
      if (buffsHtml !== this._lastBuffsHtml) {
        this._lastBuffsHtml = buffsHtml;
        this.elBuffs.innerHTML = buffsHtml;
      }

      const diff = g.getDifficulty();
      this._setText(this.elWaveBanner, 'wave', `${biomeName} · ${this._cleanLabel(diff.name)} · 敌军 ${g.enemies.length} / ${diff.maxEnemies}`);

      if (this.fanSlot) {
        this._setText(this.fanSlot.badge, 'fanCnt', `×${p.fanCount}`);
        const fcd = p.fanTimer || 0;
        const fmax = Math.max(0.1, g.getFanCooldown());
        if (fcd > 0.02) {
          this._setStyle(this.fanSlot.overlay, 'height', 'fanH', `${Math.min(100, Math.round((fcd / fmax) * 100))}%`);
          this._setText(this.fanSlot.cdText, 'fanCd', fcd.toFixed(1));
          if (this._hudCache.fanReady !== false) {
            this._hudCache.fanReady = false;
            this.fanSlot.cdText.classList.remove('hidden');
            this.fanSlot.root.classList.remove('ready');
          }
        } else {
          this._setStyle(this.fanSlot.overlay, 'height', 'fanH', '0%');
          if (this._hudCache.fanReady !== true) {
            this._hudCache.fanReady = true;
            this.fanSlot.cdText.classList.add('hidden');
            this.fanSlot.root.classList.add('ready');
          }
        }
      }

      let boss = null;
      for (let i = 0; i < g.enemies.length; i++) {
        if (g.enemies[i].isBoss) {
          boss = g.enemies[i];
          break;
        }
      }
      if (boss) {
        if (this._hudCache.bossVis !== true) {
          this._hudCache.bossVis = true;
          this.elBossWrap.classList.remove('hidden');
        }
        this._setText(this.elBossName, 'bossName', `${boss.name}  ${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`);
        this._setStyle(this.elBossBar, 'width', 'bossW', `${Math.max(0, Math.round((boss.hp / boss.maxHp) * 100))}%`);
      } else if (this._hudCache.bossVis !== false) {
        this._hudCache.bossVis = false;
        this.elBossWrap.classList.add('hidden');
      }

      const skills = GAME_DATA.SKILLS || [];
      for (let i = 0; i < skills.length; i++) {
        const sk = skills[i];
        const slot = this.skillSlots[sk.id];
        if (!slot) continue;
        const cd = p.skillCooldowns[sk.id] || 0;
        const maxCd = Math.max(0.1, g.getSkillCooldown(sk.id));
        this._setText(slot.lv, `skLv_${sk.id}`, `Lv.${p.skillLevels[sk.id] || 1}`);
        if (sk.id === 'haste') {
          const act = p.hasteTimer > 0;
          if (this._hudCache.hasteAct !== act) {
            this._hudCache.hasteAct = act;
            slot.root.classList.toggle('active-buff', act);
          }
        }
        if (sk.id === 'battleship') {
          const act = !!(g.battleships && g.battleships.length > 0);
          if (this._hudCache.shipAct !== act) {
            this._hudCache.shipAct = act;
            slot.root.classList.toggle('active-ult', act);
          }
        }

        if (cd > 0.02) {
          this._setStyle(slot.overlay, 'height', `skH_${sk.id}`, `${Math.min(100, Math.round((cd / maxCd) * 100))}%`);
          this._setText(slot.cdText, `skCd_${sk.id}`, String(cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)));
          if (this._hudCache[`skR_${sk.id}`] !== false) {
            this._hudCache[`skR_${sk.id}`] = false;
            slot.cdText.classList.remove('hidden');
            slot.root.classList.remove('ready');
          }
        } else {
          this._setStyle(slot.overlay, 'height', `skH_${sk.id}`, '0%');
          if (this._hudCache[`skR_${sk.id}`] !== true) {
            this._hudCache[`skR_${sk.id}`] = true;
            slot.cdText.classList.add('hidden');
            slot.root.classList.add('ready');
          }
        }
      }

      this._syncGearSkillBar(p);

      const fpsText = `${g.fps} FPS`;
      this._setText(this.elHudFps, 'hudFps', fpsText);
      if (this.gmOpen) this._setText(this.elGmFps, 'gmFps', fpsText);
      if (this.bagOpen) this.renderBagModal(false);

      const movedEnough = Math.abs(p.x - this._lastMmX) > 0.6 || Math.abs(p.y - this._lastMmY) > 0.6;
      if (force || (now - this._lastMinimapSync >= 350 && (movedEnough || now - this._lastMinimapSync >= 700))) {
        this._lastMinimapSync = now;
        this._lastMmX = p.x;
        this._lastMmY = p.y;
        g.world.renderMinimap(this.minimapCtx, this.elMinimapCanvas.width, this.elMinimapCanvas.height, p, g.enemies, g.lootDrops);
      }
    }

    toggleBag(force) {
      this.bagOpen = typeof force === 'boolean' ? force : !this.bagOpen;
      if (this.elBagModal) this.elBagModal.classList.toggle('hidden', !this.bagOpen);
      if (this.elBagToggleBtn) this.elBagToggleBtn.classList.toggle('active', this.bagOpen);
      if (this.bagOpen) {
        this._lastBagHash = '';
        this.renderBagModal(true);
      }
    }

    onLootPickedUp(item) {
      if (this.elBagToggleBtn) {
        this.elBagToggleBtn.classList.add('loot-pulse');
        setTimeout(() => this.elBagToggleBtn.classList.remove('loot-pulse'), 280);
      }
      if (this.bagOpen) this.renderBagModal(false);
      if (!item || !this.elLootFeed) return;

      const rarity = item.rarity || 'green';
      const col = item.beamColor || item.color || '#4ade80';
      const iconHtml = item.kind === 'equip' && SLOT_SVGS[item.slot] ? SLOT_SVGS[item.slot] : ITEM_FEED_SVG;

      let subText = '';
      let badgeText = '入包';
      let badgeCls = 'loot-feed-badge';
      if (item.action === 'auto_equip') {
        subText = item.activeSkill
          ? `主动技: ${item.activeSkill.name} · 战力 ${item.power || 0}`
          : `${item.slotName || '装备'} · 战力 ${item.power || 0}`;
        badgeText = '自动穿戴';
        badgeCls = 'loot-feed-badge equipped';
      } else if (item.action === 'bag_equip') {
        subText = item.activeSkill
          ? `主动技: ${item.activeSkill.name} · 战力 ${item.power || 0}`
          : `${item.slotName || '装备'} · 战力 ${item.power || 0}`;
        badgeText = item.setName ? '白金套装' : '收入背包';
      } else if (item.action === 'bag_item') {
        subText = `${item.rarityName || ''}消耗道具`;
        badgeText = '道具入包';
      } else if (item.action === 'auto_salvage') {
        subText = `背包已满 · 自动分解 +${item.salvageGold || 15} 宝石`;
        badgeText = '已分解';
      }

      const row = document.createElement('div');
      row.className = `loot-feed-item rarity-${rarity}`;
      row.innerHTML = `
        <div class="loot-feed-icon" style="color:${col}">${iconHtml}</div>
        <div class="loot-feed-body">
          <div class="loot-feed-title" style="color:${col}">[${this._esc(item.rarityShort || '')}] ${this._esc(item.name || '')}</div>
          <div class="loot-feed-sub">${this._esc(subText)}</div>
        </div>
        <span class="${badgeCls}">${badgeText}</span>
      `;

      this.elLootFeed.prepend(row);
      while (this.elLootFeed.children.length > 6) {
        this.elLootFeed.lastElementChild.remove();
      }

      const lifeMs = rarity === 'platinum' ? 6000 : (rarity === 'red' || rarity === 'orange' ? 5000 : 3800);
      setTimeout(() => {
        row.classList.add('leaving');
        setTimeout(() => row.remove(), 260);
      }, lifeMs);
    }

    _formatEquipStats(stats) {
      if (!stats) return '';
      const parts = [];
      if (stats.atk) parts.push(`攻击+${stats.atk}`);
      if (stats.maxHp) parts.push(`生命+${stats.maxHp}`);
      if (stats.moveSpeed) parts.push(`移速+${Math.round(stats.moveSpeed * 100)}%`);
      if (stats.attackSpeed) parts.push(`攻速+${Math.round(stats.attackSpeed * 100)}%`);
      if (stats.critChance) parts.push(`暴击+${Math.round(stats.critChance * 100)}%`);
      if (stats.cdr) parts.push(`冷却-${Math.round(stats.cdr * 100)}%`);
      if (stats.damageReduce) parts.push(`减伤+${Math.round(stats.damageReduce * 100)}%`);
      if (stats.lifeOnKill) parts.push(`击杀回血+${stats.lifeOnKill}`);
      if (stats.maxJumps) parts.push(`跳跃+${stats.maxJumps}`);
      if (stats.fanCount) parts.push(`扇形莲+${stats.fanCount}`);
      if (stats.lotusPierce) parts.push(`穿透+${stats.lotusPierce}`);
      return parts.join(' · ');
    }

    renderBagModal(force = false) {
      const p = this.game.player;
      if (!p || !this.elBagModal) return;
      const eqMap = p.equipment || {};
      const inv = Array.isArray(p.inventory) ? p.inventory : [];
      const hash = JSON.stringify({
        f: this.bagFilter,
        gp: p.gearPower,
        eq: Object.values(eqMap).map((e) => (e ? e.uid : '')),
        inv: inv.map((i) => `${i.uid}:${i.count || 1}`),
        hp: p.maxHp,
        atk: p.baseDamage
      });
      if (!force && hash === this._lastBagHash) return;
      this._lastBagHash = hash;

      if (this.elBagPowerBadge) this.elBagPowerBadge.textContent = `总战力 ${p.gearPower || 0}`;
      if (this.elBagHeroPower) this.elBagHeroPower.textContent = `当前战力 ${p.gearPower || 0} · Lv.${p.level || 1}`;
      if (this.elBagCapBadge) this.elBagCapBadge.textContent = `背包 ${inv.length} / ${p.maxInventory || 40}`;

      const slots = (GAME_DATA.EQUIP_SLOTS && GAME_DATA.EQUIP_SLOTS.length)
        ? GAME_DATA.EQUIP_SLOTS
        : [
            { id: 'weapon', name: '武器', icon: '⚔️' },
            { id: 'helmet', name: '头盔', icon: '🪖' },
            { id: 'armor', name: '护甲', icon: '🛡️' },
            { id: 'boots', name: '战靴', icon: '👢' },
            { id: 'ring', name: '戒指', icon: '💍' },
            { id: 'amulet', name: '护符', icon: '📿' }
          ];

      if (this.elEquipSlotsGrid) {
        this.elEquipSlotsGrid.innerHTML = '';
        for (const s of slots) {
          const eq = eqMap[s.id];
          const card = document.createElement('div');
          const slotSvg = SLOT_SVGS[s.id] || '';
          if (eq) {
            card.className = `equip-slot-card rarity-${eq.rarity}`;
            card.title = eq.activeSkill ? `${eq.activeSkill.name}：${eq.activeSkill.desc}\n点击卸下` : '点击卸下到背包';
            const skHtml = eq.activeSkill
              ? `<div class="item-skill-box${eq.rarity === 'red' ? ' red-sk' : ''}">[主动·自动] ${this._esc(eq.activeSkill.name)} (${eq.activeSkill.cd}s)</div>`
              : '';
            card.innerHTML = `
              <div class="equip-slot-top">
                <span class="slot-label-wrap">${slotSvg}${s.name}</span>
                <span class="tabular" style="color:${eq.beamColor || eq.color};font-weight:800">[${eq.rarityShort}] ${eq.power}</span>
              </div>
              <div class="equip-slot-name" style="color:${eq.beamColor || eq.color}">${this._esc(eq.name)}</div>
              <div class="equip-slot-stats">${this._esc(this._formatEquipStats(eq.stats))}</div>
              ${skHtml}
            `;
            card.addEventListener('click', () => this.game.unequipSlot(s.id));
          } else {
            card.className = 'equip-slot-card empty';
            card.innerHTML = `
              <div class="equip-slot-top"><span class="slot-label-wrap">${slotSvg}${s.name}</span><span>空</span></div>
              <div class="equip-slot-name" style="color:#64748b">未穿戴</div>
              <div class="equip-slot-stats" style="color:#475569">自动拾取后可穿戴</div>
            `;
          }
          this.elEquipSlotsGrid.appendChild(card);
        }
      }

      if (this.elBagSetsPanel) {
        const sets = Array.isArray(p.activeSets) ? p.activeSets : [];
        if (sets.length === 0) {
          this.elBagSetsPanel.classList.add('hidden');
          this.elBagSetsPanel.innerHTML = '';
        } else {
          this.elBagSetsPanel.classList.remove('hidden');
          this.elBagSetsPanel.innerHTML = sets
            .map(
              (st) => `
              <div class="set-card">
                <div class="set-card-head">
                  <span>${this._esc(st.name)}</span>
                  <span class="tabular">${st.count} / ${st.maxCount || 6}</span>
                </div>
                <div class="set-tier${st.count >= 2 ? ' active' : ''}">${this._esc(st.bonus2)}</div>
                <div class="set-tier${st.count >= 4 ? ' active' : ''}">${this._esc(st.bonus4)}</div>
                <div class="set-tier${st.count >= 6 ? ' active' : ''}">${this._esc(st.bonus6)}</div>
              </div>`
            )
            .join('');
        }
      }

      if (this.elBagStatsSummary) {
        const cdrPct = Math.round((1 - (p.cdrMult || 1)) * 100);
        const drPct = Math.round((p.damageReduce || 0) * 100);
        this.elBagStatsSummary.innerHTML = `
          <div class="bag-stat-chip"><span>攻击力</span><b>${p.baseDamage}</b></div>
          <div class="bag-stat-chip"><span>生命上限</span><b>${p.maxHp}</b></div>
          <div class="bag-stat-chip"><span>移速倍率</span><b>${Math.round((p.moveSpeedMult || 1) * 100)}%</b></div>
          <div class="bag-stat-chip"><span>攻速倍率</span><b>${Math.round((p.attackSpeedMult || 1) * 100)}%</b></div>
          <div class="bag-stat-chip"><span>暴击率</span><b>${Math.round((p.critChance || 0) * 100)}%</b></div>
          <div class="bag-stat-chip"><span>冷却缩减</span><b>${cdrPct}%</b></div>
          <div class="bag-stat-chip"><span>护甲减伤</span><b>${drPct}%</b></div>
          <div class="bag-stat-chip"><span>击杀回血</span><b>+${p.lifeOnKill || 0}</b></div>
        `;
      }

      if (this.elBagInventoryGrid) {
        const filtered = inv.filter((it) => this.bagFilter === 'all' || it.kind === this.bagFilter);
        const rarityRank = { platinum: 6, red: 5, orange: 4, purple: 3, blue: 2, green: 1 };
        filtered.sort((a, b) => (rarityRank[b.rarity] || 0) - (rarityRank[a.rarity] || 0) || (b.power || 0) - (a.power || 0));

        this.elBagInventoryGrid.innerHTML = '';
        if (filtered.length === 0) {
          this.elBagInventoryGrid.innerHTML = '<div class="bag-empty-hint">当前分类暂无装备或道具，去击败怪物追寻光柱吧！</div>';
          return;
        }

        for (const it of filtered) {
          const card = document.createElement('div');
          card.className = `inv-item-card rarity-${it.rarity}`;
          const col = it.beamColor || it.color || '#f8fafc';

          if (it.kind === 'equip') {
            const curEq = eqMap[it.slot];
            const diff = (it.power || 0) - (curEq ? (curEq.power || 0) : 0);
            const diffHtml = diff > 0
              ? `<div class="inv-item-diff up">▲ 战力 +${diff}</div>`
              : diff < 0
                ? `<div class="inv-item-diff down">▼ 战力 ${diff}</div>`
                : `<div class="inv-item-diff" style="color:#94a3b8">= 战力持平</div>`;

            const setHtml = it.setName ? `<div class="item-set-tag">白金套装 · ${this._esc(it.setName)}</div>` : '';
            const skHtml = it.activeSkill
              ? `<div class="item-skill-box${it.rarity === 'red' ? ' red-sk' : ''}"><b>[主动·自动] ${this._esc(it.activeSkill.name)} (${it.activeSkill.cd}s)</b><br/>${this._esc(it.activeSkill.desc || '')}</div>`
              : '';
            card.innerHTML = `
              <div class="inv-item-head">
                <span class="inv-item-title" style="color:${col}">${this._esc(it.name)}</span>
                <span class="inv-item-tag" style="color:${col}">${it.rarityName}·${it.slotName}</span>
              </div>
              ${setHtml}
              <div class="inv-item-desc">${this._esc(this._formatEquipStats(it.stats))}</div>
              ${skHtml}
              ${diffHtml}
              <div class="inv-item-actions">
                <button class="inv-btn equip-act">穿戴</button>
                <button class="inv-btn salvage salvage-act" title="分解为绿宝石">分解+${it.salvageGold || 15}</button>
              </div>
            `;
            card.querySelector('.equip-act').addEventListener('click', () => this.game.equipItem(it.uid));
            card.querySelector('.salvage-act').addEventListener('click', () => this.game.salvageItem(it.uid));
          } else {
            card.innerHTML = `
              <div class="inv-item-head">
                <span class="inv-item-title" style="color:${col}">${it.icon} ${this._esc(it.name)}</span>
                <span class="inv-item-tag" style="color:${col}">${it.rarityName} ×${it.count || 1}</span>
              </div>
              <div class="inv-item-desc">${this._esc(it.desc || '')}</div>
              <div class="inv-item-actions">
                <button class="inv-btn use use-act">立即使用</button>
              </div>
            `;
            card.querySelector('.use-act').addEventListener('click', () => this.game.useItem(it.uid));
          }

          this.elBagInventoryGrid.appendChild(card);
        }
      }
    }

    showGameOver(summary) {
      const p = this.game.player || {};
      const lvl = summary ? summary.level : p.level || 1;
      const kills = summary ? summary.kills : p.kills || 0;
      const gold = summary ? summary.gold : p.gold || 0;
      const danger = summary ? summary.dangerLevel : this.game.dangerLevel || 1;
      const score = summary ? summary.score : 0;

      this.elGameOverStats.innerHTML = `
        <div class="go-stat"><div class="go-stat-label">最终等级</div><div class="go-stat-value">Lv.${lvl}</div></div>
        <div class="go-stat"><div class="go-stat-label">击杀怪物</div><div class="go-stat-value">${kills}</div></div>
        <div class="go-stat"><div class="go-stat-label">收集绿宝石</div><div class="go-stat-value">${gold}</div></div>
        <div class="go-stat"><div class="go-stat-label">综合评分</div><div class="go-stat-value">${score}</div></div>
      `;
      this.elGameOverModal.classList.remove('hidden');
      setTimeout(() => this.refreshLeaderboard(), 150);
    }

    hideModals(keepStart) {
      this.elGameOverModal.classList.add('hidden');
      if (this.elPauseModal) this.elPauseModal.classList.add('hidden');
      this.toggleHelp(false);
      if (keepStart) {
        this.toggleBag(false);
        if (this.elLootFeed) this.elLootFeed.innerHTML = '';
      }

      if (keepStart) {
        this._warping = false;
        this.toggleLeaderboardPopover(false);
        if (this.elGalaxyStage) this.elGalaxyStage.classList.remove('transitioning');
        this.elStartModal.classList.remove('hidden');
        if (global.GalaxyScene) {
          global.GalaxyScene.setPlanets(this._getOrderedPlanets());
          global.GalaxyScene.start();
        }
        this.refreshLeaderboard();
      } else if (!this._warping) {
        this.toggleLeaderboardPopover(false);
        this.elStartModal.classList.add('hidden');
        if (this.elGalaxyStage) this.elGalaxyStage.classList.remove('transitioning');
        if (global.GalaxyScene) global.GalaxyScene.stop();
      }
    }

    toast(msg) {
      const div = document.createElement('div');
      div.className = 'toast';
      div.textContent = msg;
      this.elToasts.appendChild(div);
      setTimeout(() => {
        div.style.opacity = '0';
        div.style.transition = 'opacity 0.25s ease';
        setTimeout(() => div.remove(), 260);
      }, 2400);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    const game = new Game(canvas);
    const ui = new UIController(game);
    global.game = game;
    global.GameUI = ui;
    game.boot();
    game.startLoop();
  });
})(window);
