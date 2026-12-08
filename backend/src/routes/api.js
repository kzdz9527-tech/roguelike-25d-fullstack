const express = require('express');
const { getClientConfig } = require('../config/gameData');
const store = require('../storage/store');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'roguelike-25d-backend',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

router.get('/config', (_req, res) => {
  res.json(getClientConfig());
});

router.get('/runs', (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  res.json({ runs: store.getRuns(limit) });
});

router.post('/runs', (req, res) => {
  const body = req.body || {};
  const saved = store.addRun(body);
  res.status(201).json({ run: saved });
});

router.get('/profile', (_req, res) => {
  res.json({ profile: store.getProfile() });
});

router.put('/profile', (req, res) => {
  const body = req.body || {};
  const allowed = {};
  if (typeof body.playerName === 'string') allowed.playerName = body.playerName.slice(0, 24) || '大肥鱼';
  if (typeof body.preferredDifficulty === 'string') allowed.preferredDifficulty = body.preferredDifficulty;
  if (typeof body.muted === 'boolean') allowed.muted = body.muted;
  const updated = store.updateProfile(allowed);
  res.json({ profile: updated });
});

module.exports = router;
