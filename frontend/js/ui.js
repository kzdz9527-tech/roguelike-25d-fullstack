(function (global) {
  class UIController {
    constructor(game) {
      this.game = game;
      this.gmOpen = false;
      this.skillSlots = {};
      this._lastHudSync = 0;
      this._lastMinimapSync = 0;
      this._lastBuffsHtml = '';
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

      this.elWaveBanner = document.getElementById('wave-banner');
      this.elBossWrap = document.getElementById('boss-bar-wrap');
      this.elBossName = document.getElementById('boss-name');
      this.elBossBar = document.getElementById('boss-hp-bar');
      this.elToasts = document.getElementById('toast-container');

      this.elMinimapCanvas = document.getElementById('minimap-canvas');
      this.minimapCtx = this.elMinimapCanvas.getContext('2d');
      this.elMinimapCoords = document.getElementById('minimap-coords');

      this.elSkillBar = document.getElementById('skill-bar');
      this.elGmDiffGrid = document.getElementById('gm-difficulty-grid');
      this.elGmDiffInfo = document.getElementById('gm-diff-info');
      this.elGmPanel = document.getElementById('gm-panel');
      this.elGmToggleBtn = document.getElementById('btn-gm-toggle');
      this.elGmFps = document.getElementById('gm-fps');
      this.elPauseBtn = document.getElementById('btn-pause');
      this.elMuteBtn = document.getElementById('btn-mute');
      this.elPlanetMapBtn = document.getElementById('btn-planet-map');
      this.elConnBadge = document.getElementById('conn-badge');
      this.elCanvas = document.getElementById('game-canvas');

      this.elStartModal = document.getElementById('start-modal');
      this.elGalaxyStage = document.getElementById('galaxy-stage');
      this.elGalaxyLbBtn = document.getElementById('btn-galaxy-lb');
      this.elGalaxyLbClose = document.getElementById('btn-galaxy-lb-close');
      this.elLeaderboardPopover = document.getElementById('leaderboard-popover');
      this.elUpgradeModal = document.getElementById('upgrade-modal');
      this.elUpgradeChoices = document.getElementById('upgrade-choices');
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

    updateConnectionBadge(status) {
      if (!this.elConnBadge) return;
      this.elConnBadge.className = `conn-badge ${status}`;
      this.elConnBadge.textContent =
        status === 'connected' ? '🟢 联机后端已连接' : status === 'connecting' ? '🟡 连接后端中...' : '🔴 后端断开(重连中)';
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
                    <span class="lb-rank">#${idx + 1}</span>
                    <span class="lb-name">${this._esc(r.playerName)}</span>
                    <span class="lb-meta">Lv.${r.level} · ${r.kills}击杀 · ${r.difficultyName}</span>
                    <span class="lb-score">${r.score} 分</span>
                  </div>`
              )
              .join('')
          : '<div class="lb-empty">暂无战绩，开启你的第一局冒险吧！</div>';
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
          : `<div class="skill-icon">${sk.icon}</div>`;
        slot.innerHTML = `
          <span class="skill-key">${sk.key}${sk.altKey ? '/' + sk.altKey : ''}</span>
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
        if (!this._lbOpen || !this.elLeaderboardPopover) return;
        if (
          !this.elLeaderboardPopover.contains(e.target) &&
          (!this.elGalaxyLbBtn || !this.elGalaxyLbBtn.contains(e.target))
        ) {
          this.toggleLeaderboardPopover(false);
        }
      });

      this.elGmToggleBtn.addEventListener('click', () => this.toggleGM());
      document.getElementById('btn-gm-close').addEventListener('click', () => this.toggleGM(false));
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

    toggleMute() {
      const muted = SFX.toggleMute();
      this.elMuteBtn.textContent = muted ? '🔇' : '🔊';
      this.game.network.saveProfile({ muted }).catch(() => {});
    }

    updatePauseButton() {
      this.elPauseBtn.textContent = this.game.state === 'paused' ? '▶️ 继续' : '⏸️ 暂停';
    }

    pulseSkillSlot(skillId) {
      const slot = this.skillSlots[skillId];
      if (!slot) return;
      slot.root.classList.add('casting');
      setTimeout(() => slot.root.classList.remove('casting'), 140);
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

    syncHUD(force = false) {
      const g = this.game;
      const p = g.player;
      if (!p || !g.world) return;

      const now = performance.now();
      if (!force && now - this._lastHudSync < 80) return;
      this._lastHudSync = now;

      const ix = Math.floor(p.x);
      const iy = Math.floor(p.y);
      const biomeId = g.world.getBiomeAt(ix, iy);
      const biomeInfo =
        (GAME_DATA.BIOMES && (GAME_DATA.BIOMES[biomeId] || GAME_DATA.BIOMES[g.planetId])) ||
        { name: '❄️ 冰雪星球' };
      const biomeName = biomeInfo.name;

      this.elLevel.textContent = `Lv.${p.level}`;
      this.elBiome.textContent = `${biomeName} · 海拔 ${Math.round(p.z)}m`;
      this.elMinimapCoords.textContent = `${ix}, ${iy} · H${Math.round(p.z)}`;

      this.elHpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      this.elHpBar.style.width = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`;

      this.elXpText.textContent = `${Math.floor(p.xp)} / ${p.xpToNext}`;
      this.elXpBar.style.width = `${Math.max(0, Math.min(100, (p.xp / p.xpToNext) * 100))}%`;

      this.elGold.textContent = p.gold;
      this.elKills.textContent = p.kills;
      this.elAtk.textContent = g.gm.oneHitKill ? '∞' : Math.round(p.baseDamage * g.gm.damageMult);
      const speedPct = Math.round(p.moveSpeedMult * (p.hasteTimer > 0 ? 1.65 : 1) * g.gm.speedMult * 100);
      this.elSpd.textContent = `${speedPct}%`;

      const buffs = [];
      if (p.hasteTimer > 0) buffs.push(`<span class="buff-tag">💨 迅捷加速 ${p.hasteTimer.toFixed(1)}s</span>`);
      if (g.battleships && g.battleships.length > 0) {
        const maxRem = Math.max(...g.battleships.map((s) => s.remaining));
        const label =
          g.battleships.length > 1
            ? `🚀 星舰舰队 ×${g.battleships.length} · ${maxRem.toFixed(1)}s`
            : `🚀 星舰轰炸 ${maxRem.toFixed(1)}s`;
        buffs.push(`<span class="buff-tag ult">${label}</span>`);
      }
      if (g.gm.godMode) buffs.push(`<span class="buff-tag god">🛡️ GM 无敌</span>`);
      if (g.gm.noCooldown) buffs.push(`<span class="buff-tag god">⚡ 无CD</span>`);
      if (g.gm.oneHitKill) buffs.push(`<span class="buff-tag god">💥 一击必杀</span>`);
      if (g.gm.infiniteJump) buffs.push(`<span class="buff-tag god">🦘 无限连跳</span>`);
      const buffsHtml = buffs.join('');
      if (buffsHtml !== this._lastBuffsHtml) {
        this._lastBuffsHtml = buffsHtml;
        this.elBuffs.innerHTML = buffsHtml;
      }

      const diff = g.getDifficulty();
      this.elWaveBanner.textContent = `${diff.name} · ${biomeName} · 怪物: ${g.enemies.length} / ${diff.maxEnemies}`;

      if (this.fanSlot) {
        this.fanSlot.badge.textContent = `×${p.fanCount}`;
        const fcd = p.fanTimer || 0;
        const fmax = Math.max(0.1, g.getFanCooldown());
        if (fcd > 0.02) {
          this.fanSlot.overlay.style.height = `${Math.min(100, (fcd / fmax) * 100)}%`;
          this.fanSlot.cdText.textContent = fcd.toFixed(1);
          this.fanSlot.cdText.classList.remove('hidden');
          this.fanSlot.root.classList.remove('ready');
        } else {
          this.fanSlot.overlay.style.height = '0%';
          this.fanSlot.cdText.classList.add('hidden');
          this.fanSlot.root.classList.add('ready');
        }
      }

      const boss = g.enemies.find((e) => e.isBoss);
      if (boss) {
        this.elBossWrap.classList.remove('hidden');
        this.elBossName.textContent = `👹 ${boss.name} (${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp})`;
        this.elBossBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      } else {
        this.elBossWrap.classList.add('hidden');
      }

      (GAME_DATA.SKILLS || []).forEach((sk) => {
        const slot = this.skillSlots[sk.id];
        if (!slot) return;
        const cd = p.skillCooldowns[sk.id] || 0;
        const maxCd = Math.max(0.1, g.getSkillCooldown(sk.id));
        slot.lv.textContent = `Lv.${p.skillLevels[sk.id] || 1}`;
        if (sk.id === 'haste') slot.root.classList.toggle('active-buff', p.hasteTimer > 0);
        if (sk.id === 'battleship') slot.root.classList.toggle('active-ult', !!(g.battleships && g.battleships.length > 0));

        if (cd > 0.02) {
          slot.overlay.style.height = `${Math.min(100, (cd / maxCd) * 100)}%`;
          slot.cdText.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1);
          slot.cdText.classList.remove('hidden');
          slot.root.classList.remove('ready');
        } else {
          slot.overlay.style.height = '0%';
          slot.cdText.classList.add('hidden');
          slot.root.classList.add('ready');
        }
      });

      if (this.gmOpen) this.elGmFps.textContent = `${g.fps} FPS`;

      if (force || now - this._lastMinimapSync >= 250) {
        this._lastMinimapSync = now;
        g.world.renderMinimap(this.minimapCtx, this.elMinimapCanvas.width, this.elMinimapCanvas.height, p, g.enemies, g.xpBlocks);
      }
    }

    showUpgradeModal(options) {
      this.elUpgradeChoices.innerHTML = '';
      options.forEach((opt, idx) => {
        const card = document.createElement('div');
        card.className = `upgrade-card ${opt.rarity}`;
        card.innerHTML = `
          <span class="upgrade-key-hint"><kbd>${idx + 1}</kbd></span>
          <div class="upgrade-icon">${opt.icon}</div>
          <div class="upgrade-rarity ${opt.rarity}">${opt.rarityLabel}附魔</div>
          <div class="upgrade-name">${opt.name}</div>
          <div class="upgrade-desc">${opt.desc}</div>
        `;
        card.addEventListener('click', () => this.game.selectDraftOption(idx));
        this.elUpgradeChoices.appendChild(card);
      });
      this.elUpgradeModal.classList.remove('hidden');
    }

    hideUpgradeModal() {
      this.elUpgradeModal.classList.add('hidden');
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
      this.elUpgradeModal.classList.add('hidden');
      this.elGameOverModal.classList.add('hidden');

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
