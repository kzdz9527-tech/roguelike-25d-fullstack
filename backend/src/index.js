const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const apiRouter = require('./routes/api');
const { attachWebSocketServer } = require('./ws/wsServer');

const PORT = Number(process.env.PORT) || 3001;
const app = express();

app.use(cors());
app.use(express.json());

// REST API routes
app.use('/api', apiRouter);

// Optionally serve frontend static files for single-command local launch
const frontendDir = path.join(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendDir));

const server = http.createServer(app);
attachWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`[roguelike-25d-backend] HTTP + WebSocket server listening on http://localhost:${PORT}`);
  console.log(`[roguelike-25d-backend] REST API: http://localhost:${PORT}/api/health`);
  console.log(`[roguelike-25d-backend] WebSocket: ws://localhost:${PORT}/ws`);
});
