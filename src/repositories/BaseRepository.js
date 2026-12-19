class BaseRepository {
  constructor(model) {
    this.model = model;
  }

  async findById(id, options = {}) {
    return await this.model.findByPk(id, options);
  }

  async create(data, options = {}) {
    return await this.model.create(data, options);
  }

  async findAndCountAll(options = {}) {
    return await this.model.findAndCountAll(options);
  }
}

module.exports = BaseRepository;
