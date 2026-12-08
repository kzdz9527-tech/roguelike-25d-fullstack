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

  class VoxelWorld {
    constructor(seed = 12345, planetId = 'ice') {
      this.seed = seed;
      this.planetId = VALID_PLANETS.has(planetId) ? planetId : 'ice';
      this.tileCache = new Map();
      this.chests = new Map();
      this.brokenProps = new Set();
      this.spawnedChests = new Set();
    }

    _key(ix, iy) {
      return (ix + 32768) * 65536 + (iy + 32768);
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
      } else if (mut.op === 'chest_open') {
        this.brokenProps.add(k);
        const ch = this.chests.get(k);
        if (ch) ch.opened = true;
        const tile = this.tileCache.get(k);
        if (tile) tile.prop = null;
      } else if (mut.op === 'ore_break') {
        this.brokenProps.add(k);
        const tile = this.tileCache.get(k);
        if (tile) tile.prop = null;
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

      if (this.tileCache.size > 12000) {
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
      const pad = 2;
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

    renderTerrainAndCollectProps(ctx, cam, cw, ch, drawables, time) {
      const { minX, maxX, minY, maxY } = this.getVisibleBounds(cam, cw, ch);
      const marginX = ISO.TILE_W + 16;
      const marginY = 180;
      const halfW = cw * 0.5 - cam.x;
      const halfH = ch * 0.5 - cam.y;

      const minSum = minX + minY;
      const maxSum = maxX + maxY;

      for (let sum = minSum; sum <= maxSum; sum++) {
        const startX = Math.max(minX, sum - maxY);
        const endX = Math.min(maxX, sum - minY);
        for (let ix = startX; ix <= endX; ix++) {
          const iy = sum - ix;
          const tile = this.getTile(ix, iy);
          const topZ = tile.h > 1 ? tile.h : 1;
          const sx = (ix - iy) * 32 + halfW;
          const sy = (ix + iy) * 16 - topZ * 26 + halfH;
          if (sx < -marginX || sx > cw + marginX || sy < -marginY || sy > ch + marginY) {
            continue;
          }

          if (tile.liquid) {
            const waveZ = 0.72 + Math.sin(time * 3 + ix * 0.8 + iy * 0.6) * 0.04;
            ISO.drawBlock(ctx, tile.block, ix, iy, waveZ, cam, cw, ch);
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

            if (minExposed === 1) {
              ISO.drawBlock(ctx, tile.h === 1 ? tile.block : tile.subBlock, ix, iy, 1, cam, cw, ch);
            }

            const startLz = minExposed > 2 ? minExposed : 2;
            for (let lz = startLz; lz <= tile.h; lz++) {
              const bSprite = lz === tile.h ? tile.block : lz >= 4 && tile.biome === 'jungle' ? 'stone' : tile.subBlock;
              drawables.push({
                depth: ix + iy + lz * 0.99,
                kind: 0,
                sp: bSprite,
                ix,
                iy,
                lz
              });
            }
          }

          if (tile.prop) {
            const baseH = tile.h;
            const prop = tile.prop;
            drawables.push({
              depth: ix + iy + (baseH + 1) * 0.99 + (prop.tallObstacle ? 0.35 : 0),
              kind: 1,
              prop,
              ix,
              iy,
              baseH
            });
          }
        }
      }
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
        ctx.font = 'bold 12px "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.strokeText('✨ 山顶宝箱', glowPos.x, glowPos.y);
        ctx.fillStyle = '#fde047';
        ctx.fillText('✨ 山顶宝箱', glowPos.x, glowPos.y);
      }
    }

    renderMinimap(ctx, w, h, player, enemies, xpBlocks = []) {
      ctx.fillStyle = '#0c1317';
      ctx.fillRect(0, 0, w, h);

      const cell = 4;
      const halfCols = Math.floor(w / (2 * cell));
      const halfRows = Math.floor(h / (2 * cell));
      const scale = 0.96;

      const shadeColors = {
        jungle: ['#2589d8', '#3c7a2a', '#4f9c37', '#62b346', '#76c459', '#94a3b8', '#e2e8f0'],
        desert: ['#38bdf8', '#bfa660', '#d4bb72', '#e2ca84', '#edd89a', '#cbd5e1', '#f8fafc'],
        ice: ['#7dd3fc', '#9fb9c9', '#b8d1e0', '#d0e5f2', '#e4f1fa', '#f1f8fd', '#ffffff'],
        lava: ['#f97316', '#5e1d1d', '#7a2727', '#8f3333', '#525260', '#3b2854', '#581c87'],
        ocean: ['#0369a1', '#e0c68c', '#fb7185', '#2dd4bf', '#67e8f9', '#a5f3fc', '#ffffff']
      };
      const palette = shadeColors[this.planetId] || shadeColors.ice;

      for (let mx = -halfCols; mx <= halfCols; mx++) {
        for (let my = -halfRows; my <= halfRows; my++) {
          const wx = Math.floor(player.x + (mx + my) * scale);
          const wy = Math.floor(player.y + (my - mx) * scale);
          const tile = this.getTile(wx, wy);
          let col = tile.liquid ? palette[0] : palette[Math.min(6, Math.max(1, tile.h))];

          if (tile.prop && tile.prop.type === 'chest') {
            col = '#facc15';
          }

          ctx.fillStyle = col;
          ctx.fillRect(w * 0.5 + mx * cell, h * 0.5 + my * cell, cell, cell);
        }
      }

      const toRadar = (wx, wy) => {
        const dx = wx - player.x;
        const dy = wy - player.y;
        const rx = (dx - dy) * 0.5 / scale;
        const ry = (dx + dy) * 0.5 / scale;
        return { x: w * 0.5 + rx * cell, y: h * 0.5 + ry * cell };
      };

      for (const xb of xpBlocks) {
        const pt = toRadar(xb.x, xb.y);
        if (pt.x >= 2 && pt.x <= w - 2 && pt.y >= 2 && pt.y <= h - 2) {
          ctx.fillStyle = xb.tier === 'epic' ? '#e879f9' : xb.tier === 'rare' ? '#38e8ff' : '#84cc16';
          const sz = xb.tier === 'epic' ? 4 : 3;
          ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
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
