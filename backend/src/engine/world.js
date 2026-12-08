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
  constructor(seed = Math.floor(Math.random() * 99999), planetId = 'ice') {
    this.seed = seed;
    this.planetId = VALID_PLANETS.has(planetId) ? planetId : 'ice';
    this.tileCache = new Map();
    this.chests = new Map();
    this.brokenProps = new Set();
    this.spawnedChests = new Set();
    this.mutations = [];
  }

  _key(ix, iy) {
    return (ix + 32768) * 65536 + (iy + 32768);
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

      if (liquid) {
        block = 'water';
      } else if (h >= 4) {
        block = detail > 0.72 ? 'sea_lantern' : 'prismarine';
      } else if (h === 3) {
        block = detail > 0.4 ? 'prismarine' : 'coral_reef';
      } else if (h === 2) {
        block = detail > 0.45 ? 'coral_reef' : 'sand_wet';
      } else {
        block = detail > 0.78 ? 'coral_reef' : 'sand_wet';
      }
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

    if (this.tileCache.size > 12000) {
      this.tileCache.clear();
    }
    tile = { ix, iy, biome, h, liquid, block, prop };
    this.tileCache.set(k, tile);
    return tile;
  }

  getTileTopZ(ix, iy) {
    const tile = this.getTile(ix, iy);
    if (tile.liquid) return 0.72;
    if (tile.prop) {
      if (tile.prop.tallObstacle) return 99;
      return tile.h + (tile.prop.heightAdd || 1);
    }
    return tile.h;
  }

  getGroundZ(wx, wy) {
    const tile = this.getTile(Math.floor(wx), Math.floor(wy));
    if (tile.liquid) return 0.72;
    if (tile.prop && !tile.prop.tallObstacle) {
      return tile.h + (tile.prop.heightAdd || 1);
    }
    return tile.h;
  }

  getSupportZ(wx, wy, r, entZ) {
    const minX = Math.floor(wx - r);
    const maxX = Math.floor(wx + r);
    const minY = Math.floor(wy - r);
    const maxY = Math.floor(wy + r);
    let best = 0.72;
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        const cx = Math.max(ix, Math.min(wx, ix + 1));
        const cy = Math.max(iy, Math.min(wy, iy + 1));
        if ((wx - cx) * (wx - cx) + (wy - cy) * (wy - cy) > r * r) continue;
        const tile = this.getTile(ix, iy);
        if (tile.liquid) continue;
        const topZ = this.getTileTopZ(ix, iy);
        if (topZ <= entZ + 0.45 && topZ > best) {
          best = topZ;
        }
      }
    }
    return best;
  }

  resolveCollision3D(ent) {
    const r = ent.radius || 0.34;
    const minX = Math.floor(ent.x - r - 1);
    const maxX = Math.floor(ent.x + r + 1);
    const minY = Math.floor(ent.y - r - 1);
    const maxY = Math.floor(ent.y + r + 1);

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        const tile = this.getTile(ix, iy);
        let blocked = false;
        if (tile.liquid) {
          if (ent.z <= 1.08) blocked = true;
        } else {
          const topZ = this.getTileTopZ(ix, iy);
          if (topZ > ent.z + 0.38) blocked = true;
        }

        if (!blocked) continue;

        const closestX = Math.max(ix, Math.min(ent.x, ix + 1));
        const closestY = Math.max(iy, Math.min(ent.y, iy + 1));
        const dx = ent.x - closestX;
        const dy = ent.y - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = r - dist;
            ent.x += (dx / dist) * push;
            ent.y += (dy / dist) * push;
          } else {
            ent.x += r;
          }
        }
      }
    }
  }

  isStandableSpot(wx, wy, radius = 0.34) {
    const minX = Math.floor(wx - radius);
    const maxX = Math.floor(wx + radius);
    const minY = Math.floor(wy - radius);
    const maxY = Math.floor(wy + radius);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iy = minY; iy <= maxY; iy++) {
        const tile = this.getTile(ix, iy);
        if (tile.liquid) return false;
        if (tile.prop && tile.prop.tallObstacle) return false;
      }
    }
    return true;
  }

  spawnChestNear(wx, wy) {
    const bx = Math.floor(wx);
    const by = Math.floor(wy);
    for (let r = 2; r <= 9; r++) {
      for (let a = 0; a < 12; a++) {
        const ang = (Math.PI * 2 * a) / 12;
        const ix = Math.round(bx + Math.cos(ang) * r);
        const iy = Math.round(by + Math.sin(ang) * r);
        const tile = this.getTile(ix, iy);
        if (!tile.liquid && !tile.prop) {
          const k = this._key(ix, iy);
          this.spawnedChests.add(k);
          tile.prop = { type: 'chest', hp: 1, maxHp: 1, heightAdd: 1, solid: true };
          this.chests.set(k, { x: ix + 0.5, y: iy + 0.5, ix, iy, opened: false });
          const mut = { op: 'chest_spawn', ix, iy };
          this.mutations.push(mut);
          return { x: ix + 0.5, y: iy + 0.5, mutation: mut };
        }
      }
    }
    return null;
  }

  openChestAt(ix, iy) {
    const k = this._key(ix, iy);
    const chest = this.chests.get(k);
    if (!chest || chest.opened) return null;
    chest.opened = true;
    this.brokenProps.add(k);
    const tile = this.getTile(ix, iy);
    tile.prop = null;
    const mut = { op: 'chest_open', ix, iy };
    this.mutations.push(mut);
    return mut;
  }

  breakOreAt(ix, iy) {
    const k = this._key(ix, iy);
    this.brokenProps.add(k);
    const tile = this.getTile(ix, iy);
    const type = tile.prop ? tile.prop.type : null;
    tile.prop = null;
    const mut = { op: 'ore_break', ix, iy };
    this.mutations.push(mut);
    return { type, mutation: mut };
  }

  findSpawnPointAround(px, py, minDist = 8.5, maxDist = 15.5) {
    for (let i = 0; i < 60; i++) {
      const ang = Math.random() * Math.PI * 2;
      const d = minDist + Math.random() * (maxDist - minDist);
      const wx = px + Math.cos(ang) * d;
      const wy = py + Math.sin(ang) * d;
      if (this.isStandableSpot(wx, wy, 0.45)) {
        return { x: wx, y: wy };
      }
    }
    return { x: px + 2, y: py + 2 };
  }
}

module.exports = { VoxelWorld };
