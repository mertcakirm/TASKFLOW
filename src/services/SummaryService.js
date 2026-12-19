const { TASK_STATUSES } = require('../constants/enums');
const { overdue } = require('../utils/overdue');

const sum = (rows) => rows.reduce((total, row) => total + row.count, 0);

// Sayılar kullanıcının görebildiği görevlerden hesaplanır
class SummaryService {
  constructor(projectService, taskService) {
    this.projectService = projectService;
    this.taskService = taskService;
  }

  async getSummary(userId) {
    const rows = await this.taskService.countBy(['status'], {}, userId);
    const late = await this.taskService.countBy(['status'], overdue(), userId);
    const countOf = (status) => sum(rows.filter((row) => row.status === status));
    return {
      total: sum(rows),
      overdue: sum(late),
      byStatus: Object.fromEntries(Object.values(TASK_STATUSES).map((status) => [status, countOf(status)])),
    };
  }

  async listProjects(query, userId) {
    const { data, pagination } = await this.projectService.listProjects(query, userId);
    const where = { projectId: data.map((project) => project.id) };
    const rows = await this.taskService.countBy(['projectId', 'status'], where, userId);
    const late = await this.taskService.countBy(['projectId'], { ...where, ...overdue() }, userId);

    const summarize = ({ id, name, status }) => {
      // İptal edilen görevler ilerlemeyi etkilemez
      const own = rows.filter((row) => row.projectId === id && row.status !== TASK_STATUSES.CANCELLED);
      const total = sum(own);
      const completed = sum(own.filter((row) => row.status === TASK_STATUSES.COMPLETED));
      return {
        id,
        name,
        status,
        total,
        completed,
        overdue: sum(late.filter((row) => row.projectId === id)),
        // Aşağı yuvarlanır: %100 ancak tüm görevler bitince görünür
        progress: total === 0 ? 0 : Math.floor((completed / total) * 100),
      };
    };
    return { data: data.map(summarize), pagination };
  }
}

module.exports = SummaryService;
