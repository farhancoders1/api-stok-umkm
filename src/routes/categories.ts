import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const categorySchema = z.object({
  name: z.string().min(1, 'Nama kategori wajib diisi').max(100),
});

router.get('/', async (_req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
    res.json({ categories });
  } catch (err) {
    console.error('Get categories error:', err);
    res.status(500).json({ error: 'Gagal memuat kategori.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const name = parsed.data.name.trim();
    const existing = await prisma.category.findUnique({ where: { name } });
    if (existing) {
      res.status(409).json({ error: 'Kategori sudah ada.' });
      return;
    }

    const category = await prisma.category.create({
      data: { name },
      include: { _count: { select: { products: true } } },
    });
    res.status(201).json({ category });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Gagal menambah kategori.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0].message });
      return;
    }

    const id = req.params.id as string;
    const name = parsed.data.name.trim();
    const category = await prisma.category.update({
      where: { id },
      data: { name },
      include: { _count: { select: { products: true } } },
    });
    res.json({ category });
  } catch (err) {
    console.error('Update category error:', err);
    res.status(400).json({ error: 'Gagal mengubah kategori.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = req.params.id as string;
    const count = await prisma.product.count({ where: { categoryId: id } });
    if (count > 0) {
      res.status(400).json({ error: 'Kategori tidak dapat dihapus karena masih memiliki produk.' });
      return;
    }
    await prisma.category.delete({ where: { id } });
    res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(400).json({ error: 'Gagal menghapus kategori.' });
  }
});

export default router;
