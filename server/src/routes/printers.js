import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { HttpError, asyncHandler } from '../errors.js';
import { requireManager, requireStaff } from '../middleware/requireStaff.js';
import { currentTenant } from '../tenantContext.js';
import { audit } from '../services/audit.js';
import {
  buildEscPosTestPage,
  isLocalPrinterIp,
  isValidIpv4,
  listPrinters,
  sendToWifiPrinter,
  syncBillingSettingsPrinter,
} from '../services/printerService.js';

const router = Router();

const ipAddressSchema = z
  .string()
  .trim()
  .min(1, 'Printer IP address is required')
  .refine(isValidIpv4, 'Enter a valid IPv4 address (e.g. 192.168.1.204)')
  .refine(isLocalPrinterIp, 'Printer IP must be on a local/private network (e.g. 192.168.x.x, 10.x.x.x, 172.16-31.x.x)');

const printerBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Printer name is required').max(60, 'Printer name must be 60 characters or less'),
    ipAddress: ipAddressSchema,
    port: z.coerce.number().int().min(1, 'Port must be between 1 and 65535').max(65535, 'Port must be between 1 and 65535').default(9100),
    paperWidth: z.union([z.literal(58), z.literal(80), z.literal('58'), z.literal('80')]).transform((v) => (Number(v) === 58 ? 58 : 80)).default(80),
    isActive: z.boolean().default(true),
  })
  .strict();

const printerUpdateSchema = z
  .object({
    name: z.string().trim().min(1, 'Printer name is required').max(60, 'Printer name must be 60 characters or less').optional(),
    ipAddress: ipAddressSchema.optional(),
    port: z.coerce.number().int().min(1, 'Port must be between 1 and 65535').max(65535, 'Port must be between 1 and 65535').optional(),
    paperWidth: z.union([z.literal(58), z.literal(80), z.literal('58'), z.literal('80')]).transform((v) => (Number(v) === 58 ? 58 : 80)).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

function serializePrinter(p) {
  return {
    id: p.id,
    name: p.name,
    ipAddress: p.ipAddress,
    port: p.port,
    paperWidth: p.paperWidth,
    isActive: p.isActive,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

router.get('/printers', requireStaff, asyncHandler(async (req, res) => {
  const activeOnly = req.staff.role !== 'MANAGER' || req.query.activeOnly === 'true';
  const printers = await listPrinters(prisma, { activeOnly });
  res.json({ success: true, printers: printers.map(serializePrinter) });
}));

router.post('/printers', ...requireManager, asyncHandler(async (req, res) => {
  const data = printerBodySchema.parse(req.body ?? {});
  const printer = await prisma.$transaction(async (tx) => {
    const existing = await tx.printer.findUnique({
      where: { ipAddress_port: { ipAddress: data.ipAddress, port: data.port } },
    });
    if (existing) {
      throw new HttpError(409, `A printer at ${data.ipAddress}:${data.port} already exists.`);
    }
    const created = await tx.printer.create({ data });
    await syncBillingSettingsPrinter(tx);
    await audit(tx, {
      actorType: 'MANAGER',
      actorId: req.staff.id,
      action: 'PRINTER_CREATED',
      data: { printerId: created.id, ...data },
    });
    return created;
  });
  res.status(201).json({ success: true, printer: serializePrinter(printer) });
}));

router.put('/printers/:id', ...requireManager, asyncHandler(async (req, res) => {
  const patch = printerUpdateSchema.parse(req.body ?? {});
  const printer = await prisma.$transaction(async (tx) => {
    const current = await tx.printer.findUnique({ where: { id: req.params.id } });
    if (!current) throw new HttpError(404, 'Printer not found');
    const nextIp = patch.ipAddress ?? current.ipAddress;
    const nextPort = patch.port ?? current.port;
    const duplicate = await tx.printer.findFirst({
      where: { ipAddress: nextIp, port: nextPort, id: { not: current.id } },
    });
    if (duplicate) {
      throw new HttpError(409, `A printer at ${nextIp}:${nextPort} already exists.`);
    }
    const updated = await tx.printer.update({
      where: { id: current.id },
      data: patch,
    });
    await syncBillingSettingsPrinter(tx);
    await audit(tx, {
      actorType: 'MANAGER',
      actorId: req.staff.id,
      action: 'PRINTER_UPDATED',
      data: { printerId: updated.id, patch },
    });
    return updated;
  });
  res.json({ success: true, printer: serializePrinter(printer) });
}));

router.delete('/printers/:id', ...requireManager, asyncHandler(async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const current = await tx.printer.findUnique({ where: { id: req.params.id } });
    if (!current) throw new HttpError(404, 'Printer not found');
    await tx.printer.delete({ where: { id: current.id } });
    await syncBillingSettingsPrinter(tx);
    await audit(tx, {
      actorType: 'MANAGER',
      actorId: req.staff.id,
      action: 'PRINTER_DELETED',
      data: { printerId: current.id, name: current.name, ipAddress: current.ipAddress, port: current.port },
    });
  });
  res.json({ success: true });
}));

router.post('/printers/:id/test', ...requireManager, asyncHandler(async (req, res) => {
  const printer = await prisma.printer.findUnique({ where: { id: req.params.id } });
  if (!printer) throw new HttpError(404, 'Printer not found');
  if (!isLocalPrinterIp(printer.ipAddress)) {
    throw new HttpError(400, 'Printer IP must be on a local/private network.');
  }
  const barName = currentTenant()?.bar?.name || config.business?.name || 'Bar Easy';
  await sendToWifiPrinter({
    ip: printer.ipAddress,
    port: printer.port,
    payload: buildEscPosTestPage(printer.paperWidth, barName),
  });
  res.json({
    success: true,
    ok: true,
    printer: serializePrinter(printer),
  });
}));

export default router;
