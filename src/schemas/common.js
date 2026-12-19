const { z } = require('zod');

z.config(z.locales.tr());

const listQuery = (sortFields, filters = {}) =>
  z.object({
    page: z.coerce.number().int().min(1).max(1000000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z.enum(sortFields).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    ...filters,
  });

const id = z.string().min(1).max(10);
const title = z.string().trim().min(1).max(255);
const longText = z.string().max(10000);
const search = z.string().trim().min(1).max(255).optional();

const flag = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();
// true: sadece silinmiş (geri alınabilir) kayıtlar
const deleted = flag;

// Düzenlenen kaydın GET ile gelen sürümü
const version = z.number().int().min(0);

module.exports = { z, listQuery, id, title, longText, search, flag, deleted, version };
