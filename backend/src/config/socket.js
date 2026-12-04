'use strict';

const { Server } = require('socket.io');
const env = require('./env');
const logger = require('./logger');

let io = null;

function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || origin.includes('vercel.app') || origin.includes('localhost') || env.cors.allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  logger.info('[Socket.IO] Initialised with in-memory adapter');

  return io;
}

function getIO() {
  if (!io) {
    throw new Error('[Socket.IO] Not initialised. Call initSocket(httpServer) first.');
  }
  return io;
}

module.exports = { initSocket, getIO };
