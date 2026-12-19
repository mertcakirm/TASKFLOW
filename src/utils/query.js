const MAX_LIMIT = 100;
const MAX_PAGE = 1000000;

const clamp = (value, fallback, max) => Math.min(max, Math.max(1, parseInt(value, 10) || fallback));

const parsePagination = (queryParams) => {
  const page = clamp(queryParams.page, 1, MAX_PAGE);
  const limit = clamp(queryParams.limit, 10, MAX_LIMIT);
  return { page, limit, offset: (page - 1) * limit };
};

// Modelde olmayan sıralama alanları createdAt'e düşer.
const parseOrder = (queryParams, model) => {
  const sortBy = Object.keys(model.rawAttributes).includes(queryParams.sortBy) ? queryParams.sortBy : 'createdAt';
  const sortOrder = String(queryParams.sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  return [[sortBy, sortOrder]];
};

// Sadece izin verilen alanları alır (id, ownerId gibi alanlar istekten yazılamaz).
const pick = (data, fields) => {
  return Object.fromEntries(Object.entries(data ?? {}).filter(([key]) => fields.includes(key)));
};

module.exports = { parsePagination, parseOrder, pick };
