const { Project, User } = require('../context/context');
const BaseRepository = require('./BaseRepository');

class ProjectRepository extends BaseRepository {
  constructor() {
    super(Project);
  }

  async findByIdWithOwner(id) {
    return await this.model.findByPk(id, {
      include: [{ model: User, as: 'Owner', attributes: ['id', 'name', 'email'] }],
    });
  }
}

module.exports = ProjectRepository;
