const toFindOptions = ({ page, limit, sortBy, sortOrder }) => ({
  limit,
  offset: (page - 1) * limit,
  // id: aynı saniyede oluşan kayıtlar sayfalar arasında yer değiştirmesin
  order: [
    [sortBy, sortOrder],
    ['id', sortOrder],
  ],
});

const toPage = ({ count, rows }, { page, limit }) => ({
  data: rows,
  pagination: { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) },
});

module.exports = { toFindOptions, toPage };
