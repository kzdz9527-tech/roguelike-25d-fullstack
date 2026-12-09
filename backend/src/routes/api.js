const express = require('express');
const { getClientConfig } = require('../config/gameData');
const tuning = require('../config/tuning');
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

// ============ ADMIN / LIVE TUNING BACKOFFICE API ============

router.get('/admin/tuning', (_req, res) => {
  res.json({
    tuning: tuning.getTuning(),
    defaults: tuning.getDefaults(),
    meta: getClientConfig()
  });
});

router.put('/admin/tuning', (req, res) => {
  const patch = req.body || {};
  const updated = tuning.updateTuning(patch);
  res.json({ ok: true, tuning: updated });
});

router.post('/admin/tuning/reset', (req, res) => {
  const section = req.body && typeof req.body.section === 'string' ? req.body.section : null;
  const updated = tuning.resetTuning(section);
  res.json({ ok: true, tuning: updated });
});

router.get('/admin/sessions', (req, res) => {
  const wsCtrl = req.app.locals.wsController;
  res.json({
    uptimeSec: Math.round(process.uptime()),
    sessions: wsCtrl ? wsCtrl.getActiveSessionsSummary() : []
  });
});

router.post('/admin/sessions/action', (req, res) => {
  const wsCtrl = req.app.locals.wsController;
  const { action, sessionId } = req.body || {};
  if (!action || typeof action !== 'string') {
    return res.status(400).json({ ok: false, error: 'Missing action' });
  }
  const affected = wsCtrl ? wsCtrl.runActionOnSessions(action, sessionId || null) : 0;
  res.json({ ok: true, affected });
});

router.delete('/admin/runs', (_req, res) => {
  store.clearRuns();
  res.json({ ok: true });
});

module.exports = router;
