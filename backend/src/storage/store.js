const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const RUNS_FILE = path.join(DATA_DIR, 'runs.json');
const PROFILE_FILE = path.join(DATA_DIR, 'profile.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  ensureDataDir();
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getRuns(limit = 20) {
  const runs = readJson(RUNS_FILE, []);
  return runs
    .slice()
    .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.kills || 0) - (a.kills || 0))
    .slice(0, limit);
}

function addRun(record) {
  const runs = readJson(RUNS_FILE, []);
  const entry = {
    id: record.id || `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    playerName: String(record.playerName || '大肥鱼').slice(0, 24),
    planetId: record.planetId || 'ice',
    planetName: record.planetName || '❄️ 冰雪星球',
    difficultyId: record.difficultyId || 'normal',
    difficultyName: record.difficultyName || '⚔️ 标准怪潮',
    level: Number(record.level || 1),
    kills: Number(record.kills || 0),
    gold: Number(record.gold || 0),
    survivalSec: Math.round(Number(record.survivalSec || 0)),
    dangerLevel: Number(record.dangerLevel || 1),
    score: Number(record.score || 0),
    createdAt: new Date().toISOString()
  };
  runs.push(entry);
  // Keep top 100 runs to bound file size
  const trimmed = runs
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 100);
  writeJson(RUNS_FILE, trimmed);
  return entry;
}

function getProfile() {
  return readJson(PROFILE_FILE, {
    playerName: '大肥鱼',
    preferredDifficulty: 'normal',
    muted: false,
    totalRuns: 0,
    bestScore: 0,
    totalKills: 0
  });
}

function updateProfile(patch) {
  const curr = getProfile();
  const next = {
    ...curr,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  writeJson(PROFILE_FILE, next);
  return next;
}

function clearRuns() {
  writeJson(RUNS_FILE, []);
}

module.exports = {
  getRuns,
  addRun,
  clearRuns,
  getProfile,
  updateProfile
};
