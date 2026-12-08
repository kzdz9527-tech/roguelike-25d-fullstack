(function (global) {
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function easeOutCubic(t) {
    const x = clamp(t, 0, 1);
    return 1 - Math.pow(1 - x, 3);
  }

  function easeInCubic(t) {
    const x = clamp(t, 0, 1);
    return x * x * x;
  }

  function createRng(seed) {
    let s = seed >>> 0;
    return function next() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return `rgba(125, 211, 252, ${alpha})`;
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (clean.length >= 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgba(125, 211, 252, ${alpha})`;
  }

  const PLANET_ORDER = ['ice', 'lava', 'jungle', 'desert', 'ocean'];

  const LUNA_TITLES = {
    ice: { title: '冰雪星球', code: 'GLACIES' },
    lava: { title: '岩浆星球', code: 'IGNIS' },
    jungle: { title: '丛林星球', code: 'SYLVA' },
    desert: { title: '沙漠星球', code: 'ARENA' },
    ocean: { title: '沧水星球', code: 'AQUA' }
  };

  const LUNA_TRANSITION_DURATION = 2.20;
  const LUNA_START_RUN_TIME = 1.10;

  const PLANET_LAYOUT = [
    { xFrac: 0.14, yFrac: 0.56, sizeMult: 1.0, rotSpeed: 0.24, bobPhase: 0.0, ringTilt: -0.32, hasRing: true },
    { xFrac: 0.32, yFrac: 0.44, sizeMult: 0.96, rotSpeed: 0.30, bobPhase: 1.35, ringTilt: 0.2, hasRing: false },
    { xFrac: 0.50, yFrac: 0.54, sizeMult: 1.06, rotSpeed: 0.22, bobPhase: 2.6, ringTilt: -0.15, hasRing: false },
    { xFrac: 0.68, yFrac: 0.43, sizeMult: 1.0, rotSpeed: 0.20, bobPhase: 3.9, ringTilt: 0.28, hasRing: true },
    { xFrac: 0.86, yFrac: 0.53, sizeMult: 1.02, rotSpeed: 0.26, bobPhase: 5.1, ringTilt: -0.22, hasRing: false }
  ];

  class GalaxySceneController {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.w = 1280;
      this.h = 720;
      this.dpr = 1;

      this._running = false;
      this._rafId = 0;
      this._lastTime = 0;
      this._elapsed = 0;

      this._bgCanvas = null;
      this._textures = new Map();
      this._planets = [];
      this._selectCb = null;

      this._stars = [];
      this._shootingStars = [];
      this._nextMeteorIn = 2.8;

      this._pointer = { x: -9999, y: -9999, nx: 0, ny: 0, sx: 0, sy: 0, active: false };
      this._hoveredId = null;

      this._transition = null;
      this._eventsBound = false;

      this._onResizeBound = () => this._handleResize();
      this._onMouseMoveBound = (e) => this._handlePointerMove(e);
      this._onMouseLeaveBound = () => this._handlePointerLeave();
      this._onClickBound = (e) => this._handleClick(e);
    }

    _ensureCanvas() {
      if (!this.canvas) {
        this.canvas = document.getElementById('galaxy-canvas');
        if (this.canvas) {
          this.ctx = this.canvas.getContext('2d', { alpha: false });
        }
      }
      if (this.canvas && !this._eventsBound) {
        this._eventsBound = true;
        window.addEventListener('resize', this._onResizeBound);
        this.canvas.addEventListener('mousemove', this._onMouseMoveBound);
        this.canvas.addEventListener('mouseleave', this._onMouseLeaveBound);
        this.canvas.addEventListener('click', this._onClickBound);
      }
      return !!(this.canvas && this.ctx);
    }

    setPlanets(planets) {
      const list = Array.isArray(planets) ? planets : [];
      const byId = new Map(list.map((p) => [p.id, p]));
      const ordered = [];
      for (const id of PLANET_ORDER) {
        if (byId.has(id)) ordered.push(byId.get(id));
      }
      for (const p of list) {
        if (!PLANET_ORDER.includes(p.id)) ordered.push(p);
      }

      const prevRot = new Map(this._planets.map((p) => [p.id, p.rot]));
      this._planets = ordered.slice(0, 5).map((p, idx) => {
        const lay = PLANET_LAYOUT[idx] || PLANET_LAYOUT[0];
        if (!this._textures.has(p.id)) {
          this._textures.set(p.id, this._bakePlanetTexture(p.id));
        }
        return {
          id: p.id,
          name: p.name || p.id,
          shortName: p.shortName || p.name || p.id,
          subtitle: p.subtitle || '',
          desc: p.desc || '',
          themeColor: p.themeColor || '#7dd3fc',
          ringColor: p.ringColor || p.themeColor || '#bae6fd',
          bgColor: p.bgColor || '#0c1a2e',
          xFrac: lay.xFrac,
          yFrac: lay.yFrac,
          sizeMult: lay.sizeMult,
          rotSpeed: lay.rotSpeed,
          bobPhase: lay.bobPhase,
          hasRing: p.id === 'ice' || p.id === 'desert',
          ringTilt: lay.ringTilt,
          rot: prevRot.has(p.id) ? prevRot.get(p.id) : idx * 1.15,
          hoverT: 0,
          cx: 0,
          cy: 0,
          r: 48
        };
      });
    }

    onSelectPlanet(cb) {
      this._selectCb = typeof cb === 'function' ? cb : null;
    }

    start() {
      if (!this._ensureCanvas()) return;
      this._transition = null;
      this._hoveredId = null;
      this.canvas.style.cursor = 'default';
      this.canvas.style.opacity = '1';

      if (this._planets.length === 0 && global.GAME_DATA && Array.isArray(global.GAME_DATA.PLANETS)) {
        this.setPlanets(global.GAME_DATA.PLANETS);
      }

      this._handleResize();
      if (this._stars.length === 0) {
        this._initForegroundStars();
      }

      if (this._running) return;
      this._running = true;
      this._lastTime = performance.now();

      const loop = (now) => {
        if (!this._running) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
        this._lastTime = now;
        this._update(dt);
        this._render();
        if (this._running) {
          this._rafId = requestAnimationFrame(loop);
        }
      };
      this._rafId = requestAnimationFrame(loop);
    }

    stop() {
      this._running = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = 0;
      }
      this._transition = null;
      if (this.canvas) {
        this.canvas.style.cursor = 'default';
      }
    }

    triggerTransition(planetId, onStartRun, onComplete) {
      if (this._transition) return;
      if (!this._ensureCanvas()) {
        if (typeof onStartRun === 'function') onStartRun(planetId);
        if (typeof onComplete === 'function') onComplete();
        return;
      }

      if (global.SFX) {
        if (typeof global.SFX.init === 'function') global.SFX.init();
        if (typeof global.SFX.portal === 'function') global.SFX.portal();
      }

      const target = this._planets.find((p) => p.id === planetId) || this._planets[0];
      if (!target) {
        if (typeof onStartRun === 'function') onStartRun(planetId);
        if (typeof onComplete === 'function') onComplete();
        return;
      }

      this._updatePlanetPositions();
      this.canvas.style.cursor = 'default';

      const lunaMeta = LUNA_TITLES[target.id] || {
        title: target.name || target.id,
        code: String(target.id || 'WORLD').toUpperCase()
      };

      this._transition = {
        planetId: target.id,
        planet: target,
        title: lunaMeta.title,
        code: lunaMeta.code,
        elapsed: 0,
        totalDuration: LUNA_TRANSITION_DURATION,
        startX: target.cx,
        startY: target.cy,
        startR: target.r * (1 + 0.16 * target.hoverT),
        startedRun: false,
        completed: false,
        onStartRun: typeof onStartRun === 'function' ? onStartRun : null,
        onComplete: typeof onComplete === 'function' ? onComplete : null
      };

      if (!this._running) {
        this._running = true;
        this._lastTime = performance.now();
        const loop = (now) => {
          if (!this._running) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
          this._lastTime = now;
          this._update(dt);
          this._render();
          if (this._running) {
            this._rafId = requestAnimationFrame(loop);
          }
        };
        this._rafId = requestAnimationFrame(loop);
      }
    }

    _handleResize() {
      if (!this.canvas || !this.ctx) return;
      const w = Math.max(320, window.innerWidth || 1280);
      const h = Math.max(240, window.innerHeight || 720);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (this.w === w && this.h === h && this.dpr === dpr && this._bgCanvas) {
        return;
      }

      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this._bakeMilkyWay(w, h);
      this._updatePlanetPositions();
    }

    _handlePointerMove(e) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this._pointer.x = x;
      this._pointer.y = y;
      this._pointer.nx = (x / Math.max(1, this.w)) * 2 - 1;
      this._pointer.ny = (y / Math.max(1, this.h)) * 2 - 1;
      this._pointer.active = true;

      if (this._transition) {
        this._hoveredId = null;
        this.canvas.style.cursor = 'default';
        return;
      }

      const hit = this._hitTestPlanet(x, y);
      this._hoveredId = hit ? hit.id : null;
      this.canvas.style.cursor = hit ? 'pointer' : 'default';
    }

    _handlePointerLeave() {
      this._pointer.active = false;
      this._hoveredId = null;
      if (this.canvas) this.canvas.style.cursor = 'default';
    }

    _handleClick(e) {
      if (this._transition || !this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = this._hitTestPlanet(x, y);
      if (hit && this._selectCb) {
        this._selectCb(hit.id);
      }
    }

    _hitTestPlanet(x, y) {
      for (let i = 0; i < this._planets.length; i++) {
        const p = this._planets[i];
        const hitR = p.r * 1.28;
        const dx = x - p.cx;
        const dy = y - p.cy;
        if (dx * dx + dy * dy <= hitR * hitR) {
          return p;
        }
        // Also allow clicking directly on the planet's floating name label underneath
        if (Math.abs(dx) <= p.r * 1.15 && y >= p.cy + p.r * 0.8 && y <= p.cy + p.r + 58) {
          return p;
        }
      }
      return null;
    }

    _initForegroundStars() {
      const rng = createRng(90210);
      const colors = ['#ffffff', '#e0f2fe', '#fef3c7', '#ddd6fe', '#bae6fd'];
      this._stars = [];
      for (let i = 0; i < 92; i++) {
        this._stars.push({
          x: rng(),
          y: rng(),
          r: 0.7 + rng() * 1.65,
          baseAlpha: 0.35 + rng() * 0.6,
          speed: 1.1 + rng() * 2.6,
          phase: rng() * Math.PI * 2,
          depth: 0.35 + rng() * 0.9,
          color: colors[Math.floor(rng() * colors.length)]
        });
      }
    }

    _bakeMilkyWay(w, h) {
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d');

      // Deep space base gradient
      const baseGrad = ctx.createLinearGradient(0, 0, w, h);
      baseGrad.addColorStop(0, '#02040d');
      baseGrad.addColorStop(0.48, '#060c1f');
      baseGrad.addColorStop(1, '#030510');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle deep-corner vignette tint
      const radBg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      radBg.addColorStop(0, 'rgba(18, 28, 62, 0.24)');
      radBg.addColorStop(0.6, 'rgba(6, 12, 31, 0.08)');
      radBg.addColorStop(1, 'rgba(1, 2, 8, 0.55)');
      ctx.fillStyle = radBg;
      ctx.fillRect(0, 0, w, h);

      const rng = createRng(424242);
      const diagLen = Math.hypot(w, h) * 1.18;
      const angle = Math.atan2(-h * 0.62, w * 0.96);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.52);
      ctx.rotate(angle);

      const drawCloud = (cx, cy, rx, ry, colorStops) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(rx, ry);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (let i = 0; i < colorStops.length; i++) {
          g.addColorStop(colorStops[i][0], colorStops[i][1]);
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // Layer 1: Wide outer indigo/violet galactic arms
      drawCloud(0, 0, diagLen * 0.62, h * 0.34, [
        [0, 'rgba(67, 56, 202, 0.22)'],
        [0.45, 'rgba(79, 70, 229, 0.12)'],
        [0.78, 'rgba(49, 46, 129, 0.05)'],
        [1, 'rgba(0, 0, 0, 0)']
      ]);
      drawCloud(-diagLen * 0.18, -h * 0.04, diagLen * 0.38, h * 0.24, [
        [0, 'rgba(124, 58, 237, 0.16)'],
        [0.55, 'rgba(88, 28, 135, 0.07)'],
        [1, 'rgba(0, 0, 0, 0)']
      ]);
      drawCloud(diagLen * 0.22, h * 0.05, diagLen * 0.36, h * 0.22, [
        [0, 'rgba(99, 102, 241, 0.16)'],
        [0.55, 'rgba(55, 48, 163, 0.06)'],
        [1, 'rgba(0, 0, 0, 0)']
      ]);

      // Layer 2: Sapphire & cyan ionized nebula clouds along the galactic plane
      for (let i = 0; i < 14; i++) {
        const cx = (rng() - 0.5) * diagLen * 0.92;
        const cy = (rng() - 0.5) * h * 0.22;
        const rx = diagLen * (0.10 + rng() * 0.16);
        const ry = h * (0.06 + rng() * 0.10);
        const isCyan = rng() > 0.42;
        drawCloud(cx, cy, rx, ry, [
          [0, isCyan ? 'rgba(56, 189, 248, 0.11)' : 'rgba(167, 139, 250, 0.11)'],
          [0.5, isCyan ? 'rgba(14, 165, 233, 0.05)' : 'rgba(129, 140, 248, 0.04)'],
          [1, 'rgba(0, 0, 0, 0)']
        ]);
      }

      // Layer 3: Warm cream-gold luminous galactic core
      drawCloud(-diagLen * 0.04, 0, diagLen * 0.30, h * 0.15, [
        [0, 'rgba(255, 248, 225, 0.22)'],
        [0.32, 'rgba(253, 224, 171, 0.13)'],
        [0.68, 'rgba(147, 197, 253, 0.05)'],
        [1, 'rgba(0, 0, 0, 0)']
      ]);
      drawCloud(-diagLen * 0.02, -h * 0.01, diagLen * 0.15, h * 0.08, [
        [0, 'rgba(255, 251, 235, 0.24)'],
        [0.5, 'rgba(254, 215, 170, 0.09)'],
        [1, 'rgba(0, 0, 0, 0)']
      ]);

      // Layer 4: Subtle dark cosmic dust rifts carving depth through the bright core
      for (let i = 0; i < 9; i++) {
        const cx = (rng() - 0.5) * diagLen * 0.78;
        const cy = (rng() - 0.5) * h * 0.09;
        const rx = diagLen * (0.07 + rng() * 0.11);
        const ry = h * (0.014 + rng() * 0.024);
        drawCloud(cx, cy, rx, ry, [
          [0, 'rgba(2, 4, 13, 0.44)'],
          [0.55, 'rgba(3, 6, 18, 0.22)'],
          [1, 'rgba(2, 4, 13, 0)']
        ]);
      }

      // Layer 5: ~1,200 micro-stars densely clustered along the galactic plane
      const starPalette = ['#ffffff', '#e0f2fe', '#fef3c7', '#cbd5e1', '#ddd6fe', '#fed7aa'];
      for (let i = 0; i < 860; i++) {
        // Gaussian-like vertical clustering along galactic band
        const g1 = (rng() + rng() + rng()) / 3 - 0.5;
        const sx = (rng() - 0.5) * diagLen;
        const sy = g1 * h * 0.56;
        const sr = rng() < 0.82 ? 0.55 + rng() * 0.65 : 1.15 + rng() * 0.8;
        const alpha = 0.22 + rng() * 0.72;
        ctx.fillStyle = starPalette[Math.floor(rng() * starPalette.length)];
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Remaining ~360 deep-space background stars across the entire viewport
      for (let i = 0; i < 360; i++) {
        const sx = rng() * w;
        const sy = rng() * h;
        const sr = 0.45 + rng() * 0.95;
        ctx.fillStyle = starPalette[Math.floor(rng() * starPalette.length)];
        ctx.globalAlpha = 0.18 + rng() * 0.58;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      this._bgCanvas = off;
    }

    _bakePlanetTexture(planetId) {
      const W = 256;
      const H = 128;
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const ctx = off.getContext('2d');

      const seedMap = { ice: 101, lava: 202, jungle: 303, desert: 404, ocean: 505 };
      const rng = createRng(seedMap[planetId] || 777);

      // Seamless horizontally-wrapped ellipse/blob helper
      const drawWrapEllipse = (x, y, rx, ry, rot, fillStyle, alpha = 1) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fillStyle;
        for (let ox = -W; ox <= W; ox += W) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y, rx, ry, rot, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };

      // Seamless periodic wavy band helper
      const drawWaveBand = (yBase, amp, freq, phase, thickness, color, alpha = 1) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = thickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let x = 0; x <= W; x += 4) {
          const u = (x / W) * Math.PI * 2;
          const y = yBase + Math.sin(u * freq + phase) * amp + Math.cos(u * (freq + 1) - phase * 0.7) * (amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };

      if (planetId === 'ice') {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#f0f9ff');
        bg.addColorStop(0.18, '#bae6fd');
        bg.addColorStop(0.5, '#7dd3fc');
        bg.addColorStop(0.82, '#bae6fd');
        bg.addColorStop(1, '#f0f9ff');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Glacier ice sheets
        for (let i = 0; i < 24; i++) {
          drawWrapEllipse(
            rng() * W,
            18 + rng() * (H - 36),
            16 + rng() * 34,
            7 + rng() * 14,
            (rng() - 0.5) * 0.6,
            rng() > 0.4 ? '#e0f2fe' : '#f8fafc',
            0.55 + rng() * 0.35
          );
        }
        // Turquoise frozen lakes
        for (let i = 0; i < 11; i++) {
          drawWrapEllipse(
            rng() * W,
            26 + rng() * (H - 52),
            10 + rng() * 20,
            5 + rng() * 10,
            (rng() - 0.5) * 0.5,
            rng() > 0.5 ? '#22d3ee' : '#0284c7',
            0.55 + rng() * 0.3
          );
        }
        // Deep blue glacial crevasses
        for (let i = 0; i < 7; i++) {
          drawWaveBand(24 + i * 13, 5 + rng() * 5, 2 + (i % 3), rng() * 6, 1.5 + rng() * 1.8, '#0369a1', 0.48);
        }
        // Bright polar caps
        drawWaveBand(8, 3, 2, 0.4, 18, '#ffffff', 0.85);
        drawWaveBand(H - 8, 3, 2, 1.9, 18, '#ffffff', 0.85);
      } else if (planetId === 'lava') {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#181114');
        bg.addColorStop(0.5, '#261a18');
        bg.addColorStop(1, '#140f12');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Dark basalt plates
        for (let i = 0; i < 28; i++) {
          drawWrapEllipse(
            rng() * W,
            rng() * H,
            14 + rng() * 28,
            8 + rng() * 15,
            (rng() - 0.5) * 0.8,
            rng() > 0.5 ? '#1c1917' : '#292524',
            0.85
          );
        }
        // Glowing magma rivers (outer red glow, orange mid, gold core)
        for (let i = 0; i < 6; i++) {
          const yB = 18 + i * 18;
          const amp = 7 + rng() * 8;
          const freq = 1 + (i % 3);
          const ph = rng() * 6.28;
          drawWaveBand(yB, amp, freq, ph, 6.5, '#dc2626', 0.52);
          drawWaveBand(yB, amp, freq, ph, 3.4, '#f97316', 0.85);
          drawWaveBand(yB, amp, freq, ph, 1.4, '#fde047', 0.92);
        }
        // Volcanic calderas
        for (let i = 0; i < 10; i++) {
          const cx = rng() * W;
          const cy = 18 + rng() * (H - 36);
          const cr = 4 + rng() * 7;
          drawWrapEllipse(cx, cy, cr * 1.45, cr * 1.1, 0, '#ef4444', 0.65);
          drawWrapEllipse(cx, cy, cr * 0.85, cr * 0.65, 0, '#fb923c', 0.9);
          drawWrapEllipse(cx, cy, cr * 0.35, cr * 0.28, 0, '#fef08a', 0.95);
        }
      } else if (planetId === 'jungle') {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0f766e');
        bg.addColorStop(0.5, '#115e59');
        bg.addColorStop(1, '#0d9488');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Emerald & jade continents
        for (let i = 0; i < 24; i++) {
          drawWrapEllipse(
            rng() * W,
            14 + rng() * (H - 28),
            18 + rng() * 36,
            9 + rng() * 18,
            (rng() - 0.5) * 0.7,
            rng() > 0.45 ? '#16a34a' : '#15803d',
            0.9
          );
        }
        // Bright canopy & golden meadow plains
        for (let i = 0; i < 18; i++) {
          drawWrapEllipse(
            rng() * W,
            20 + rng() * (H - 40),
            10 + rng() * 20,
            5 + rng() * 10,
            (rng() - 0.5) * 0.6,
            rng() > 0.35 ? '#4ade80' : '#a3e635',
            0.65
          );
        }
        // Bright teal rivers
        for (let i = 0; i < 4; i++) {
          drawWaveBand(28 + i * 22, 8, 2 + (i % 2), rng() * 6, 2.6, '#2dd4bf', 0.7);
        }
        // Drifting white cloud wisps
        for (let i = 0; i < 14; i++) {
          drawWrapEllipse(rng() * W, 12 + rng() * (H - 24), 14 + rng() * 26, 3 + rng() * 5, (rng() - 0.5) * 0.2, '#ffffff', 0.34);
        }
      } else if (planetId === 'desert') {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#b45309');
        bg.addColorStop(0.3, '#d97706');
        bg.addColorStop(0.55, '#f59e0b');
        bg.addColorStop(0.8, '#d97706');
        bg.addColorStop(1, '#92400e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Swirling amber/ochre/gold dune bands
        const duneColors = ['#fde047', '#facc15', '#f59e0b', '#d97706', '#b45309', '#fef08a'];
        for (let i = 0; i < 12; i++) {
          drawWaveBand(
            10 + i * 10,
            4 + rng() * 5,
            1 + (i % 3),
            rng() * 6.28,
            5 + rng() * 6,
            duneColors[i % duneColors.length],
            0.52
          );
        }
        // Sandstone ridges
        for (let i = 0; i < 16; i++) {
          drawWrapEllipse(rng() * W, 18 + rng() * (H - 36), 14 + rng() * 22, 4 + rng() * 6, (rng() - 0.5) * 0.4, '#92400e', 0.42);
        }
        // Tiny sapphire oases
        for (let i = 0; i < 4; i++) {
          const ox = 24 + rng() * (W - 48);
          const oy = 32 + rng() * (H - 64);
          drawWrapEllipse(ox, oy, 7, 4.5, 0, '#22c55e', 0.72);
          drawWrapEllipse(ox, oy, 4.2, 2.6, 0, '#38bdf8', 0.95);
        }
      } else {
        // ocean
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0c4a6e');
        bg.addColorStop(0.28, '#0284c7');
        bg.addColorStop(0.55, '#0ea5e9');
        bg.addColorStop(0.82, '#0369a1');
        bg.addColorStop(1, '#082f49');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Turquoise shallow currents
        for (let i = 0; i < 10; i++) {
          drawWaveBand(14 + i * 11, 6, 2 + (i % 2), rng() * 6, 6, '#22d3ee', 0.25);
        }
        // Coral-pink & teal prismarine island archipelagos
        for (let i = 0; i < 14; i++) {
          const ix = rng() * W;
          const iy = 22 + rng() * (H - 44);
          const ir = 6 + rng() * 12;
          drawWrapEllipse(ix, iy, ir * 1.4, ir * 0.8, (rng() - 0.5) * 0.6, '#2dd4bf', 0.72);
          drawWrapEllipse(ix + 2, iy - 1, ir * 0.75, ir * 0.48, 0, rng() > 0.45 ? '#fb7185' : '#5eead4', 0.85);
        }
        // Glowing cyan sea-lantern reefs
        for (let i = 0; i < 16; i++) {
          drawWrapEllipse(rng() * W, 20 + rng() * (H - 40), 3.2, 2.2, 0, '#cffafe', 0.9);
        }
        // Soft cloud wisps
        for (let i = 0; i < 12; i++) {
          drawWrapEllipse(rng() * W, 14 + rng() * (H - 28), 16 + rng() * 24, 3 + rng() * 5, (rng() - 0.5) * 0.2, '#ffffff', 0.34);
        }
      }

      return off;
    }

    _updatePlanetPositions() {
      const baseR = clamp(Math.min(this.w * 0.055, this.h * 0.095), 34, 62);
      for (let i = 0; i < this._planets.length; i++) {
        const p = this._planets[i];
        const bob = Math.sin(this._elapsed * 1.15 + p.bobPhase) * 7;
        p.cx = this.w * p.xFrac - this._pointer.sx * 10;
        p.cy = this.h * p.yFrac + bob - this._pointer.sy * 6;
        p.r = baseR * p.sizeMult;
      }
    }

    _update(dt) {
      this._elapsed += dt;

      // Smooth pointer parallax
      const targetNx = this._pointer.active ? this._pointer.nx : 0;
      const targetNy = this._pointer.active ? this._pointer.ny : 0;
      this._pointer.sx = lerp(this._pointer.sx, targetNx, Math.min(1, dt * 4.5));
      this._pointer.sy = lerp(this._pointer.sy, targetNy, Math.min(1, dt * 4.5));

      // Rotate planets & animate hover scale
      const tr = this._transition;
      for (let i = 0; i < this._planets.length; i++) {
        const p = this._planets[i];
        const spinMult = tr && tr.planetId === p.id ? 2.15 : this._hoveredId === p.id ? 1.55 : 1.0;
        p.rot = (p.rot + p.rotSpeed * spinMult * dt) % (Math.PI * 2);
        const hoverTarget = !tr && this._hoveredId === p.id ? 1 : 0;
        p.hoverT = lerp(p.hoverT, hoverTarget, Math.min(1, dt * 9));
      }

      this._updatePlanetPositions();

      // Occasional shooting stars (idle state)
      if (!tr) {
        this._nextMeteorIn -= dt;
        if (this._nextMeteorIn <= 0) {
          this._nextMeteorIn = 3.2 + Math.random() * 4.5;
          const startX = this.w * (0.2 + Math.random() * 0.75);
          const startY = this.h * (0.04 + Math.random() * 0.32);
          const speed = 520 + Math.random() * 340;
          const angle = Math.PI * (0.68 + Math.random() * 0.16);
          this._shootingStars.push({
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.35
          });
        }
      }

      for (let i = this._shootingStars.length - 1; i >= 0; i--) {
        const m = this._shootingStars[i];
        m.life += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.life >= m.maxLife) {
          this._shootingStars.splice(i, 1);
        }
      }

      // Transition cinematic timeline (LUNA 3-phase entrance: 2.20s)
      if (tr) {
        tr.elapsed += dt;

        // Trigger backend world generation at >= 1.10s while hero shot holds
        if (!tr.startedRun && tr.elapsed >= LUNA_START_RUN_TIME) {
          tr.startedRun = true;
          if (tr.onStartRun) tr.onStartRun(tr.planetId);
        }

        // Complete transition at 2.20s and stop RAF completely
        if (!tr.completed && tr.elapsed >= tr.totalDuration) {
          tr.completed = true;
          const cb = tr.onComplete;
          this.stop();
          if (cb) cb();
        }
      }
    }

    _render() {
      const ctx = this.ctx;
      if (!ctx) return;

      const w = this.w;
      const h = this.h;
      const tr = this._transition;

      // Compute subtle deep-space camera push-in & exit fade during LUNA transition
      let camZoom = 1;
      const camFocusX = w * 0.5;
      const camFocusY = h * 0.5;
      let warpIntensity = 0;

      if (tr) {
        const t = tr.elapsed;
        const slowPush = easeInOutCubic(clamp(t / 1.90, 0, 1)) * 0.10;
        const exitPush = t > 1.90 ? easeInCubic(clamp((t - 1.90) / 0.30, 0, 1)) * 0.28 : 0;
        camZoom = 1 + slowPush + exitPush;
        warpIntensity = t > 1.90 ? easeInCubic(clamp((t - 1.90) / 0.30, 0, 1)) * 0.45 : 0;

        if (t > 1.90 && this.canvas) {
          const fadeT = easeInCubic(clamp((t - 1.90) / 0.30, 0, 1));
          this.canvas.style.opacity = String(clamp(1 - fadeT, 0, 1));
        }
      }

      // 1. Draw pre-baked Milky Way galaxy backdrop with subtle parallax/zoom
      ctx.save();
      if (this._bgCanvas) {
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(camZoom, camZoom);
        ctx.translate(
          -camFocusX - this._pointer.sx * 14,
          -camFocusY - this._pointer.sy * 10
        );
        ctx.drawImage(this._bgCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#030510';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // Dim Milky Way nebula smoothly into deep high-contrast starry space during LUNA transition
      if (tr) {
        const veilAlpha = 0.72 * easeOutCubic(clamp(tr.elapsed / 0.36, 0, 1));
        if (veilAlpha > 0.005) {
          ctx.fillStyle = `rgba(2, 4, 10, ${veilAlpha.toFixed(4)})`;
          ctx.fillRect(0, 0, w, h);
        }
      }

      // 2. Live twinkling foreground stars + subtle exit streaks
      this._renderForegroundStars(ctx, warpIntensity);

      // 3. Shooting stars
      if (this._shootingStars.length > 0) {
        this._renderShootingStars(ctx);
      }

      // 4. Orbital path linking the 5 planets (fades out quickly in Phase 1)
      const pathAlpha = tr ? Math.max(0, 1 - tr.elapsed / 0.25) : 1;
      if (pathAlpha > 0.01 && this._planets.length >= 2) {
        this._renderOrbitalPath(ctx, pathAlpha);
      }

      // 5. Render planets or LUNA 3-phase transition choreography
      if (!tr) {
        for (let i = 0; i < this._planets.length; i++) {
          const p = this._planets[i];
          const scale = 1 + 0.16 * p.hoverT;
          this._drawPlanet3D(ctx, p, p.cx, p.cy, p.r * scale, p.rot, 1, p.hoverT);
          this._drawPlanetLabel(ctx, p, p.cx, p.cy, p.r * scale, 1, p.hoverT);
        }
      } else {
        this._renderLunaTransition(ctx, tr);
      }
    }

    _renderForegroundStars(ctx, warpIntensity) {
      const w = this.w;
      const h = this.h;
      const cx = w * 0.5;
      const cy = h * 0.5;

      for (let i = 0; i < this._stars.length; i++) {
        const s = this._stars[i];
        const px = s.x * w - this._pointer.sx * 24 * s.depth;
        const py = s.y * h - this._pointer.sy * 18 * s.depth;
        const twinkle = 0.55 + 0.45 * Math.sin(this._elapsed * s.speed + s.phase);
        const alpha = clamp(s.baseAlpha * twinkle, 0.1, 1);

        if (warpIntensity > 0.03) {
          const dx = px - cx;
          const dy = py - cy;
          const dist = Math.max(12, Math.hypot(dx, dy));
          const streakLen = (18 + dist * 0.22) * warpIntensity * s.depth;
          const ux = dx / dist;
          const uy = dy / dist;

          ctx.strokeStyle = s.color;
          ctx.globalAlpha = alpha * (0.45 + 0.55 * warpIntensity);
          ctx.lineWidth = Math.max(1, s.r * 0.9);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + ux * streakLen, py + uy * streakLen);
          ctx.stroke();
        } else {
          ctx.fillStyle = s.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    _renderShootingStars(ctx) {
      for (let i = 0; i < this._shootingStars.length; i++) {
        const m = this._shootingStars[i];
        const t = m.life / m.maxLife;
        const alpha = Math.sin(clamp(t, 0, 1) * Math.PI) * 0.9;
        const tailX = m.x - m.vx * 0.11;
        const tailY = m.y - m.vy * 0.11;

        const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        g.addColorStop(0.35, `rgba(186, 230, 253, ${alpha * 0.65})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
    }

    _renderOrbitalPath(ctx, alpha) {
      const pts = this._planets;
      ctx.save();
      ctx.globalAlpha = alpha;

      // Smooth curve through the 5 planets
      const grad = ctx.createLinearGradient(pts[0].cx, pts[0].cy, pts[pts.length - 1].cx, pts[pts.length - 1].cy);
      grad.addColorStop(0, 'rgba(125, 211, 252, 0.24)');
      grad.addColorStop(0.25, 'rgba(249, 115, 22, 0.22)');
      grad.addColorStop(0.5, 'rgba(74, 222, 128, 0.24)');
      grad.addColorStop(0.75, 'rgba(250, 204, 21, 0.22)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.24)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -this._elapsed * 12;

      ctx.beginPath();
      ctx.moveTo(pts[0].cx, pts[0].cy);
      for (let i = 0; i < pts.length - 1; i++) {
        const cur = pts[i];
        const next = pts[i + 1];
        const midX = (cur.cx + next.cx) * 0.5;
        const midY = (cur.cy + next.cy) * 0.5;
        ctx.quadraticCurveTo(cur.cx, cur.cy, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.cx, last.cy);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.restore();
    }

    _drawRingHalf(ctx, p, cx, cy, R, frontHalf, alpha) {
      if (!p.hasRing) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(p.ringTilt);
      ctx.scale(1, 0.27);

      const startA = frontHalf ? 0 : Math.PI;
      const endA = frontHalf ? Math.PI : Math.PI * 2;

      // Outer translucent band
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.62, startA, endA);
      ctx.strokeStyle = hexToRgba(p.ringColor, 0.36);
      ctx.lineWidth = Math.max(4, R * 0.16);
      ctx.stroke();

      // Inner bright crisp ring
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.44, startA, endA);
      ctx.strokeStyle = hexToRgba(p.themeColor, 0.62);
      ctx.lineWidth = Math.max(2, R * 0.065);
      ctx.stroke();

      ctx.restore();
    }

    _drawPlanet3D(ctx, p, cx, cy, R, rotAngle, alpha, hoverT, opts) {
      if (alpha <= 0.01 || R <= 1) return;
      const lunaLight = !!(opts && opts.lunaLighting);
      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. Outer atmospheric halo
      const haloR = R * (lunaLight ? 1.36 : 1.42 + 0.16 * hoverT);
      const haloCx = lunaLight ? cx + R * 0.10 : cx;
      const haloCy = lunaLight ? cy - R * 0.10 : cy;
      const halo = ctx.createRadialGradient(haloCx, haloCy, R * 0.72, haloCx, haloCy, haloR);
      halo.addColorStop(0, hexToRgba(p.themeColor, lunaLight ? 0.30 : 0.36 + 0.2 * hoverT));
      halo.addColorStop(0.55, hexToRgba(p.themeColor, lunaLight ? 0.10 : 0.12 + 0.08 * hoverT));
      halo.addColorStop(1, hexToRgba(p.themeColor, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(haloCx, haloCy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Back half of planetary ring
      this._drawRingHalf(ctx, p, cx, cy, R, false, alpha);

      // 3. Clipped 3D rotating sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();

      // Base fill
      ctx.fillStyle = p.bgColor;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Seamless horizontally-scrolling procedural texture wrapped twice
      const tex = this._textures.get(p.id);
      if (tex) {
        const texW = R * 4;
        const texH = R * 2;
        const u = ((rotAngle / (Math.PI * 2)) % 1 + 1) % 1;
        const startX = cx - R - u * texW;
        ctx.drawImage(tex, startX, cy - R, texW, texH);
        ctx.drawImage(tex, startX + texW, cy - R, texW, texH);
      }

      if (lunaLight) {
        // LUNA dramatic right/upper-right lighting motivated by the glowing white title behind/right of it
        const spec = ctx.createRadialGradient(
          cx + R * 0.46,
          cy - R * 0.28,
          R * 0.04,
          cx + R * 0.34,
          cy - R * 0.20,
          R * 0.98
        );
        spec.addColorStop(0, 'rgba(255, 255, 255, 0.54)');
        spec.addColorStop(0.32, 'rgba(255, 255, 255, 0.18)');
        spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = spec;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

        // Crisp dark crescent shadow on the left/lower-left rim
        const shadow = ctx.createRadialGradient(
          cx + R * 0.54,
          cy - R * 0.24,
          R * 0.22,
          cx + R * 0.30,
          cy - R * 0.14,
          R * 1.14
        );
        shadow.addColorStop(0, 'rgba(2, 4, 12, 0)');
        shadow.addColorStop(0.42, 'rgba(2, 4, 12, 0.08)');
        shadow.addColorStop(0.64, 'rgba(2, 4, 12, 0.68)');
        shadow.addColorStop(0.82, 'rgba(1, 2, 8, 0.92)');
        shadow.addColorStop(1, 'rgba(1, 2, 6, 0.97)');
        ctx.fillStyle = shadow;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

        // Strong luminous right/upper-right rim crescent catching the title's white glow
        const rim = ctx.createRadialGradient(cx + R * 0.22, cy - R * 0.10, R * 0.72, cx, cy, R);
        rim.addColorStop(0, hexToRgba(p.themeColor, 0));
        rim.addColorStop(0.76, hexToRgba(p.ringColor, 0.16));
        rim.addColorStop(0.93, 'rgba(255, 255, 255, 0.55)');
        rim.addColorStop(1, 'rgba(255, 255, 255, 0.78)');
        ctx.fillStyle = rim;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      } else {
        // Upper-left sunlit specular highlight
        const spec = ctx.createRadialGradient(
          cx - R * 0.36,
          cy - R * 0.36,
          R * 0.05,
          cx - R * 0.22,
          cy - R * 0.22,
          R * 1.05
        );
        spec.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
        spec.addColorStop(0.32, 'rgba(255, 255, 255, 0.09)');
        spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = spec;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

        // Lower-right deep curved terminator shadow for true 3D volume
        const shadow = ctx.createRadialGradient(
          cx - R * 0.34,
          cy - R * 0.30,
          R * 0.38,
          cx - R * 0.12,
          cy - R * 0.10,
          R * 1.18
        );
        shadow.addColorStop(0, 'rgba(2, 5, 16, 0)');
        shadow.addColorStop(0.56, 'rgba(2, 5, 16, 0.14)');
        shadow.addColorStop(0.78, 'rgba(2, 5, 16, 0.54)');
        shadow.addColorStop(1, 'rgba(1, 3, 10, 0.90)');
        ctx.fillStyle = shadow;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

        // Atmospheric Fresnel rim glow inside sphere edge
        const rim = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
        rim.addColorStop(0, hexToRgba(p.themeColor, 0));
        rim.addColorStop(0.76, hexToRgba(p.themeColor, 0.16));
        rim.addColorStop(0.94, hexToRgba(p.ringColor, 0.48));
        rim.addColorStop(1, hexToRgba('#ffffff', 0.42));
        ctx.fillStyle = rim;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      }

      ctx.restore(); // end sphere clip

      // 4. Front half of planetary ring
      this._drawRingHalf(ctx, p, cx, cy, R, true, alpha);

      // 5. Hover orbital reticle ring
      if (hoverT > 0.02) {
        ctx.save();
        ctx.globalAlpha = alpha * hoverT;
        ctx.translate(cx, cy);
        ctx.rotate(this._elapsed * 0.55);

        const retR = R * 1.24;
        ctx.strokeStyle = hexToRgba(p.ringColor, 0.85);
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, retR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 4 subtle targeting ticks
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (retR - 5), Math.sin(a) * (retR - 5));
          ctx.lineTo(Math.cos(a) * (retR + 7), Math.sin(a) * (retR + 7));
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    }

    _drawPlanetLabel(ctx, p, cx, cy, R, alpha, hoverT) {
      if (alpha <= 0.02) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      const nameY = cy + R + 18;
      ctx.font = '800 16px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(p.name, cx, nameY);

      ctx.font = '600 12px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = p.themeColor;
      ctx.shadowBlur = 8;
      ctx.fillText(p.subtitle, cx, nameY + 23);

      // Hover cue '点击跃迁'
      if (hoverT > 0.05) {
        ctx.globalAlpha = alpha * hoverT;
        const pillY = nameY + 46;
        const pillW = 84;
        const pillH = 24;
        ctx.shadowBlur = 14;
        ctx.shadowColor = hexToRgba(p.themeColor, 0.7);
        ctx.fillStyle = hexToRgba(p.themeColor, 0.22);
        ctx.strokeStyle = hexToRgba(p.ringColor, 0.9);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(cx - pillW * 0.5, pillY, pillW, pillH, 12);
        } else {
          ctx.rect(cx - pillW * 0.5, pillY, pillW, pillH);
        }
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.font = '700 12px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('点击跃迁', cx, pillY + 5);
      }

      ctx.restore();
    }

    _drawLuna3DTitle(ctx, titleText, x, y, fontSize, scaleX, scaleY, skewY, rot, extrudeX, extrudeY, alpha, themeColor) {
      if (alpha <= 0.01) return;
      const chars = Array.from(titleText);
      const step = fontSize * 1.14;
      const startOffset = -((chars.length - 1) * step) * 0.5;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.transform(scaleX, skewY, 0, scaleY, 0, 0);

      // Subtle radiant backdrop bloom behind the title (no slow shadowBlur)
      const bloomRx = Math.max(fontSize * 2.7, step * chars.length * 0.62);
      const bloomRy = fontSize * 0.95;
      ctx.save();
      ctx.scale(1, bloomRy / bloomRx);
      const bloom = ctx.createRadialGradient(0, 0, bloomRx * 0.08, 0, 0, bloomRx);
      bloom.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
      bloom.addColorStop(0.45, hexToRgba(themeColor || '#bae6fd', 0.09));
      bloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(0, 0, bloomRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.font = `900 ${Math.round(fontSize)}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      const drawTrackedText = (ox, oy, mode) => {
        for (let i = 0; i < chars.length; i++) {
          const cx = startOffset + i * step + ox;
          if (mode === 'stroke') {
            ctx.strokeText(chars[i], cx, oy);
          } else {
            ctx.fillText(chars[i], cx, oy);
          }
        }
      };

      // Multi-layer stacked silver-white 3D extrusion depth behind the front face
      const layers = 8;
      for (let k = layers; k >= 1; k--) {
        const frac = k / layers;
        const ox = extrudeX * frac;
        const oy = extrudeY * frac;
        const shade = Math.round(lerp(226, 138, frac));
        const blueShift = Math.min(255, shade + 16);
        ctx.fillStyle = `rgba(${shade}, ${shade + 6}, ${blueShift}, ${(0.92 - frac * 0.28).toFixed(3)})`;
        drawTrackedText(ox, oy, 'fill');
      }

      // Layered translucent outer halo strokes (radiant white glow without shadowBlur)
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.09)';
      ctx.lineWidth = fontSize * 0.20;
      drawTrackedText(0, 0, 'stroke');

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.17)';
      ctx.lineWidth = fontSize * 0.10;
      drawTrackedText(0, 0, 'stroke');

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = fontSize * 0.036;
      drawTrackedText(0, 0, 'stroke');

      // Crisp pure-white luminous front face
      const faceGrad = ctx.createLinearGradient(0, -fontSize * 0.52, 0, fontSize * 0.52);
      faceGrad.addColorStop(0, '#ffffff');
      faceGrad.addColorStop(0.55, '#f8fafc');
      faceGrad.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = faceGrad;
      drawTrackedText(0, 0, 'fill');

      ctx.restore();
    }

    _renderLunaTransition(ctx, tr) {
      const w = this.w;
      const h = this.h;
      const t = tr.elapsed;
      const minDim = Math.min(w, h);

      // 1. Fade out all 5 galaxy-slot planets cleanly in Phase 1 (0.00s -> 0.25s)
      const othersFade = 1 - easeOutCubic(clamp(t / 0.25, 0, 1));
      if (othersFade > 0.01) {
        for (let i = 0; i < this._planets.length; i++) {
          const p = this._planets[i];
          const isClicked = p.id === tr.planetId;
          const fade = isClicked ? 1 - easeOutCubic(clamp(t / 0.28, 0, 1)) : othersFade;
          if (fade <= 0.01) continue;
          const scale = isClicked ? lerp(1, 0.72, 1 - fade) : lerp(1, 0.86, 1 - fade);
          this._drawPlanet3D(ctx, p, p.cx, p.cy, p.r * scale, p.rot, fade, 0);
          this._drawPlanetLabel(ctx, p, p.cx, p.cy, p.r * scale, fade, 0);
        }
      }

      // 2. Compute 3D extruded serif title transform across all 3 phases
      const fontSize = clamp(Math.min(w * 0.11, h * 0.19), 52, 136);
      const charsCount = Math.max(1, Array.from(tr.title).length);
      const step = fontSize * 1.14;
      const firstCharOffset = -((charsCount - 1) * step) * 0.5;

      // Phase 1 (0.00s -> 0.45s): swoop from lower-right, arc slightly high at ~0.32s, level dead-center at 0.45s
      const p1 = clamp(t / 0.45, 0, 1);
      const e1 = easeOutCubic(p1);
      const persp = 1 - e1;

      const titleX = lerp(w * 0.76, w * 0.50, e1);
      const titleY = lerp(h * 0.66, h * 0.50, e1) - Math.sin(p1 * Math.PI) * (h * 0.058);

      // Phase 3 (1.35s -> 1.90s dolly-in, 1.90s -> 2.20s forward zoom/fade)
      const dollyT = t > 1.35 ? easeInOutCubic(clamp((t - 1.35) / 0.55, 0, 1)) : 0;
      const exitT = t > 1.90 ? easeInCubic(clamp((t - 1.90) / 0.30, 0, 1)) : 0;

      const titleBaseScale = lerp(0.56, 1.0, e1) * (1 + 0.14 * dollyT + 0.18 * exitT);
      const titleScaleX = titleBaseScale * lerp(1.0, 0.74, persp);
      const titleScaleY = titleBaseScale;
      const titleSkewY = -0.24 * persp;
      const titleRot = -0.14 * persp;
      const extrudeX = -11 * persp - 2.6;
      const extrudeY = 6.5 * persp + 3.2;
      const titleAlpha = easeOutCubic(clamp(t / 0.15, 0, 1));

      // 3. Compute Phase 2 & 3 left-side semicircular planet orbit (behind -> in front, ultra-clean, no drawn trail)
      // Emerges around 12 o'clock above the title (depthZ < 0), sweeps counter-clockwise through 9 o'clock far-left
      // at ~0.75s (crossing depthZ = 0), and curves into 7-8 o'clock foreground overlapping ~70% of the first character.
      let planetVisible = false;
      let planetBehind = true;
      let planetX = 0;
      let planetY = 0;
      let planetR = minDim * 0.055;
      let planetAlpha = 0;

      if (t >= 0.42) {
        planetVisible = true;
        const p2 = clamp((t - 0.45) / 0.90, 0, 1);
        const phiStart = 0.54 * Math.PI;
        const phiEnd = 1.44 * Math.PI;
        // Smooth ease so at t = 0.75s (p2 = 1/3), phi hits exact PI (9 o'clock crossing)
        const arcS = 1 - Math.pow(1 - p2, 1.765);
        const phiNow = lerp(phiStart, phiEnd, arcS);

        // Depth: negative (< 0) behind title on upper half, positive (> 0) in front after 9 o'clock crossing
        const depthZ = -Math.sin(phiNow);
        planetBehind = depthZ < 0;

        const firstCharX = w * 0.50 + firstCharOffset;
        const orbitCx = firstCharX + fontSize * 0.06;
        const orbitCy = h * 0.50 - fontSize * 0.04;
        const orbitRx = Math.max(fontSize * 1.48, Math.min(w * 0.18, 220));
        const orbitRy = fontSize * 0.62;

        const baseX = orbitCx + Math.cos(phiNow) * orbitRx;
        const baseY = orbitCy - Math.sin(phiNow) * orbitRy;

        // Radius grows smoothly from distant 0.055 to prominent foreground 0.195
        const rEase = lerp(easeInOutCubic(p2), p2 * p2, 0.25);
        const baseR = lerp(minDim * 0.055, minDim * 0.195, rEase);

        // Phase 3 stronger foreground parallax push-in (scale 1.0 -> 1.26, slight lower-left drift)
        const fgScale = 1 + 0.26 * dollyT + 0.26 * exitT;
        const driftX = -(w * 0.034) * dollyT - (w * 0.055) * exitT;
        const driftY = (h * 0.028) * dollyT + (h * 0.045) * exitT;

        planetX = baseX + driftX;
        planetY = baseY + driftY;
        planetR = baseR * fgScale;
        planetAlpha = easeOutCubic(clamp((t - 0.42) / 0.12, 0, 1));
      }

      // 4. Depth-sorted draw order:
      //    If planet is BEHIND title (depthZ < 0), draw planet BEFORE title.
      if (planetVisible && planetBehind) {
        this._drawPlanet3D(ctx, tr.planet, planetX, planetY, planetR, tr.planet.rot, planetAlpha, 0, { lunaLighting: true });
      }

      // 5. Draw giant glowing 3D extruded serif title
      this._drawLuna3DTitle(
        ctx,
        tr.title,
        titleX,
        titleY,
        fontSize,
        titleScaleX,
        titleScaleY,
        titleSkewY,
        titleRot,
        extrudeX,
        extrudeY,
        titleAlpha,
        tr.planet.themeColor
      );

      // 6. Subtle cosmic subtitle beneath the right half of the title (Phase 3 hero hold)
      if (t >= 1.25) {
        const subAlpha = easeOutCubic(clamp((t - 1.25) / 0.28, 0, 1)) * (1 - exitT * 0.85);
        if (subAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = subAlpha;
          ctx.translate(w * 0.50, h * 0.50);
          ctx.scale(1 + 0.14 * dollyT + 0.18 * exitT, 1 + 0.14 * dollyT + 0.18 * exitT);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';

          const subX = step * 0.12;
          const subY = fontSize * 0.66;
          const subText = `${tr.code}  ·  正在降落`;

          ctx.font = `600 ${Math.round(clamp(fontSize * 0.14, 12, 18))}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
          ctx.fillStyle = hexToRgba(tr.planet.ringColor || '#e0f2fe', 0.88);
          ctx.fillText(subText, subX, subY);
          ctx.restore();
        }
      }

      // 7. If planet is IN FRONT of title (depthZ >= 0), draw planet AFTER title so it overlaps ~70% of first character
      if (planetVisible && !planetBehind) {
        this._drawPlanet3D(ctx, tr.planet, planetX, planetY, planetR, tr.planet.rot, planetAlpha, 0, { lunaLighting: true });
      }

      // 8. Luminous forward zoom veil during final 1.90s -> 2.20s map entry
      if (exitT > 0.01) {
        const flashAlpha = exitT * 0.28;
        const veilGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, minDim * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        veilGrad.addColorStop(0, `rgba(255, 255, 255, ${(flashAlpha * 1.2).toFixed(4)})`);
        veilGrad.addColorStop(0.55, hexToRgba(tr.planet.ringColor || '#e0f2fe', flashAlpha * 0.65));
        veilGrad.addColorStop(1, 'rgba(2, 4, 12, 0)');
        ctx.fillStyle = veilGrad;
        ctx.fillRect(0, 0, w, h);
      }
    }
  }

  global.GalaxyScene = new GalaxySceneController();
})(window);
