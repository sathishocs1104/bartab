import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { parse } from 'cookie';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { findCustomerViewMembership } from '../services/sessionService.js';
import { loadSessionData, viewTab } from '../services/tabService.js';

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, config.prod ? {} : { cors: { origin: true, credentials: true } });

  // Authenticate every connection: JWT for staff, device cookie for customers.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const p = jwt.verify(token, config.jwtSecret);
        if (p.typ !== 'staff') throw new Error();
        const staff = await prisma.staff.findUnique({ where: { id: p.sub } });
        if (!staff?.active || staff.tokenVersion !== (p.version ?? 0)) throw new Error();
        socket.data.viewer = { kind: 'staff', id: staff.id, role: staff.role };
        return next();
      } catch {
        return next(new Error('unauthorized'));
      }
    }
    const deviceId = parse(socket.handshake.headers.cookie || '').deviceId;
    if (/^[a-f0-9]{48}$/.test(deviceId || '')) {
      socket.data.viewer = { kind: 'customer', deviceId };
      return next();
    }
    next(new Error('unauthorized'));
  });

  io.on('connection', async (socket) => {
    const v = socket.data.viewer;
    if (v.kind === 'staff') {
      socket.join('staff');
      socket.join(`staff:${v.id}`);
      if (v.role === 'MANAGER') socket.join('managers');
      socket.on('watch', async ({ sessionId } = {}) => {
        if (typeof sessionId !== 'string') return;
        // Staff may follow any table's session; the room is chosen by the server after validating the id.
        const s = await prisma.session.findUnique({ where: { id: sessionId }, select: { id: true } });
        if (!s) return;
        socket.join(`session:${s.id}`);
        socket.emit('tab:update', viewTab(await loadSessionData(s.id), { kind: 'staff' }));
      });
      socket.on('unwatch', ({ sessionId } = {}) => typeof sessionId === 'string' && socket.leave(`session:${sessionId}`));
      return;
    }

    socket.join(`device:${v.deviceId}`);
    const attach = async () => {
      const m = await findCustomerViewMembership(v.deviceId);
      if (!m) return socket.emit('tab:update', null);
      socket.join(`session:${m.sessionId}`);
      socket.emit('tab:update', viewTab(await loadSessionData(m.sessionId), v));
    };
    socket.on('resync', attach);
    attach();
  });
  return io;
}

// Called after a customer scan so their already-open sockets follow the new session.
export function joinDevice(deviceId, sessionId) {
  io?.in(`device:${deviceId}`).socketsJoin(`session:${sessionId}`);
}

// End the rejected guest's live view and stop subsequent updates from this tab.
export function removeDevice(deviceId, sessionId) {
  const room = `device:${deviceId}`;
  io?.to(room).emit('tab:update', null);
  io?.in(room).socketsLeave(`session:${sessionId}`);
}

// Push the full fresh tab to everyone in the session room, each through their own role's lens.
export async function publishSession(sessionId) {
  if (!io) return;
  const data = await loadSessionData(sessionId);
  const sockets = await io.in(`session:${sessionId}`).fetchSockets();
  for (const s of sockets) {
    const viewer = s.data.viewer.kind === 'staff' ? { kind: 'staff' } : s.data.viewer;
    s.emit('tab:update', viewTab(data, viewer));
  }
  io.to('staff').emit('tables:update');
  io.to('managers').emit('disputes:update');
}

// Draft/sent rounds change what waiters see even before any session exists.
export function publishStaff() {
  io?.to('staff').emit('tables:update');
}

// "Customer asked for the bill": every logged-in staff phone gets an alert to process it.
export async function notifyBillRequested(sessionId) {
  if (!io) return;
  const s = await prisma.session.findUnique({ where: { id: sessionId }, include: { table: true, booking: true } });
  if (!s) return;
  io.to('staff').emit('bill:requested', { sessionId: s.id, bookingId: s.bookingId, table: s.table.name, seats: s.booking?.seats ?? [], customerName: s.booking?.customerName ?? null });
}

export function publishMenu() {
  io?.to('staff').emit('menu:update');
}

export function publishWaiters(staffId) {
  if (staffId) {
    io?.to(`staff:${staffId}`).emit('staff:revoked');
    io?.in(`staff:${staffId}`).disconnectSockets(true);
  }
  io?.to('managers').emit('waiters:update');
}
