const toFindOptions = ({ page, limit, sortBy, sortOrder }) => ({
  limit,
  offset: (page - 1) * limit,
  order: [[sortBy, sortOrder]],
});

const toPage = ({ count, rows }, { page, limit }) => ({
  data: rows,
  pagination: { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) },
});

module.exports = { toFindOptions, toPage };
