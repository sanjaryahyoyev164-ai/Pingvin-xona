const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');

const TOKEN = process.env.BOT_TOKEN || '';

function valid(initData, token) {
  try {
    const p = new URLSearchParams(initData);
    const hash = p.get('hash');
    p.delete('hash');
    const str = [...p.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)
      .map(([k, v]) => k + '=' + v).join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
    return crypto.createHmac('sha256', secret).update(str).digest('hex') === hash;
  } catch (e) { return false; }
}

const srv = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  } else { res.writeHead(404); res.end(); }
});

const io = new Server(srv);

io.on('connection', (s) => {
  s.on('join', (d) => {
    d = d || {};
    const room = String(d.room || 'main').slice(0, 32);
    let name = String(d.name || 'Mehmon').slice(0, 30);
    if (TOKEN) {
      if (!valid(d.initData, TOKEN)) return s.emit('denied');
      try { name = JSON.parse(new URLSearchParams(d.initData).get('user')).first_name; } catch (e) {}
    }
    const members = io.sockets.adapter.rooms.get(room);
    if (members && members.size >= 2) return s.emit('full');
    s.join(room);
    s.data.room = room;
    s.data.name = name;
    s.to(room).emit('peer', { name });
    for (const id of members || []) {
      const o = io.sockets.sockets.get(id);
      if (o) s.emit('peer', { name: o.data.name });
    }
  });

  s.on('move', (m) => {
    if (!s.data.room || !m) return;
    s.to(s.data.room).emit('move', { x: +m.x || 0, z: +m.z || 0, r: +m.r || 0, mv: m.mv ? 1 : 0 });
  });

  s.on('emote', (e) => {
    if (s.data.room && (e === 'hug' || e === 'dance')) s.to(s.data.room).emit('emote', e);
  });

  s.on('disconnect', () => {
    if (s.data.room) s.to(s.data.room).emit('left');
  });
});

srv.listen(process.env.PORT || 3000, () => console.log('Server ishga tushdi'));
