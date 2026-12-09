const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const TUNING_FILE = path.join(DATA_DIR, 'tuning.json');

const DEFAULT_TUNING = {
  physics: {
    gravity: 25,
    playerJumpVz: 11.4,
    mobJumpVz: 10.6,
    lootMagnetRange: 4.2,
    pickupMagnetRange: 3.6,
    lootLifeSec: 90,
    maxLootDrops: 64,
    mobDropChance: 0.36,
    eliteDropChance: 0.46,
    bossDropCount: 4,
    chestDropCount: 3,
    equipRatio: 0.72,
    dangerTimeStep: 40,
    dangerDistStep: 45
  },
  player: {
    maxHp: 150,
    baseDamage: 28,
    baseSpeed: 5.5,
    attackSpeedMult: 1.0,
    critChance: 0.16,
    critDamageMult: 1.8,
    cdrMult: 1.0,
    lifeOnKill: 0,
    maxJumps: 1,
    fanBaseCd: 1.05,
    fanCount: 5,
    lotusPierce: 2,
    lotusBlastRadius: 0.95,
    lotusSingleMult: 1.05,
    lotusFanMult: 0.92,
    invulnDuration: 0.65,
    maxInventory: 40
  },
  difficulties: {
    relaxed: { maxEnemies: 24, initialSpawn: 10, spawnInterval: 2.1, packSize: 4, hpMult: 0.5, dmgMult: 0.4, speedMult: 0.85, bossEveryKills: 50 },
    normal: { maxEnemies: 52, initialSpawn: 18, spawnInterval: 1.25, packSize: 6, hpMult: 1.0, dmgMult: 1.0, speedMult: 1.0, bossEveryKills: 35 },
    horde: { maxEnemies: 88, initialSpawn: 28, spawnInterval: 0.82, packSize: 9, hpMult: 1.45, dmgMult: 1.3, speedMult: 1.12, bossEveryKills: 28 },
    nightmare: { maxEnemies: 125, initialSpawn: 38, spawnInterval: 0.55, packSize: 12, hpMult: 2.5, dmgMult: 1.9, speedMult: 1.24, bossEveryKills: 22 },
    inferno: { maxEnemies: 165, initialSpawn: 50, spawnInterval: 0.36, packSize: 16, hpMult: 4.8, dmgMult: 2.8, speedMult: 1.36, bossEveryKills: 18 },
    apocalypse: { maxEnemies: 220, initialSpawn: 68, spawnInterval: 0.24, packSize: 22, hpMult: 10.0, dmgMult: 5.0, speedMult: 1.5, bossEveryKills: 14 }
  },
  skills: {
    blink: { baseCd: 3.0, duration: 0 },
    haste: { baseCd: 8.5, duration: 5.0 },
    nova: { baseCd: 6.0, duration: 0 },
    lance: { baseCd: 4.8, duration: 0 },
    meteor: { baseCd: 10.5, duration: 0 },
    battleship: { baseCd: 22.0, duration: 10.0 }
  },
  enemies: {
    zombie: { hp: 54, speed: 2.45, damage: 11, radius: 0.36, gold: 7 },
    creeper: { hp: 48, speed: 2.7, damage: 24, radius: 0.36, gold: 11 },
    skeleton: { hp: 46, speed: 2.2, damage: 13, radius: 0.34, gold: 10 },
    enderman: { hp: 88, speed: 2.85, damage: 18, radius: 0.38, gold: 18 },
    blaze: { hp: 76, speed: 2.15, damage: 17, radius: 0.38, gold: 16 },
    boss: { hp: 760, speed: 2.25, damage: 26, radius: 0.72, gold: 140 }
  },
  rarities: {
    green: { weight: 46, mult: 1.0, beamH: 90, beamW: 14, salvageGold: 15, color: '#22c55e', beamColor: '#4ade80' },
    blue: { weight: 29, mult: 1.6, beamH: 120, beamW: 18, salvageGold: 35, color: '#3b82f6', beamColor: '#60a5fa' },
    purple: { weight: 15, mult: 2.45, beamH: 155, beamW: 22, salvageGold: 75, color: '#a855f7', beamColor: '#c084fc' },
    orange: { weight: 7.5, mult: 3.7, beamH: 195, beamW: 26, salvageGold: 160, color: '#f97316', beamColor: '#fb923c' },
    red: { weight: 2.5, mult: 5.4, beamH: 245, beamW: 32, salvageGold: 360, color: '#ef4444', beamColor: '#f87171' },
    platinum: { weight: 0.9, mult: 7.8, beamH: 300, beamW: 40, salvageGold: 800, color: '#f5d77f', beamColor: '#fffbeb' }
  }
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function mergeSection(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  for (const key of Object.keys(base)) {
    if (!(key in patch)) continue;
    const defVal = base[key];
    const inVal = patch[key];
    if (typeof defVal === 'number') {
      const num = Number(inVal);
      if (Number.isFinite(num)) base[key] = num;
    } else if (typeof defVal === 'string') {
      if (typeof inVal === 'string' && inVal.trim()) base[key] = inVal.trim();
    } else if (defVal && typeof defVal === 'object') {
      mergeSection(defVal, inVal);
    }
  }
  return base;
}

function loadSavedTuning() {
  const fresh = deepClone(DEFAULT_TUNING);
  try {
    if (fs.existsSync(TUNING_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TUNING_FILE, 'utf8'));
      mergeSection(fresh, parsed);
    }
  } catch {
    // Fallback cleanly to defaults
  }
  return fresh;
}

