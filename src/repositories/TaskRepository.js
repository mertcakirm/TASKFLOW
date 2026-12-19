const { Task } = require('../context/context');
const BaseRepository = require('./BaseRepository');

class TaskRepository extends BaseRepository {
  constructor() {
    super(Task);
  }
}

module.exports = TaskRepository;
