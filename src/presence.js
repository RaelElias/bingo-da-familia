'use strict';
/* Quem está conectado agora (só na memória). */
const { ONLINE_MS } = require('./config');

const seen = new Map();
const isOnline = (token) => Date.now() - (seen.get(token) || 0) < ONLINE_MS;

module.exports = { seen, isOnline };
