(function (global) {
  function hashInt(x, y, seed) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function smoothNoise(x, y, scale, seed) {
    const sx = x / scale;
    const sy = y / scale;
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hashInt(ix, iy, seed);
    const b = hashInt(ix + 1, iy, seed);
    const c = hashInt(ix, iy + 1, seed);
    const d = hashInt(ix + 1, iy + 1, seed);

    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
  }

  function fbm(x, y, scale, seed) {
    return (
      smoothNoise(x, y, scale, seed) * 0.58 +
      smoothNoise(x, y, scale * 0.48, seed + 17) * 0.28 +
      smoothNoise(x, y, scale * 0.24, seed + 41) * 0.14
    );
  }

  const VALID_PLANETS = new Set(['ice', 'lava', 'jungle', 'desert', 'ocean']);
  const CHUNK_SIZE = 8;
  const CHUNK_W = 520;
  const CHUNK_H = 432;
  const CHUNK_OX = 260;
  const CHUNK_OY = 162;
  const MAX_CHUNKS = 144;

  function hexToAbgr(hex) {
    const num = parseInt(hex.slice(1), 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  }

  const MINIMAP_PALETTES_32 = {
    jungle: ['#2589d8', '#3c7a2a', '#4f9c37', '#62b346', '#76c459', '#94a3b8', '#e2e8f0'].map(hexToAbgr),
    desert: ['#38bdf8', '#bfa660', '#d4bb72', '#e2ca84', '#edd89a', '#cbd5e1', '#f8fafc'].map(hexToAbgr),
    ice: ['#7dd3fc', '#9fb9c9', '#b8d1e0', '#d0e5f2', '#e4f1fa', '#f1f8fd', '#ffffff'].map(hexToAbgr),
    lava: ['#f97316', '#5e1d1d', '#7a2727', '#8f3333', '#525260', '#3b2854', '#581c87'].map(hexToAbgr),
    ocean: ['#0369a1', '#e0c68c', '#fb7185', '#2dd4bf', '#67e8f9', '#a5f3fc', '#ffffff'].map(hexToAbgr)
  };
  const CHEST_COLOR_32 = hexToAbgr('#facc15');
  const MM_BG_32 = hexToAbgr('#0c1317');

  class VoxelWorld {
    constructor(seed = 12345, planetId = 'ice') {
      this.seed = seed;
      this.planetId = VALID_PLANETS.has(planetId) ? planetId : 'ice';
      this.tileCache = new Map();
      this.chunkCache = new Map();
      this.chests = new Map();
      this.brokenProps = new Set();
      this.spawnedChests = new Set();
      this._chestLabelCanvas = null;
      this._mmCanvasW = 0;
      this._mmCanvasH = 0;
      this._mmImgData = null;
      this._mmBuf32 = null;
    }

    _key(ix, iy) {
      return (ix + 32768) * 65536 + (iy + 32768);
    }

    _chunkKey(cx, cy) {
      return (cx + 4096) * 8192 + (cy + 4096);
    }

    _markChunkPropsDirty(ix, iy) {
      const cx = Math.floor(ix / CHUNK_SIZE);
      const cy = Math.floor(iy / CHUNK_SIZE);
      const chunk = this.chunkCache.get(this._chunkKey(cx, cy));
      if (chunk) chunk.propsDirty = true;
    }

    applyMutation(mut) {
      if (!mut) return;
      const k = this._key(mut.ix, mut.iy);
      if (mut.op === 'chest_spawn') {
        this.brokenProps.delete(k);
        this.spawnedChests.add(k);
        const tile = this.getTile(mut.ix, mut.iy);
        tile.prop = { type: 'chest', hp: 1, maxHp: 1, heightAdd: 1, solid: true };
        this.chests.set(k, { x: mut.ix + 0.5, y: mut.iy + 0.5, ix: mut.ix, iy: mut.iy, opened: false });
        this._markChunkPropsDirty(mut.ix, mut.iy);
      } else if (mut.op === 'chest_open') {
        this.brokenProps.add(k);
        const ch = this.chests.get(k);
        if (ch) ch.opened = true;
        const tile = this.tileCache.get(k);
        if (tile) tile.prop = null;
        this._markChunkPropsDirty(mut.ix, mut.iy);
      } else if (mut.op === 'ore_break') {
        this.brokenProps.add(k);
        const tile = this.tileCache.get(k);
        if (tile) tile.prop = null;
        this._markChunkPropsDirty(mut.ix, mut.iy);
      }
    }

    getBiomeAt(_ix, _iy) {
      return this.planetId;
    }

    getTile(ix, iy) {
      const k = this._key(ix, iy);
      let tile = this.tileCache.get(k);
      if (tile) return tile;

      const biome = this.planetId;
      const distOrigin = Math.hypot(ix, iy);
      const detail = hashInt(ix, iy, this.seed + 404);

      const macroHill = fbm(ix, iy, 16, this.seed + 303);
      const mediumMound = smoothNoise(ix + 31, iy - 19, 7.5, this.seed + 509);
      const combined = macroHill * 0.68 + mediumMound * 0.32;

      let h = 1;
      let liquid = false;
      let block = 'grass';

      if (biome === 'ocean') {
        if (distOrigin < 4.6) {
          h = distOrigin < 2.2 ? 2 : 1;
          liquid = false;
        } else {
          const reefRidge = smoothNoise(ix - 17, iy + 23, 6.2, this.seed + 613);
          const islandScore = combined * 0.72 + reefRidge * 0.28;
          if (islandScore < 0.34) {
            h = 0;
            liquid = true;
          } else {
            h = Math.max(1, Math.min(4, Math.round(0.6 + (islandScore - 0.34) * 5.6)));
          }
        }

        if (liquid) block = 'water';
        else if (h >= 4) block = detail > 0.72 ? 'sea_lantern' : 'prismarine';
        else if (h === 3) block = detail > 0.4 ? 'prismarine' : 'coral_reef';
        else if (h === 2) block = detail > 0.45 ? 'coral_reef' : 'sand_wet';
        else block = detail > 0.78 ? 'coral_reef' : 'sand_wet';
      } else {
        if (distOrigin < 2.4) {
          h = 2;
        } else {
          const rawH = Math.round(0.6 + combined * 5.8);
          if (combined < 0.21 && distOrigin > 6.5) {
            h = 0;
            liquid = true;
          } else {
            h = Math.max(1, Math.min(6, rawH));
          }
        }

        if (biome === 'jungle') {
          if (liquid) block = 'water';
          else if (h >= 6) block = 'snow';
          else if (h === 5) block = detail > 0.35 ? 'stone' : 'cobble';
          else if (h >= 3) block = detail > 0.4 ? 'grass_dark' : 'grass';
          else {
            if (detail > 0.94) block = 'flower_red';
            else if (detail > 0.89) block = 'flower_yellow';
            else block = detail > 0.45 ? 'grass' : 'grass_dark';
          }
        } else if (biome === 'desert') {
          if (liquid) block = 'water';
          else if (h >= 5) block = 'cobble';
          else if (h >= 3) block = 'sandstone';
          else block = 'sand';
        } else if (biome === 'ice') {
          if (liquid) {
            block = 'ice';
            liquid = false;
            h = 1;
          } else if (h >= 5) block = detail > 0.45 ? 'snow' : 'ice';
          else if (h >= 3) block = detail > 0.25 ? 'snow' : 'stone';
          else block = detail > 0.7 ? 'ice' : 'snow';
        } else if (biome === 'lava') {
          if (liquid) block = 'lava';
          else if (h >= 5) block = 'obsidian';
          else if (h >= 3) block = 'basalt';
          else block = 'netherrack';
        }
      }

      let prop = null;
      if (!liquid && !this.brokenProps.has(k)) {
        if (this.spawnedChests.has(k)) {
          prop = { type: 'chest', hp: 1, maxHp: 1, heightAdd: 1, solid: true };
          if (!this.chests.has(k)) {
            this.chests.set(k, { x: ix + 0.5, y: iy + 0.5, ix, iy, opened: false });
          }
        } else if (distOrigin > 4.2) {
          const pRnd = hashInt(ix, iy, this.seed + 777);
          const spacingOk = ((ix * 7 + iy * 13) & 3) === 0;
          const chestThreshold = h >= 4 ? 0.984 : 0.994;
          if (pRnd > chestThreshold) {
            prop = { type: 'chest', hp: 1, maxHp: 1, heightAdd: 1, solid: true };
            if (!this.chests.has(k)) {
              this.chests.set(k, { x: ix + 0.5, y: iy + 0.5, ix, iy, opened: false });
            }
          } else if (spacingOk && pRnd > 0.9 && h <= 4) {
            if (biome === 'desert') prop = { type: 'cactus', heightAdd: 2, solid: true, tallObstacle: true };
            else if (biome === 'lava') prop = { type: 'pillar_nether', heightAdd: 3, solid: true, tallObstacle: true };
          } else if (pRnd > (h >= 4 ? 0.945 : 0.962)) {
            prop = {
              type: pRnd > 0.972 ? 'diamond_ore' : 'gold_ore',
              hp: 36,
              maxHp: 36,
              heightAdd: 1,
              solid: true,
              destructible: true
            };
          }
        }
      }

      const subBlock =
        biome === 'desert'
          ? 'sandstone'
          : biome === 'lava'
            ? 'netherrack'
            : biome === 'ocean'
              ? 'prismarine'
              : h >= 4
                ? 'stone'
                : 'dirt';

      if (this.tileCache.size > 40000) {
        this.tileCache.clear();
      }
      tile = { ix, iy, biome, h, liquid, block, prop, subBlock, minExposed: -1 };
      this.tileCache.set(k, tile);
      return tile;
    }

    getGroundZ(wx, wy) {
      const tile = this.getTile(Math.floor(wx), Math.floor(wy));
      if (tile.liquid) return 0.72;
      if (tile.prop && !tile.prop.tallObstacle) {
        return tile.h + (tile.prop.heightAdd || 1);
      }
      return tile.h;
    }

    getVisibleBounds(cam, cw, ch) {
      const pts = [
        ISO.unproject(0, 0, 1, cam, cw, ch),
        ISO.unproject(cw, 0, 1, cam, cw, ch),
        ISO.unproject(cw, ch, 1, cam, cw, ch),
        ISO.unproject(0, ch, 1, cam, cw, ch),
        ISO.unproject(0, ch, 6, cam, cw, ch),
        ISO.unproject(cw, ch, 6, cam, cw, ch)
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = 5;
      return {
        minX: Math.floor(minX) - pad,
        maxX: Math.ceil(maxX) + pad,
        minY: Math.floor(minY) - pad,
        maxY: Math.ceil(maxY) + pad
      };
    }

    static blockDepth(ix, iy, levelZ) {
      return ix + iy + levelZ * 0.99;
    }

    static entityDepth(wx, wy, wz) {
      return wx + wy + wz * 0.99 + 0.04;
    }

    _rebuildChunkProps(chunk) {
      const props = [];
      const baseX = chunk.cx * CHUNK_SIZE;
      const baseY = chunk.cy * CHUNK_SIZE;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        for (let ly = 0; ly < CHUNK_SIZE; ly++) {
          const ix = baseX + lx;
          const iy = baseY + ly;
          const tile = this.getTile(ix, iy);
          if (tile.prop) {
            props.push({ ix, iy, baseH: tile.h, prop: tile.prop });
          }
        }
      }
      chunk.props = props;
      chunk.propsDirty = false;
    }

    _bakeChunk(cx, cy) {
      const canvas = document.createElement('canvas');
      canvas.width = CHUNK_W;
      canvas.height = CHUNK_H;
      const ctx = canvas.getContext('2d');
      const props = [];
      const baseX = cx * CHUNK_SIZE;
      const baseY = cy * CHUNK_SIZE;
      const sprites = ISO.sprites;
      const fallbackSp = sprites.grass;

      const maxDiag = CHUNK_SIZE * 2 - 2;
      for (let sum = 0; sum <= maxDiag; sum++) {
        const startLx = Math.max(0, sum - (CHUNK_SIZE - 1));
        const endLx = Math.min(CHUNK_SIZE - 1, sum);
        for (let lx = startLx; lx <= endLx; lx++) {
          const ly = sum - lx;
          const ix = baseX + lx;
          const iy = baseY + ly;
          const tile = this.getTile(ix, iy);
          const localX = CHUNK_OX + (lx - ly) * 32;
          const localY = CHUNK_OY + (lx + ly) * 16;

          if (tile.liquid) {
            const sp = sprites[tile.block] || fallbackSp;
            ctx.drawImage(sp.canvas, Math.round(localX - sp.cx), Math.round(localY - 18.72 - sp.topY));
          } else {
            let minExposed = tile.minExposed;
            if (minExposed < 0) {
              const nSE = this.getTile(ix + 1, iy);
              const nSW = this.getTile(ix, iy + 1);
              const hSE = nSE.liquid ? 0 : nSE.h;
              const hSW = nSW.liquid ? 0 : nSW.h;
              minExposed = Math.max(1, Math.min(tile.h, Math.min(hSE, hSW) + 1));
              tile.minExposed = minExposed;
            }
            for (let lz = minExposed; lz <= tile.h; lz++) {
              const bSprite = lz === tile.h ? tile.block : (lz >= 4 && tile.biome === 'jungle' ? 'stone' : tile.subBlock);
              const sp = sprites[bSprite] || fallbackSp;
              ctx.drawImage(sp.canvas, Math.round(localX - sp.cx), Math.round(localY - lz * 26 - sp.topY));
            }
          }

          if (tile.prop) {
            props.push({ ix, iy, baseH: tile.h, prop: tile.prop });
          }
        }
      }

      return { cx, cy, canvas, props, propsDirty: false };
    }

    getChunk(cx, cy) {
      const ck = this._chunkKey(cx, cy);
      let chunk = this.chunkCache.get(ck);
      if (chunk) {
        // Refresh LRU position
        this.chunkCache.delete(ck);
        this.chunkCache.set(ck, chunk);
        if (chunk.propsDirty) this._rebuildChunkProps(chunk);
        return chunk;
      }

      if (this.chunkCache.size >= MAX_CHUNKS) {
        const oldestKey = this.chunkCache.keys().next().value;
        this.chunkCache.delete(oldestKey);
      }
      chunk = this._bakeChunk(cx, cy);
      this.chunkCache.set(ck, chunk);
      return chunk;
    }

    renderTerrainAndCollectProps(ctx, cam, cw, ch, drawables, _time) {
      const { minX, maxX, minY, maxY } = this.getVisibleBounds(cam, cw, ch);
      const minCx = Math.floor(minX / CHUNK_SIZE);
      const maxCx = Math.floor(maxX / CHUNK_SIZE);
      const minCy = Math.floor(minY / CHUNK_SIZE);
      const maxCy = Math.floor(maxY / CHUNK_SIZE);

      const halfW = cw * 0.5 - cam.x;
      const halfH = ch * 0.5 - cam.y;
      const minCSum = minCx + minCy;
      const maxCSum = maxCx + maxCy;

      for (let cSum = minCSum; cSum <= maxCSum; cSum++) {
        const startCx = Math.max(minCx, cSum - maxCy);
        const endCx = Math.min(maxCx, cSum - minCy);
        for (let cx = startCx; cx <= endCx; cx++) {
          const cy = cSum - cx;
          const baseX = (cx * CHUNK_SIZE - cy * CHUNK_SIZE) * 32 + halfW;
          const baseY = (cx * CHUNK_SIZE + cy * CHUNK_SIZE) * 16 + halfH;
          const dx = Math.round(baseX - CHUNK_OX);
          const dy = Math.round(baseY - CHUNK_OY);

          if (dx + CHUNK_W < -96 || dx > cw + 96 || dy + CHUNK_H < -96 || dy > ch + 96) {
            continue;
          }

          const chunk = this.getChunk(cx, cy);
          ctx.drawImage(chunk.canvas, dx, dy);

          const props = chunk.props;
          for (let p = 0; p < props.length; p++) {
            const pr = props[p];
            const px = (pr.ix - pr.iy) * 32 + halfW;
            const py = (pr.ix + pr.iy) * 16 - pr.baseH * 26 + halfH;
            if (px < -80 || px > cw + 80 || py < -140 || py > ch + 140) continue;
            drawables.push({
              depth: pr.ix + pr.iy + (pr.baseH + 1) * 0.99 + (pr.prop.tallObstacle ? 0.35 : 0),
              kind: 1,
              prop: pr.prop,
              ix: pr.ix,
              iy: pr.iy,
              baseH: pr.baseH
            });
          }
        }
      }
    }

    _getChestLabelCanvas() {
      if (this._chestLabelCanvas) return this._chestLabelCanvas;
      const c = document.createElement('canvas');
      c.width = 112;
      c.height = 24;
      const x = c.getContext('2d');
      x.font = 'bold 12px "Segoe UI", "Microsoft YaHei", sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineWidth = 3;
      x.strokeStyle = 'rgba(0, 0, 0, 0.82)';
      x.strokeText('✨ 山顶宝箱', 56, 12);
      x.fillStyle = '#fde047';
      x.fillText('✨ 山顶宝箱', 56, 12);
      this._chestLabelCanvas = c;
      return c;
    }

    _drawProp(ctx, prop, ix, iy, baseH, cam, cw, ch, time) {
      if (prop.type === 'cactus') {
        ISO.drawBlock(ctx, 'cactus', ix, iy, baseH + 1, cam, cw, ch);
        ISO.drawBlock(ctx, 'cactus', ix, iy, baseH + 2, cam, cw, ch);
      } else if (prop.type === 'pillar_nether') {
        ISO.drawBlock(ctx, 'obsidian', ix, iy, baseH + 1, cam, cw, ch);
        ISO.drawBlock(ctx, 'basalt', ix, iy, baseH + 2, cam, cw, ch);
        ISO.drawBlock(ctx, 'lava', ix, iy, baseH + 3, cam, cw, ch);
      } else if (prop.type === 'diamond_ore' || prop.type === 'gold_ore') {
        ISO.drawBlock(ctx, prop.type, ix, iy, baseH + 1, cam, cw, ch);
      } else if (prop.type === 'chest') {
        ISO.drawBlock(ctx, 'chest', ix, iy, baseH + 1, cam, cw, ch);
        const glowPos = ISO.project(ix + 0.5, iy + 0.5, baseH + 1.55 + Math.sin(time * 5) * 0.12, cam, cw, ch);
        const lbl = this._getChestLabelCanvas();
        ctx.drawImage(lbl, (glowPos.x - 56) | 0, (glowPos.y - 12) | 0);
      }
    }

    renderMinimap(ctx, w, h, player, enemies, lootDrops = []) {
      if (this._mmCanvasW !== w || this._mmCanvasH !== h || !this._mmImgData) {
        this._mmCanvasW = w;
        this._mmCanvasH = h;
        this._mmImgData = ctx.createImageData(w, h);
        this._mmBuf32 = new Uint32Array(this._mmImgData.data.buffer);
      }
      const buf32 = this._mmBuf32;
      buf32.fill(MM_BG_32);

      const cell = 4;
      const halfCols = Math.floor(w / (2 * cell));
      const halfRows = Math.floor(h / (2 * cell));
      const scale = 0.96;
      const palette = MINIMAP_PALETTES_32[this.planetId] || MINIMAP_PALETTES_32.ice;
      const cx0 = w * 0.5;
      const cy0 = h * 0.5;

      for (let mx = -halfCols; mx <= halfCols; mx++) {
        const px0 = (cx0 + mx * cell) | 0;
        if (px0 < 0 || px0 + cell > w) continue;
        for (let my = -halfRows; my <= halfRows; my++) {
          const py0 = (cy0 + my * cell) | 0;
          if (py0 < 0 || py0 + cell > h) continue;
          const wx = Math.floor(player.x + (mx + my) * scale);
          const wy = Math.floor(player.y + (my - mx) * scale);
          const tile = this.getTile(wx, wy);
          let col32 = tile.liquid ? palette[0] : palette[Math.min(6, Math.max(1, tile.h))];
          if (tile.prop && tile.prop.type === 'chest') col32 = CHEST_COLOR_32;

          for (let dy = 0; dy < cell; dy++) {
            const rowOff = (py0 + dy) * w + px0;
            buf32[rowOff] = col32;
            buf32[rowOff + 1] = col32;
            buf32[rowOff + 2] = col32;
            buf32[rowOff + 3] = col32;
          }
        }
      }
      ctx.putImageData(this._mmImgData, 0, 0);

      const toRadar = (wx, wy) => {
        const dx = wx - player.x;
        const dy = wy - player.y;
        const rx = (dx - dy) * 0.5 / scale;
        const ry = (dx + dy) * 0.5 / scale;
        return { x: w * 0.5 + rx * cell, y: h * 0.5 + ry * cell };
      };

      for (const drop of lootDrops) {
        const pt = toRadar(drop.x, drop.y);
        if (pt.x >= 2 && pt.x <= w - 2 && pt.y >= 2 && pt.y <= h - 2) {
          const isHigh = drop.rarity === 'orange' || drop.rarity === 'red';
          ctx.fillStyle = drop.beamColor || drop.color || '#4ade80';
          const sz = isHigh ? 6 : 4;
          ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
          if (isHigh) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.strokeRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
          }
        }
      }

      for (const ch of this.chests.values()) {
        if (ch.opened) continue;
        const pt = toRadar(ch.x, ch.y);
        if (pt.x >= 2 && pt.x <= w - 2 && pt.y >= 2 && pt.y <= h - 2) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(pt.x - 2, pt.y - 2, 5, 5);
        }
      }

      for (const e of enemies) {
        const pt = toRadar(e.x, e.y);
        if (pt.x >= 2 && pt.x <= w - 2 && pt.y >= 2 && pt.y <= h - 2) {
          ctx.fillStyle = e.isBoss ? '#c084fc' : '#f43f5e';
          const sz = e.isBoss ? 6 : 3.5;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, sz * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#38e8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  global.VoxelWorld = VoxelWorld;
})(window);
