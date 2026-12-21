import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const productSchema = z.object({
  sku: z.string().min(1, 'SKU wajib diisi').max(50),
  name: z.string().min(1, 'Nama produk wajib diisi').max(150),
  unit: z.string().min(1, 'Satuan wajib diisi').default('pcs'),
  buyPrice: z.coerce.number().int().min(0, 'Harga beli tidak boleh negatif'),
  sellPrice: z.coerce.number().int().min(0, 'Harga jual tidak boleh negatif'),
  stock: z.coerce.number().int().min(0, 'Stok tidak boleh negatif'),
  minStock: z.coerce.number().int().min(0, 'Minimum stok tidak boleh negatif'),
  categoryId: z.string().min(1, 'Kategori wajib dipilih'),
});

router.get('/', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (categoryId) {
      where.categoryId = categoryId;
    }

    let products = await prisma.product.findMany({
      where,
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    });

    if (status === 'empty') {
      products = products.filter((p) => p.stock === 0);
    } else if (status === 'low') {
      products = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
    } else if (status === 'safe') {
      products = products.filter((p) => p.stock > p.minStock);
    }

    res.json({ products });
  } catch (err) {
    console.error('Get products error:', err);
    res.status(500).json({ error: 'Gagal memuat produk.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id as string },
      include: { category: true },
    });
    if (!product) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    res.json({ product });
  } catch (err) {
    console.error('Get product error:', err);
    res.status(500).json({ error: 'Gagal memuat detail produk.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const data = parsed.data;
    const existing = await prisma.product.findUnique({ where: { sku: data.sku.trim().toUpperCase() } });
    if (existing) {
      res.status(409).json({ error: 'SKU sudah digunakan oleh produk lain.' });
      return;
    }

    const product = await prisma.product.create({
      data: {
        ...data,
        sku: data.sku.trim().toUpperCase(),
        name: data.name.trim(),
        unit: data.unit.trim(),
      },
      include: { category: true },
    });
    res.status(201).json({ product });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Gagal menambah produk.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const id = req.params.id as string;
    const data = parsed.data;
    const product = await prisma.product.update({
      where: { id },
      data: {
        ...data,
        sku: data.sku.trim().toUpperCase(),
        name: data.name.trim(),
        unit: data.unit.trim(),
      },
      include: { category: true },
    });
    res.json({ product });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(400).json({ error: 'Gagal mengubah produk.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.product.delete({ where: { id: req.params.id as string } });
    res.json({ message: 'Produk berhasil dihapus.' });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(400).json({ error: 'Gagal menghapus produk.' });
  }
});

export default router;
