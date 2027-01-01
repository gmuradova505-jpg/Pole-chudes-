const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.get('/health', (req, res) => res.json({ ok: true, service: 'sozler-meydani-v3' }));
app.use(express.static(path.join(__dirname, 'public')));

const srv = http.createServer(app);
const io = new Server(srv);
require('./socket')(io);

const port = Number(process.env.PORT) || 3000;
srv.listen(port, () => console.log(`http://localhost:${port}`));
