import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.get('/summary', async (_req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { category: true },
    });

    const totalProducts = products.length;
    const totalStock = products.reduce((sum, p) => sum + p.stock, 0);
    const totalValue = products.reduce((sum, p) => sum + p.stock * p.buyPrice, 0);
    const lowStockProducts = products.filter((p) => p.stock <= p.minStock);

    const recentMovements = await prisma.stockMovement.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, sku: true, name: true, unit: true } },
        user: { select: { id: true, name: true } },
      },
    });

    res.json({
      totalProducts,
      totalStock,
      totalValue,
      lowStockCount: lowStockProducts.length,
      lowStockProducts,
      recentMovements,
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
  }
});

export default router;
