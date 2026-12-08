import { tenantContext, tenantId, tenantRoom } from '../tenantContext.js';
import { resolveHost, hostOf } from '../middleware/tenant.js';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { parse } from 'cookie';
import { config } from '../config.js';
import { prisma, platformDb } from '../db.js';
import { findCustomerViewMembership } from '../services/sessionService.js';
import { loadSessionData, viewTab } from '../services/tabService.js';

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, config.prod ? {} : { cors: { origin: true, credentials: true } });

  io.use(async (socket, next) => {
    try {
      const context = await resolveHost(hostOf(socket.handshake.headers.host));
      if (context.platform) throw new Error('unauthorized');
      socket.data.tenantContext = context;
      next();
    } catch { next(new Error('Bar unavailable')); }
  });

  // Authenticate every connection: JWT for staff, device cookie for customers.
  io.use((socket, next) => tenantContext.run(socket.data.tenantContext, async () => {
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const p = jwt.verify(token, config.jwtSecret);
        if (p.typ !== 'staff' || (p.tenant || 'legacy') !== tenantId() || (p.barVersion ?? 0) !== (socket.data.tenantContext.bar?.accessVersion ?? 0)) throw new Error();
        socket.data.expiresAt = p.exp * 1000;
        socket.data.delegation = p.delegation;
        if (p.delegation) {
          const admin = await platformDb.platformAdmin.findUnique({ where: { id: p.delegation.adminId } });
          if (!admin?.active || admin.tokenVersion !== p.delegation.adminVersion) throw new Error();
        }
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
  }));

  io.on('connection', (socket) => tenantContext.run(socket.data.tenantContext, async () => {
    socket.join(tenantRoom('all'));
    if (socket.data.delegation) socket.join(`platform-admin:${socket.data.delegation.adminId}`);
    // Socket callbacks do not inherit the HTTP request context.
    const on = (event, handler) => socket.on(event, (...args) => tenantContext.run(socket.data.tenantContext, async () => {
      try {
        if (socket.data.expiresAt && socket.data.expiresAt <= Date.now()) return socket.disconnect(true);
        if (socket.data.tenantContext.bar) {
          const fresh = await platformDb.bar.findUnique({ where: { id: socket.data.tenantContext.bar.id } });
          if (!fresh?.enabled || fresh.accessVersion !== socket.data.tenantContext.bar.accessVersion) return socket.disconnect(true);
        }
        if (socket.data.delegation) {
          const admin = await platformDb.platformAdmin.findUnique({ where: { id: socket.data.delegation.adminId } });
          if (!admin?.active || admin.tokenVersion !== socket.data.delegation.adminVersion) return socket.disconnect(true);
        }
        await handler(...args);
      } catch { socket.disconnect(true); }
    }));
    if (socket.data.expiresAt) {
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));
      socket.on('disconnect', () => clearTimeout(timer));
    }
    const v = socket.data.viewer;
    if (v.kind === 'staff') {
      socket.join(tenantRoom('staff'));
      socket.join(tenantRoom(`staff:${v.id}`));
      if (v.role === 'MANAGER') socket.join(tenantRoom('managers'));
      on('watch', async ({ sessionId } = {}) => {
        if (typeof sessionId !== 'string') return;
        // Staff may follow any table's session; the room is chosen by the server after validating the id.
        const s = await prisma.session.findUnique({ where: { id: sessionId }, select: { id: true } });
        if (!s) return;
        socket.join(tenantRoom(`session:${s.id}`));
        socket.emit('tab:update', viewTab(await loadSessionData(s.id), { kind: 'staff' }));
      });
      on('unwatch', ({ sessionId } = {}) => typeof sessionId === 'string' && socket.leave(tenantRoom(`session:${sessionId}`)));
      return;
    }

    socket.join(tenantRoom(`device:${v.deviceId}`));
    const attach = async () => {
      const m = await findCustomerViewMembership(v.deviceId);
      if (!m) return socket.emit('tab:update', null);
      socket.join(tenantRoom(`session:${m.sessionId}`));
      socket.emit('tab:update', viewTab(await loadSessionData(m.sessionId), v));
    };
    on('resync', attach);
    await attach();
  }));
  return io;
}

// Called after a customer scan so their already-open sockets follow the new session.
export function joinDevice(deviceId, sessionId) {
  io?.in(tenantRoom(`device:${deviceId}`)).socketsJoin(tenantRoom(`session:${sessionId}`));
}

// End the rejected guest's live view and stop subsequent updates from this tab.
export function removeDevice(deviceId, sessionId) {
  const room = tenantRoom(`device:${deviceId}`);
  io?.to(room).emit('tab:update', null);
  io?.in(room).socketsLeave(tenantRoom(`session:${sessionId}`));
}

// Push the full fresh tab to everyone in the session room, each through their own role's lens.
export async function publishSession(sessionId) {
  if (!io) return;
  const data = await loadSessionData(sessionId);
  const sockets = await io.in(tenantRoom(`session:${sessionId}`)).fetchSockets();
  for (const s of sockets) {
    if (s.data.delegation) {
      const admin = await platformDb.platformAdmin.findUnique({ where: { id: s.data.delegation.adminId } });
      if (!admin?.active || admin.tokenVersion !== s.data.delegation.adminVersion) { s.disconnect(true); continue; }
    }
    const viewer = s.data.viewer.kind === 'staff' ? { kind: 'staff' } : s.data.viewer;
    s.emit('tab:update', viewTab(data, viewer));
  }
  io.to(tenantRoom('staff')).emit('tables:update');
  io.to(tenantRoom('managers')).emit('disputes:update');
}

// Draft/sent rounds change what waiters see even before any session exists.
export function publishStaff() {
  io?.to(tenantRoom('staff')).emit('tables:update');
}

// "Customer asked for the bill": every logged-in staff phone gets an alert to process it.
export async function notifyBillRequested(sessionId) {
  if (!io) return;
  const s = await prisma.session.findUnique({ where: { id: sessionId }, include: { table: true, booking: true } });
  if (!s) return;
  io.to(tenantRoom('staff')).emit('bill:requested', { sessionId: s.id, bookingId: s.bookingId, table: s.table.name, seats: s.booking?.seats ?? [], customerName: s.booking?.customerName ?? null });
}

export function publishMenu() {
  io?.to(tenantRoom('staff')).emit('menu:update');
}

export function publishWaiters(staffId) {
  if (staffId) {
    io?.to(tenantRoom(`staff:${staffId}`)).emit('staff:revoked');
    io?.in(tenantRoom(`staff:${staffId}`)).disconnectSockets(true);
  }
  io?.to(tenantRoom('managers')).emit('waiters:update');
}

export function disconnectBar(barId) { io?.in(`${barId}:all`).disconnectSockets(true); }

export function disconnectPlatformAdmin(id) { io?.in(`platform-admin:${id}`).disconnectSockets(true); }
