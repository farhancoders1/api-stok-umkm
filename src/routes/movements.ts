import { Router } from 'express';
import { z } from 'zod';
import { MovementType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const movementSchema = z.object({
  productId: z.string().min(1, 'Produk wajib dipilih'),
  type: z.enum(['IN', 'OUT']),
  quantity: z.coerce.number().int().min(1, 'Jumlah minimal 1'),
  notes: z.string().max(255).optional(),
});

router.get('/', async (req, res) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const productId = typeof req.query.productId === 'string' ? req.query.productId : '';

    const where: Record<string, unknown> = {};
    if (type === 'IN' || type === 'OUT') {
      where.type = type as MovementType;
    }
    if (productId) {
      where.productId = productId;
    }

    const movements = await prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { id: true, sku: true, name: true, unit: true } },
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ movements });
  } catch (err) {
    console.error('Get movements error:', err);
    res.status(500).json({ error: 'Gagal memuat riwayat pergerakan stok.' });
  }
});

router.post('/', async (req: AuthRequest, res) => {
  try {
    const parsed = movementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const { productId, type, quantity, notes } = parsed.data;
    const userId = req.userId!;

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      if (type === 'OUT' && product.stock < quantity) {
        throw new Error(`INSUFFICIENT_STOCK:${product.stock}`);
      }

      const newStock = type === 'IN' ? product.stock + quantity : product.stock - quantity;

      const updatedProduct = await tx.product.update({
        where: { id: productId },
        data: { stock: newStock },
        include: { category: true },
      });

      const movement = await tx.stockMovement.create({
        data: {
          productId,
          userId,
          type: type as MovementType,
          quantity,
          notes: notes?.trim() || null,
        },
        include: {
          product: { select: { id: true, sku: true, name: true, unit: true } },
          user: { select: { id: true, name: true } },
        },
      });

      return { movement, product: updatedProduct };
    });

    res.status(201).json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PRODUCT_NOT_FOUND') {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      const available = msg.split(':')[1];
      res.status(400).json({ error: `Stok tidak mencukupi. Stok tersedia: ${available}.` });
      return;
    }
    console.error('Create movement error:', err);
    res.status(500).json({ error: 'Gagal mencatat transaksi stok.' });
  }
});

export default router;
