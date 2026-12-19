const BaseRepository = require("./BaseRepository");
const { Task } = require("../context/context");

class TaskRepository extends BaseRepository {
    constructor() {
        super(Task);
    }
}

module.exports = TaskRepository;