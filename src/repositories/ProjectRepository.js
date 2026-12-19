const { Project } = require('../context/context');
const BaseRepository = require('./BaseRepository');

class ProjectRepository extends BaseRepository {
  constructor() {
    super(Project);
  }
}

module.exports = ProjectRepository;
