(function (global) {
  function hash2(x, y, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function shadeHex(hex, delta) {
    const num = parseInt(hex.slice(1), 16);
    let r = ((num >> 16) & 255) + delta;
    let g = ((num >> 8) & 255) + delta;
    let b = (num & 255) + delta;
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    return `rgb(${r},${g},${b})`;
  }

  const ISO = {
    TILE_W: 64,
    TILE_H: 32,
    BLOCK_H: 26, // 1.0 world Z = 26px vertical height (matches cube side)
    sprites: {},

    project(wx, wy, wz, cam, cw, ch) {
      const sx = (wx - wy) * (this.TILE_W * 0.5) - cam.x + cw * 0.5;
      const sy = (wx + wy) * (this.TILE_H * 0.5) - wz * this.BLOCK_H - cam.y + ch * 0.5;
      return { x: sx, y: sy };
    },

    unproject(sx, sy, wz, cam, cw, ch) {
      const dx = sx - cw * 0.5 + cam.x;
      const dy = sy - ch * 0.5 + cam.y + wz * this.BLOCK_H;
      const hw = this.TILE_W * 0.5;
      const hh = this.TILE_H * 0.5;
      return {
        x: (dx / hw + dy / hh) * 0.5,
        y: (dy / hh - dx / hw) * 0.5
      };
    },

    initBlockSprites() {
      if (Object.keys(this.sprites).length > 0) return;

      const defs = {
        grass: { top: '#5da63e', side: '#83593a', sideTopBand: '#569c38', seed: 11, noise: 18 },
        grass_dark: { top: '#4b8f34', side: '#7a5235', sideTopBand: '#45852e', seed: 12, noise: 18 },
        dirt: { top: '#83593a', side: '#754e32', seed: 13, noise: 16 },
        stone: { top: '#8b9199', side: '#727880', seed: 14, noise: 20, cracks: true },
        cobble: { top: '#7f858d', side: '#686e75', seed: 15, noise: 28, cracks: true },
        sand: { top: '#e2cf8d', side: '#d3be78', seed: 16, noise: 14 },
        sandstone: { top: '#d8c27a', side: '#c5ad63', sideTopBand: '#e5d393', seed: 17, noise: 14 },
        snow: { top: '#eef6fb', side: '#7f573b', sideTopBand: '#e6f2f9', seed: 18, noise: 10 },
        ice: { top: '#7dd3fc', side: '#38bdf8', seed: 19, noise: 14, glossy: true },
        netherrack: { top: '#7c2d2d', side: '#642121', seed: 20, noise: 22 },
        basalt: { top: '#474652', side: '#353440', seed: 21, noise: 18 },
        obsidian: { top: '#2b1e3d', side: '#1e142d', seed: 22, noise: 18, ore: '#9333ea' },
        water: { top: '#2589d8', side: '#1b6db0', seed: 23, noise: 12, flatRatio: 0.72, glossy: true },
        lava: { top: '#f97316', side: '#dc2626', seed: 24, noise: 28, flatRatio: 0.74, ore: '#fde047' },
        sand_wet: { top: '#d8be7c', side: '#b89f61', seed: 25, noise: 12 },
        coral_reef: { top: '#fb7185', side: '#be123c', sideTopBand: '#fda4af', seed: 26, noise: 22, ore: '#fde047' },
        prismarine: { top: '#2dd4bf', side: '#0f766e', sideTopBand: '#5eead4', seed: 27, noise: 18, glossy: true },
        sea_lantern: { top: '#a5f3fc', side: '#38bdf8', sideTopBand: '#e0f2fe', seed: 28, noise: 10, ore: '#ffffff', glossy: true },
        cactus: { top: '#3a8c3c', side: '#2e7531', seed: 29, noise: 20, bark: true },
        diamond_ore: { top: '#808790', side: '#6c727a', seed: 30, noise: 18, ore: '#38e8ff' },
        gold_ore: { top: '#808790', side: '#6c727a', seed: 31, noise: 18, ore: '#facc15' },
        chest: { top: '#b87630', side: '#945a20', sideTopBand: '#7a4716', seed: 32, noise: 12, chestLatch: true },
        flower_red: { top: '#5da63e', side: '#83593a', sideTopBand: '#569c38', seed: 33, noise: 15, flower: '#f43f5e' },
        flower_yellow: { top: '#5da63e', side: '#83593a', sideTopBand: '#569c38', seed: 34, noise: 15, flower: '#facc15' },
        xp_block_s: { top: '#4ade80', side: '#16a34a', sideTopBand: '#86efac', seed: 41, noise: 16, ore: '#ecfccb', glossy: true },
        xp_block_m: { top: '#38bdf8', side: '#0284c7', sideTopBand: '#bae6fd', seed: 42, noise: 16, ore: '#e0f2fe', glossy: true },
        xp_block_l: { top: '#c084fc', side: '#7e22ce', sideTopBand: '#f5d0fe', seed: 43, noise: 18, ore: '#fef08a', glossy: true }
      };

      for (const [id, cfg] of Object.entries(defs)) {
        this.sprites[id] = this._bakeCubeSprite(cfg);
      }

      // Pre-bake a single reusable soft black ellipse shadow sprite (eliminates per-entity path rasterization)
      const shCanvas = document.createElement('canvas');
      shCanvas.width = 64;
      shCanvas.height = 32;
      const shCtx = shCanvas.getContext('2d');
      shCtx.fillStyle = '#000000';
      shCtx.beginPath();
      shCtx.ellipse(32, 16, 30, 14, 0, 0, Math.PI * 2);
      shCtx.fill();
      this._shadowCanvas = shCanvas;
    },

    _bakeCubeSprite(cfg) {
      const w = this.TILE_W + 2; // 66
      const bh = Math.round(this.BLOCK_H * (cfg.flatRatio || 1));
      const h = this.TILE_H + bh + 4;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      const cx = w * 0.5;
      const topY = 2;
      const hw = this.TILE_W * 0.5;
      const hh = this.TILE_H * 0.5;
      const grid = 8;

      const fillQuad = (p0, p1, p2, p3, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.fill();
      };

      // Helper for bilinear mapping onto isometric faces
      const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const bilerp = (p00, p10, p11, p01, u, v) => {
        const top = lerp2(p00, p10, u);
        const bot = lerp2(p01, p11, u);
        return lerp2(top, bot, v);
      };

      const t0 = [cx, topY];
      const t1 = [cx + hw, topY + hh];
      const t2 = [cx, topY + this.TILE_H];
      const t3 = [cx - hw, topY + hh];

      const b1 = [t1[0], t1[1] + bh];
      const b2 = [t2[0], t2[1] + bh];
      const b3 = [t3[0], t3[1] + bh];

      // Base fills so sub-pixel seams never bleed through
      fillQuad(t0, t1, t2, t3, cfg.top);
      fillQuad(t3, t2, b2, b3, shadeHex(cfg.side, -8));
      fillQuad(t2, t1, b1, b2, shadeHex(cfg.side, -26));

      // Draw crisp 8x8 Minecraft pixel tiles on TOP face
      for (let u = 0; u < grid; u++) {
        for (let v = 0; v < grid; v++) {
          const rnd = hash2(u, v, cfg.seed);
          let col = shadeHex(cfg.top, Math.round((rnd - 0.5) * cfg.noise * 2));
          if (cfg.ore && rnd > 0.84) col = cfg.ore;
          if (cfg.glossy && (u + v === 4 || u + v === 5)) col = shadeHex(cfg.top, 26);
          if (cfg.cracks && (u === 3 || v === 4) && rnd < 0.35) col = shadeHex(cfg.top, -28);

          const p00 = bilerp(t0, t1, t2, t3, u / grid, v / grid);
          const p10 = bilerp(t0, t1, t2, t3, (u + 1) / grid, v / grid);
          const p11 = bilerp(t0, t1, t2, t3, (u + 1) / grid, (v + 1) / grid);
          const p01 = bilerp(t0, t1, t2, t3, u / grid, (v + 1) / grid);
          fillQuad(p00, p10, p11, p01, col);
        }
      }

      // Draw LEFT face (west-south)
      for (let u = 0; u < grid; u++) {
        for (let v = 0; v < grid; v++) {
          const rnd = hash2(u + 20, v, cfg.seed);
          let base = cfg.side;
          if (cfg.sideTopBand && (v === 0 || (v === 1 && rnd > 0.35))) {
            base = cfg.sideTopBand;
          }
          let delta = Math.round((rnd - 0.5) * cfg.noise * 2) - 8;
          if (cfg.bark) delta += (u % 2 === 0 ? -12 : 8);
          let col = shadeHex(base, delta);
          if (cfg.ore && v >= 2 && rnd > 0.84) col = cfg.ore;
          if (cfg.chestLatch && v === 2 && (u === 3 || u === 4)) col = '#fde047';
          if (cfg.chestLatch && v === 3 && (u === 3 || u === 4)) col = '#d97706';

          const p00 = bilerp(t3, t2, b2, b3, u / grid, v / grid);
          const p10 = bilerp(t3, t2, b2, b3, (u + 1) / grid, v / grid);
          const p11 = bilerp(t3, t2, b2, b3, (u + 1) / grid, (v + 1) / grid);
          const p01 = bilerp(t3, t2, b2, b3, u / grid, (v + 1) / grid);
          fillQuad(p00, p10, p11, p01, col);
        }
      }

      // Draw RIGHT face (east-south, deeper shadow for strong 2.5D readability)
      for (let u = 0; u < grid; u++) {
        for (let v = 0; v < grid; v++) {
          const rnd = hash2(u + 40, v, cfg.seed);
          let base = cfg.side;
          if (cfg.sideTopBand && (v === 0 || (v === 1 && rnd > 0.4))) {
            base = cfg.sideTopBand;
          }
          let delta = Math.round((rnd - 0.5) * cfg.noise * 2) - 28;
          if (cfg.bark) delta += (u % 2 === 0 ? -10 : 8);
          let col = shadeHex(base, delta);
          if (cfg.ore && v >= 2 && rnd > 0.85) col = cfg.ore;

          const p00 = bilerp(t2, t1, b1, b2, u / grid, v / grid);
          const p10 = bilerp(t2, t1, b1, b2, (u + 1) / grid, v / grid);
          const p11 = bilerp(t2, t1, b1, b2, (u + 1) / grid, (v + 1) / grid);
          const p01 = bilerp(t2, t1, b1, b2, u / grid, (v + 1) / grid);
          fillQuad(p00, p10, p11, p01, col);
        }
      }

      // Subtle bevel edge highlight on top ridges
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(t3[0], t3[1]);
      ctx.lineTo(t0[0], t0[1]);
      ctx.lineTo(t1[0], t1[1]);
      ctx.stroke();

      // Tiny voxel flower decoration if applicable
      if (cfg.flower) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(cx - 1, topY + hh - 7, 2, 7);
        ctx.fillStyle = cfg.flower;
        ctx.fillRect(cx - 3, topY + hh - 10, 6, 4);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(cx - 1, topY + hh - 9, 2, 2);
      }

      return { canvas, cx, topY, bh };
    },

    /**
     * Draw a pre-baked Minecraft voxel block occupying tile (ix, iy) at top elevation wz
     */
    drawBlock(ctx, spriteId, ix, iy, wz, cam, cw, ch) {
      const sp = this.sprites[spriteId] || this.sprites.grass;
      const sx = (ix - iy) * 32 - cam.x + cw * 0.5;
      const sy = (ix + iy) * 16 - wz * 26 - cam.y + ch * 0.5;
      ctx.drawImage(sp.canvas, Math.round(sx - sp.cx), Math.round(sy - sp.topY));
    },

    drawShadow(ctx, wx, wy, wz, radius, cam, cw, ch, alpha = 0.42) {
      const sx = (wx - wy) * 32 - cam.x + cw * 0.5;
      const sy = (wx + wy) * 16 - (wz + 0.02) * 26 - cam.y + ch * 0.5;
      const rx = radius * 39.68;
      const ry = radius * 19.84;
      if (this._shadowCanvas) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(this._shadowCanvas, (sx - rx) | 0, (sy - ry) | 0, (rx * 2 + 0.5) | 0, (ry * 2 + 0.5) | 0);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    },

    drawGroundRing(ctx, wx, wy, wz, radius, cam, cw, ch, strokeStyle, lineWidth = 2, fillStyle = null) {
      const center = this.project(wx, wy, wz + 0.04, cam, cw, ch);
      const rx = radius * this.TILE_W * 0.707;
      const ry = radius * this.TILE_H * 0.707;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
      ctx.restore();
    },

    /**
     * Draw Player "大肥鱼" chibi sprite with true 2.5D shadow, jump squash-stretch, facing flip & purple katana
     */
    drawVoxelHero(ctx, p, cam, cw, ch, time) {
      if (global.HeroRig) {
        global.HeroRig.draw(ctx, p, cam, cw, ch, time);
        return;
      }

      const airHeight = Math.max(0, p.z - (p.groundZ || 1));
      const shadowScale = Math.max(0.45, 1 - airHeight * 0.22);
      const shadowAlpha = Math.max(0.16, 0.48 - airHeight * 0.1);
      this.drawShadow(ctx, p.x, p.y, p.groundZ || 1, 0.48 * shadowScale, cam, cw, ch, shadowAlpha);

      const isHaste = p.hasteTimer > 0;
      if (isHaste || p.invulnTimer > 0) {
        this.drawGroundRing(
          ctx,
          p.x,
          p.y,
          p.groundZ || 1,
          0.68 + Math.sin(time * 14) * 0.05,
          cam,
          cw,
          ch,
          isHaste ? 'rgba(56, 232, 255, 0.92)' : 'rgba(216, 180, 254, 0.92)',
          2.4,
          isHaste ? 'rgba(56, 232, 255, 0.16)' : 'rgba(168, 85, 247, 0.16)'
        );
      }

      const runBob = p.onGround && p.moving ? Math.abs(Math.sin(time * 14)) * 0.12 : 0;
      const pos = this.project(p.x, p.y, p.z + runBob, cam, cw, ch);
      const aimPos = this.project(p.x + p.aimX, p.y + p.aimY, p.z, cam, cw, ch);
      const aimAng = Math.atan2(aimPos.y - pos.y, aimPos.x - pos.x);
      const facingLeft = p.facingLeft;

      // Dynamic squash & stretch for jumping/landing juice
      let sx = 1;
      let sy = 1;
      if (!p.onGround) {
        const stretch = Math.min(0.22, Math.abs(p.vz) * 0.02);
        sx = 1 - stretch * 0.55;
        sy = 1 + stretch;
      } else if (p.squash > 0) {
        sx = 1 + p.squash * 0.28;
        sy = 1 - p.squash * 0.24;
      }

      const tilt = p.onGround && p.moving ? Math.sin(time * 14) * 0.07 : 0;

      ctx.save();
      ctx.translate(Math.round(pos.x), Math.round(pos.y));

      // Draw purple katana behind/beside 大肥鱼 aiming toward cursor
      const swX = Math.cos(aimAng) * 20;
      const swY = -28 + Math.sin(aimAng) * 10;
      ctx.save();
      ctx.translate(swX, swY);
      ctx.rotate(aimAng + Math.PI * 0.28);
      ctx.fillStyle = '#3b0764';
      ctx.fillRect(-2, 5, 4, 8);
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(-6, 3, 12, 2.5);
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(-2.2, 3);
      ctx.lineTo(2.2, 3);
      ctx.lineTo(1.5, -22);
      ctx.lineTo(0, -27);
      ctx.lineTo(-2.0, -20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fdf4ff';
      ctx.fillRect(-0.8, -22, 1.6, 22);
      ctx.restore();

      // Draw 大肥鱼 chibi sprite
      ctx.rotate(tilt);
      ctx.scale(facingLeft ? -sx : sx, sy);

      if (global.ASSETS && global.ASSETS.heroReady) {
        const img = p.hitFlash > 0
          ? global.ASSETS.getWhiteFlashCanvas('hero_fish', global.ASSETS.heroImg)
          : global.ASSETS.heroImg;
        const drawH = 68;
        const drawW = Math.round((img.width / img.height) * drawH);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, -drawW * 0.5, -drawH + 6, drawW, drawH);
      } else {
        // Fallback while image loads
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, -28, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },

    /**
     * Anime-style Purple Constellation Katana Slash VFX (inspired by user's Image 3, rendered in radiant Purple!)
     * Features:
     * 1. Deep void-violet tapered crescent wake ribbon
     * 2. Faceted crystalline magenta/purple shimmer panels along the arc
     * 3. Razor-bright white-lavender neon outer cutting edge
     * 4. Connected glowing constellation energy lines + bright ice-white star nodes + 4-point sparkles
     */
    drawPurpleConstellationSlash(ctx, sl, cam, cw, ch) {
      const progress = 1 - Math.max(0, sl.life / sl.maxLife);
      const alpha = sl.life / sl.maxLife;
      const easeOut = 1 - Math.pow(1 - progress, 3);

      const pCenter = this.project(sl.x, sl.y, sl.z, cam, cw, ch);
      const pAim = this.project(sl.x + Math.cos(sl.angle), sl.y + Math.sin(sl.angle), sl.z, cam, cw, ch);
      const sAng = Math.atan2(pAim.y - pCenter.y, pAim.x - pCenter.x);

      const rx = sl.range * this.TILE_W * 0.72;
      const ry = sl.range * this.TILE_H * 0.86;
      const halfArc = sl.arc * 0.62;
      const dir = sl.flip ? -1 : 1;

      const startAng = sAng - dir * halfArc;
      const endAng = sAng + dir * halfArc;
      // Head sweeps quickly forward; tail lags behind for dramatic tapered blade ribbon
      const headT = Math.min(1, easeOut * 1.18);
      const tailT = Math.max(0, (progress - 0.16) * 1.15);
      const curStart = startAng + (endAng - startAng) * tailT;
      const curEnd = startAng + (endAng - startAng) * headT;

      const steps = 14;
      const outerPts = [];
      const midPts = [];
      const innerPts = [];

      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = curStart + (curEnd - curStart) * u;
        // Tapered crescent thickness: razor thin at ends, thick dramatic sweep near the leading curve
        const thickness = Math.sin(u * Math.PI) * (0.42 + 0.22 * u);
        const outerScale = 1.0 + Math.sin(u * Math.PI) * 0.08;
        const innerScale = Math.max(0.32, outerScale - thickness);
        const midScale = innerScale + (outerScale - innerScale) * 0.58;

        outerPts.push([Math.cos(a) * rx * outerScale, Math.sin(a) * ry * outerScale]);
        midPts.push([Math.cos(a) * rx * midScale, Math.sin(a) * ry * midScale]);
        innerPts.push([Math.cos(a) * rx * innerScale, Math.sin(a) * ry * innerScale]);
      }

      ctx.save();
      ctx.translate(pCenter.x, pCenter.y);

      // Layer 1: Dark Void-Purple Sweeping Wake Ribbon (dramatic contrast like reference image)
      ctx.save();
      ctx.globalAlpha = alpha * 0.84;
      const wakeGrad = ctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx * 1.15);
      wakeGrad.addColorStop(0, 'rgba(18, 5, 34, 0.15)');
      wakeGrad.addColorStop(0.55, 'rgba(46, 16, 101, 0.85)');
      wakeGrad.addColorStop(0.88, 'rgba(147, 51, 234, 0.92)');
      wakeGrad.addColorStop(1, 'rgba(217, 70, 239, 0.95)');
      ctx.fillStyle = wakeGrad;
      ctx.beginPath();
      ctx.moveTo(outerPts[0][0], outerPts[0][1]);
      for (let i = 1; i <= steps; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
      for (let i = steps; i >= 0; i--) ctx.lineTo(innerPts[i][0], innerPts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Layer 2: Faceted Crystalline Purple/Magenta Shards inside the crescent blade
      const facetPalette = [
        'rgba(168, 85, 247, 0.72)',
        'rgba(217, 70, 239, 0.78)',
        'rgba(192, 132, 252, 0.82)',
        'rgba(126, 34, 206, 0.7)',
        'rgba(232, 121, 249, 0.85)'
      ];
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      for (let i = 1; i < steps - 1; i++) {
        ctx.fillStyle = facetPalette[(i + (sl.seed || 0)) % facetPalette.length];
        ctx.beginPath();
        ctx.moveTo(outerPts[i][0], outerPts[i][1]);
        ctx.lineTo(outerPts[i + 1][0], outerPts[i + 1][1]);
        ctx.lineTo(midPts[i + 1][0], midPts[i + 1][1]);
        ctx.lineTo(midPts[i][0], midPts[i][1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Layer 3: Blazing Outer Neon Purple-White Cutting Edge (fast double-stroke, no shadowBlur)
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 0.45);
      ctx.strokeStyle = '#c026d3';
      ctx.lineWidth = Math.max(4, 13 * alpha);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(outerPts[0][0], outerPts[0][1]);
      for (let i = 1; i <= steps; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
      ctx.stroke();

      ctx.globalAlpha = Math.min(1, alpha * 1.1);
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = Math.max(2, 6 * alpha);
      ctx.stroke();

      // Razor white core highlight
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, 2.6 * alpha);
      ctx.stroke();
      ctx.restore();

      // Layer 4: Constellation Star-Nodes & Glowing Purple Energy Lines
      if (sl.stars && sl.stars.length >= 2) {
        const starPositions = sl.stars.map((st) => {
          const a = startAng + (endAng - startAng) * st.u;
          const rMul = st.r;
          return [Math.cos(a) * rx * rMul, Math.sin(a) * ry * rMul, st.size];
        });

        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(starPositions[0][0], starPositions[0][1]);
        for (let i = 1; i < starPositions.length; i++) {
          ctx.lineTo(starPositions[i][0], starPositions[i][1]);
        }
        ctx.stroke();

        for (const [sx, sy, sz] of starPositions) {
          ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
          ctx.beginPath();
          ctx.arc(sx, sy, sz * 1.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(sx, sy, sz * 0.9, 0, Math.PI * 2);
          ctx.fill();

          const fl = sz * 3.1 * alpha;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(sx, sy - fl);
          ctx.lineTo(sx + sz * 0.55, sy - sz * 0.55);
          ctx.lineTo(sx + fl, sy);
          ctx.lineTo(sx + sz * 0.55, sy + sz * 0.55);
          ctx.lineTo(sx, sy + fl);
          ctx.lineTo(sx - sz * 0.55, sy + sz * 0.55);
          ctx.lineTo(sx - fl, sy);
          ctx.lineTo(sx - sz * 0.55, sy - sz * 0.55);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
    },

    /**
     * Draw Interstellar Battleship hovering overhead + Multi-Beam Crimson Orbital Lasers (matching user's Image 1 & Image 2!)
     */
    drawOrbitalBattleship(ctx, ship, cam, cw, ch, time) {
      if (!ship || !ship.active) return;

      // Warp-in (0..0.75s) and Warp-out (last 0.75s) cinematic easing
      const warpIn = Math.min(1, ship.elapsed / 0.75);
      const warpOut = Math.min(1, ship.remaining / 0.75);
      const easeIn = 1 - Math.pow(1 - warpIn, 3);
      const easeOut = 1 - Math.pow(1 - warpOut, 3);
      const presence = Math.min(easeIn, easeOut);

      // Ship cruises majestically in the upper-right/top sky above the player!
      const bobY = Math.sin(time * 2.2) * 8;
      const slideInX = (1 - easeIn) * 420;
      const slideInY = (1 - easeIn) * -220;
      const slideOutX = (1 - easeOut) * -520;
      const slideOutY = (1 - easeOut) * 260;

      const shipX = ship.screenX + slideInX + slideOutX;
      const shipY = ship.screenY + bobY + slideInY + slideOutY;
      const shipW = 410 * (ship.scale || 1) * (0.85 + 0.15 * presence);
      const shipH = Math.round(shipW * (368 / 520));

      // 1. Massive translucent hull shadow projected onto the rolling hills below
      ctx.save();
      ctx.translate(shipX - 30, shipY + 250);
      ctx.rotate(-0.42);
      ctx.fillStyle = `rgba(4, 8, 18, ${0.32 * presence})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, shipW * 0.48, shipH * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Crimson Orbital Laser Beams (firing from Battleship turrets down onto terrain targets!)
      if (ship.elapsed > 0.45 && ship.remaining > 0.35) {
        for (const beam of ship.beams) {
          if (!beam.firing) continue;
          const mx = shipX + beam.ox * shipW;
          const my = shipY + beam.oy * shipH;
          const tgt = this.project(beam.tx, beam.ty, beam.tz, cam, cw, ch);

          const intensity = Math.min(1, beam.charge) * (0.86 + Math.sin(time * 38 + beam.seed) * 0.14);
          const dx = tgt.x - mx;
          const dy = tgt.y - my;
          const dist = Math.hypot(dx, dy) || 1;
          const nx = -dy / dist;
          const ny = dx / dist;

          // Tapered beam polygon (narrow at ship turret muzzle, wide roaring beam at ground impact — just like Image 2!)
          const drawTaperBeam = (wStart, wEnd, fillStyle) => {
            ctx.fillStyle = fillStyle;
            ctx.beginPath();
            ctx.moveTo(mx + nx * wStart, my + ny * wStart);
            ctx.lineTo(mx - nx * wStart, my - ny * wStart);
            ctx.lineTo(tgt.x - nx * wEnd, tgt.y - ny * wEnd);
            ctx.lineTo(tgt.x + nx * wEnd, tgt.y + ny * wEnd);
            ctx.closePath();
            ctx.fill();
          };

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = intensity;

          // Outer wide atmospheric crimson aura beam
          const outerGrad = ctx.createLinearGradient(mx, my, tgt.x, tgt.y);
          outerGrad.addColorStop(0, 'rgba(255, 60, 60, 0.72)');
          outerGrad.addColorStop(0.5, 'rgba(239, 35, 35, 0.62)');
          outerGrad.addColorStop(1, 'rgba(220, 20, 30, 0.85)');
          drawTaperBeam(5, 28, outerGrad);

          // Mid blazing scarlet plasma core
          drawTaperBeam(2.8, 12, 'rgba(255, 85, 85, 0.92)');

          // Blinding white-hot center laser filament
          drawTaperBeam(1.2, 4.5, 'rgba(255, 245, 245, 0.98)');

          // --- Ground Impact Explosion & Scorch Rings ---
          const impGrad = ctx.createRadialGradient(tgt.x, tgt.y, 2, tgt.x, tgt.y, 44 * intensity);
          impGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
          impGrad.addColorStop(0.28, 'rgba(255, 70, 70, 0.88)');
          impGrad.addColorStop(0.65, 'rgba(220, 20, 30, 0.35)');
          impGrad.addColorStop(1, 'rgba(220, 20, 30, 0)');
          ctx.fillStyle = impGrad;
          ctx.beginPath();
          ctx.ellipse(tgt.x, tgt.y, 46 * intensity, 25 * intensity, 0, 0, Math.PI * 2);
          ctx.fill();

          // Concentric red impact shock rings on ground
          ctx.strokeStyle = 'rgba(255, 90, 90, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(tgt.x, tgt.y, 30 + Math.sin(time * 24 + beam.seed) * 6, 16 + Math.sin(time * 24 + beam.seed) * 3, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.restore();
        }
      }

      // 3. Draw the Giant Interstellar Battleship Hull
      ctx.save();
      ctx.translate(Math.round(shipX), Math.round(shipY));
      ctx.globalAlpha = Math.min(1, presence * 1.15);

      // Cyan warp thruster exhaust glow at stern (top-right of hull)
      const exX = shipW * 0.36;
      const exY = -shipH * 0.31;
      const thrustFlicker = 1 + Math.sin(time * 28) * 0.16;
      const thrustGrad = ctx.createRadialGradient(exX, exY, 4, exX, exY, 64 * thrustFlicker);
      thrustGrad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
      thrustGrad.addColorStop(0.35, 'rgba(56, 232, 255, 0.65)');
      thrustGrad.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = thrustGrad;
      ctx.beginPath();
      ctx.arc(exX, exY, 64 * thrustFlicker, 0, Math.PI * 2);
      ctx.fill();

      if (global.ASSETS && global.ASSETS.battleshipReady) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(global.ASSETS.battleshipImg, -shipW * 0.5, -shipH * 0.5, shipW, shipH);
      }
      ctx.restore();

      // 4. Draw Signature Crimson Muzzle Starburst + Double Concentric Lens Flare Rings ON TOP of Hull Turrets (Image 2!)
      if (ship.elapsed > 0.45 && ship.remaining > 0.35) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const beam of ship.beams) {
          if (!beam.firing) continue;
          const mx = shipX + beam.ox * shipW;
          const my = shipY + beam.oy * shipH;
          const intensity = Math.min(1, beam.charge) * (0.86 + Math.sin(time * 32 + beam.seed) * 0.14);

          ctx.save();
          ctx.translate(mx, my);
          ctx.globalAlpha = intensity;

          // Double concentric crimson lens rings (signature detail of Image 2!)
          ctx.strokeStyle = 'rgba(239, 45, 45, 0.52)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 80, 80, 0.36)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, 36 + Math.sin(time * 18 + beam.seed) * 2.5, 0, Math.PI * 2);
          ctx.stroke();

          // 8-ray crimson starburst lens spikes (batched path, no per-ray gradient allocation)
          const rayCount = 8;
          ctx.strokeStyle = 'rgba(255, 65, 65, 0.72)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let r = 0; r < rayCount; r++) {
            const a = (Math.PI * 2 * r) / rayCount + time * 0.6 + beam.seed;
            const len = (r % 2 === 0 ? 40 : 28) * intensity;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          }
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 225, 225, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let r = 0; r < rayCount; r += 2) {
            const a = (Math.PI * 2 * r) / rayCount + time * 0.6 + beam.seed;
            const len = 22 * intensity;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          }
          ctx.stroke();

          // Blinding white-red muzzle core
          const coreG = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
          coreG.addColorStop(0, 'rgba(255, 255, 255, 1)');
          coreG.addColorStop(0.38, 'rgba(255, 70, 70, 0.9)');
          coreG.addColorStop(1, 'rgba(255, 0, 0, 0)');
          ctx.fillStyle = coreG;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
        ctx.restore();
      }
    },

    drawHealthBar(ctx, sx, sy, width, ratio, color = '#ef4444') {
      const x = sx - width * 0.5;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(x - 1, sy - 1, width + 2, 6);
      ctx.fillStyle = color;
      ctx.fillRect(x, sy, Math.max(0, width * Math.min(1, ratio)), 4);
    }
  };

  global.ISO = ISO;
})(window);
