const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('SoughtOut Remote Server Running');
});

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

// Store online users: { userId: { socketId, name, role } }
const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log('New connection:', socket.id);

  // 1. JOIN - Worker or Admin joins
  socket.on('join', ({ userId, name, role }) => {
    socket.data.userId = userId;
    socket.data.role = role;
    onlineUsers.set(userId, { socketId: socket.id, name, role });
    socket.join(userId);
    console.log(`${name} (${role}) joined as ${userId}`);
    // Tell everyone who is online
    io.emit('online-list', Array.from(onlineUsers.entries()).map(([id, u]) => ({ id, name: u.name, role: u.role })));
  });

  // 2. ADMIN -> WORKER: Request to connect
  socket.on('request-connect', ({ workerId, adminName, adminId }) => {
    console.log(`${adminName} wants to connect to ${workerId}`);
    io.to(workerId).emit('connect-request', { adminName, adminId, adminSocketId: socket.id });
  });

  // 3. WORKER -> ADMIN: Accept / Decline
  socket.on('connect-response', ({ adminId, accepted, workerName }) => {
    console.log(`${workerName} ${accepted ? 'ACCEPTED' : 'DECLINED'} ${adminId}`);
    io.to(adminId).emit('connect-response', { accepted, workerName });
    if (accepted) {
      io.emit('session-started', { adminId, workerId: socket.data.userId, workerName, time: new Date().toISOString() });
    }
  });

    // WEEK 2: WebRTC Signaling - relay only, server never sees screen
  socket.on('signal', ({ to, data }) => {
    io.to(to).emit('signal', { from: socket.data.userId, data });
  });
  

  // 4. DISCONNECT
  socket.on('disconnect-session', ({ otherId }) => {
    io.to(otherId).emit('session-ended', { by: socket.data.userId });
  });

  socket.on('disconnect', () => {
    if (socket.data.userId) {
      onlineUsers.delete(socket.data.userId);
      io.emit('online-list', Array.from(onlineUsers.entries()).map(([id, u]) => ({ id, name: u.name, role: u.role })));
    }
  });
});

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
  console.log(`SoughtOut Remote server running on port ${PORT}`);
});