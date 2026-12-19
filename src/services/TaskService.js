const { Op } = require('sequelize');
const { Project, User } = require('../context/context');
const { parsePagination, parseOrder, pick } = require('../utils/query');

const WRITABLE_FIELDS = ['title', 'description', 'status', 'priority', 'projectId', 'assigneeId'];

class TaskService {
  constructor(taskRepository) {
    this.taskRepository = taskRepository;
  }

  // 1. Kullanıcıya atanan veya kullanıcının projelerindeki görevleri getir
  async getAllTasks(queryParams, userId) {
    const { page, limit, offset } = parsePagination(queryParams);

    const where = {
      [Op.and]: [{ [Op.or]: [{ assigneeId: userId }, { '$Project.ownerId$': userId }] }],
    };

    // Durum filtresi
    if (queryParams.status) {
      where.status = queryParams.status;
    }
    
    // Öncelik filtresi
    if (queryParams.priority) {
      where.priority = queryParams.priority;
    }

    // Kişiye (Assignee) göre filtreleme 
    if (queryParams.assigneeId) {
      where.assigneeId = queryParams.assigneeId;
    }

    // Arama filtresi 
    if (queryParams.search) {
      const searchTerm = `%${queryParams.search}%`;
      
      where[Op.or] = [
        { title: { [Op.like]: searchTerm } },
        { description: { [Op.like]: searchTerm } }
      ];
    }

    const options = {
      where,
      limit,
      offset,
      order: parseOrder(queryParams, this.taskRepository.model),
      include: [
        { model: Project, as: 'Project', attributes: ['id', 'name'] },
        { model: User, as: 'Assignee', attributes: ['id', 'name', 'email'] }
      ]
    };

    const { count, rows } = await this.taskRepository.findAndCountAll(options);

    const totalPages = Math.ceil(count / limit) || 1;

    return {
      data: rows,
      pagination: {
        totalItems: count,
        itemCount: rows.length,
        itemsPerPage: limit,
        totalPages: totalPages,
        currentPage: page,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    };
  }

  // 2. ID'ye göre görevi proje ve atanan kişi (Assignee) bilgileriyle getir
  async getTaskById(id, userId) {
    const task = await this.taskRepository.findById(id, {
      include: [
        { model: Project, as: 'Project', attributes: ['id', 'name', 'ownerId'] },
        { model: User, as: 'Assignee', attributes: ['id', 'name', 'email'] }
      ]
    });

    if (!task) {
      const error = new Error('Görev bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    if (task.Project.ownerId !== userId && task.assigneeId !== userId) {
      const error = new Error('Bu göreve erişim yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }

    return task;
  }

  // Proje var olmalı ve kullanıcı projenin sahibi olmalı
  async assertProjectOwner(projectId, userId) {
    const project = await Project.findByPk(projectId);
    if (!project) {
      const error = new Error('Görevin ekleneceği proje bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    if (project.ownerId !== userId) {
      const error = new Error('Bu projeye görev ekleme yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }
  }

  // 3. Yeni görev oluştur
  async createTask(taskData, userId) {
    await this.assertProjectOwner(taskData.projectId, userId);

    return await this.taskRepository.create(pick(taskData, WRITABLE_FIELDS));
  }

  // 4. Görevi güncelle (Proje sahibi tüm alanları, göreve atanmış kişi sadece durumu değiştirebilir)
  async updateTask(id, updateData, userId) {
    const task = await this.getTaskById(id, userId);
    const data = pick(updateData, WRITABLE_FIELDS);

    if (task.Project.ownerId !== userId && Object.keys(data).some((field) => field !== 'status')) {
      const error = new Error('Size atanan görevin sadece durumunu güncelleyebilirsiniz.');
      error.statusCode = 403;
      throw error;
    }

    if (data.projectId !== undefined && data.projectId !== task.projectId) {
      await this.assertProjectOwner(String(data.projectId), userId);
    }

    return await this.taskRepository.update(id, data);
  }

  // 5. Görevi sil (Sadece proje sahibi silebilir)
  async deleteTask(id, userId) {
    const task = await this.getTaskById(id, userId);

    const project = task.Project;
    if (project.ownerId !== userId) {
      const error = new Error('Bu görevi silme yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }

    return await this.taskRepository.delete(id);
  }

  // 6. Belirli bir projeye ait görevleri sayfalama ile listele
  async getTasksByProject(projectId, queryParams, userId) {
    const project = await Project.findByPk(projectId);
    if (!project) {
      const error = new Error('Proje bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    const { page, limit, offset } = parsePagination(queryParams);

    const where = { projectId };

    // Proje sahibi olmayanlar sadece kendilerine atanan görevleri görür
    if (project.ownerId !== userId) {
      where.assigneeId = userId;
    }

    if (queryParams.status) {
      where.status = queryParams.status;
    }

    const options = {
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
      include: [
        { model: User, as: 'Assignee', attributes: ['id', 'name', 'email'] }
      ]
    };

    const { count, rows } = await this.taskRepository.model.findAndCountAll(options);
    const totalPages = Math.ceil(count / limit) || 1;

    return {
      totalItems: count,
      totalPages: totalPages,
      currentPage: page,
      tasks: rows
    };
  }
}

module.exports = TaskService;