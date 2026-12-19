const TaskRepository = require('../repositories/TaskRepository');
const TaskService = require('../services/TaskService');
const _context = require('../context/context');

// Hatalar Express 5 tarafından errorHandler middleware'ine iletilir.
class TaskController {

  constructor(taskService) {
    this.taskService = taskService;
  }

  // 1. Tüm görevleri listele (Sayfalama, sıralama ve filtreleme ile)
  async getAllTasks(req, res) {
    const result = await taskService.getAllTasks(req.query, req.user.id);
    return res.status(200).json({
      success: true,
      data: result
    });
  }

  // 2. ID'ye göre görev detayını getir
  async getTaskById(req, res) {
    const { id } = req.params;
    const task = await taskService.getTaskById(id, req.user.id);
    return res.status(200).json({
      success: true,
      data: task
    });
  }

  // 3. Yeni görev oluştur
  async createTask(req, res) {
    const userId = req.user.id;
    const newTask = await taskService.createTask(req.body, userId);
      
    return res.status(201).json({
      success: true,
      message: 'Görev başarıyla oluşturuldu.',
      data: newTask
    });
  }

  // 4. Görevi güncelle
  async updateTask(req, res) {
    const { id } = req.params;
    const userId = req.user.id;
    const updatedTask = await taskService.updateTask(id, req.body, userId);
      
    return res.status(200).json({
      success: true,
      message: 'Görev başarıyla güncellendi.',
      data: updatedTask
    });
  }

  // 5. Görevi sil
  async deleteTask(req, res) {
    const { id } = req.params;
    const userId = req.user.id;
    await taskService.deleteTask(id, userId);
      
    return res.status(200).json({
      success: true,
      message: 'Görev başarıyla silindi.'
    });
  }

  // 6. Belirli bir projeye ait görevleri listele
  async getTasksByProject(req, res) {
    const { projectId } = req.params;
    const result = await taskService.getTasksByProject(projectId, req.query, req.user.id);
      
    return res.status(200).json({
      success: true,
      data: result
    });
  }
}



const taskRepositoryInstance = new TaskRepository(_context);
const taskService = new TaskService(taskRepositoryInstance);

module.exports = new TaskController(taskService);