// server.js
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static(path.join(__dirname, 'public')));

// Route the main URL (/) directly to tv.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'tv.html'));
});

// Store active rooms: { "1234": { tv: ws, phone: ws } }
const rooms = {};

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    // TV creates a room
    if (data.type === 'create_room') {
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      rooms[code] = { tv: ws, phone: null };
      ws.roomCode = code;
      ws.role = 'tv';
      ws.send(JSON.stringify({ type: 'room_created', code }));
    }

    // Phone joins a room
    if (data.type === 'join_room') {
      const room = rooms[data.code];
      if (room && room.tv) {
        room.phone = ws;
        ws.roomCode = data.code;
        ws.role = 'phone';
        ws.send(JSON.stringify({ type: 'joined', code: data.code }));
        room.tv.send(JSON.stringify({ type: 'phone_connected' }));
      } else {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid Room Code' }));
      }
    }

    // Forward gyroscope/swing data from Phone -> TV
    if (data.type === 'swing' && ws.roomCode && rooms[ws.roomCode]?.tv) {
      rooms[ws.roomCode].tv.send(JSON.stringify(data));
    }
  });

  ws.on('close', () => {
    if (ws.roomCode && rooms[ws.roomCode]) {
      if (ws.role === 'tv') delete rooms[ws.roomCode];
      if (ws.role === 'phone' && rooms[ws.roomCode].tv) {
        rooms[ws.roomCode].tv.send(JSON.stringify({ type: 'phone_disconnected' }));
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