function saveTuningToDisk(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TUNING_FILE, JSON.stringify(data, null, 2), 'utf8');
}

let currentTuning = loadSavedTuning();
let registeredTables = null;
const listeners = new Set();

function syncRuntimeTables() {
  if (!registeredTables) return;
  const { DIFFICULTIES, SKILLS, ENEMY_TYPES, RARITIES } = registeredTables;

  if (Array.isArray(DIFFICULTIES)) {
    for (const d of DIFFICULTIES) {
      const cfg = currentTuning.difficulties[d.id];
      if (cfg) Object.assign(d, cfg);
    }
  }
  if (Array.isArray(SKILLS)) {
    for (const s of SKILLS) {
      const cfg = currentTuning.skills[s.id];
      if (cfg) {
        s.baseCd = cfg.baseCd;
        if (cfg.duration > 0 || s.duration !== undefined) s.duration = cfg.duration;
      }
    }
  }
  if (ENEMY_TYPES) {
    for (const [id, e] of Object.entries(ENEMY_TYPES)) {
      const cfg = currentTuning.enemies[id];
      if (cfg) Object.assign(e, cfg);
    }
  }
  if (Array.isArray(RARITIES)) {
    for (const r of RARITIES) {
      const cfg = currentTuning.rarities[r.id];
      if (cfg) Object.assign(r, cfg);
    }
  }
}

function registerTables(tables) {
  registeredTables = tables;
  syncRuntimeTables();
}

function getTuning() {
  return currentTuning;
}

function getDefaults() {
  return deepClone(DEFAULT_TUNING);
}

function _notify(prevPlayer) {
  syncRuntimeTables();
  for (const fn of listeners) {
    try {
      fn(currentTuning, prevPlayer);
    } catch (err) {
      console.error('[Tuning] listener error:', err);
    }
  }
}

function updateTuning(patch) {
  const prevPlayer = deepClone(currentTuning.player);
  mergeSection(currentTuning, patch);
  saveTuningToDisk(currentTuning);
  _notify(prevPlayer);
  return currentTuning;
}

function resetTuning(section = null) {
  const prevPlayer = deepClone(currentTuning.player);
  if (section && section in DEFAULT_TUNING) {
    currentTuning[section] = deepClone(DEFAULT_TUNING[section]);
  } else {
    currentTuning = deepClone(DEFAULT_TUNING);
  }
  saveTuningToDisk(currentTuning);
  _notify(prevPlayer);
  return currentTuning;
}

function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

module.exports = {
  getTuning,
  getDefaults,
  updateTuning,
  resetTuning,
  registerTables,
  onChange
};
