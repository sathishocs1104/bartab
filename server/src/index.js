import http from 'node:http';
import { createApp } from './app.js';
import { initSocket } from './socket/index.js';
import { config } from './config.js';

const server = http.createServer(createApp());
initSocket(server);
server.listen(config.port, '0.0.0.0', () => console.log(`Easy Bar API + sockets on :${config.port}`));
