const { Op } = require("sequelize");
const { Task } = require("../context/context");
const { parsePagination, parseOrder, pick } = require("../utils/query");

const WRITABLE_FIELDS = ['name', 'description', 'status'];

class ProjectService {
  constructor(projectRepository) {
    this.projectRepository = projectRepository;
  }

  // Kullanıcının sahibi olduğu veya görev aldığı projeler
  async visibleTo(userId) {
    const tasks = await Task.findAll({ attributes: ['projectId'], where: { assigneeId: userId }, group: ['projectId'] });
    return { [Op.or]: [{ ownerId: userId }, { id: tasks.map((task) => task.projectId) }] };
  }

  // 1. Kullanıcının görebildiği projeleri sayfalama (pagination) ve sıralama desteğiyle getir
  async getAllProjects(queryParams, userId) {
    const { page, limit, offset } = parsePagination(queryParams);

    const where = { [Op.and]: [await this.visibleTo(userId)] };

    if (queryParams.status) {
      where.status = queryParams.status;
    }

    if (queryParams.search) {
      const searchTerm = `%${queryParams.search}%`;
      
      where[Op.or] = [
        { name: { [Op.like]: searchTerm } }, 
        { description: { [Op.like]: searchTerm } }
      ];
    }

    const options = {
      where,
      limit,
      offset,
      order: parseOrder(queryParams, this.projectRepository.model)
    };

    const { count, rows } = await this.projectRepository.model.findAndCountAll(options);
    const totalPages = Math.ceil(count / limit) || 1;

    return {
      totalItems: count,
      totalPages: totalPages,
      currentPage: page,
      projects: rows
    };
  }

  // 2. ID'ye göre projeyi sahibiyle (Owner) birlikte getir
  async getProjectById(id, userId) {
    const project = await this.projectRepository.findByIdWithOwner(id);
    if (!project) {
      const error = new Error('Proje bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    const canView = project.ownerId === userId
      || await Task.count({ where: { projectId: id, assigneeId: userId } }) > 0;
    if (!canView) {
      const error = new Error('Bu projeyi görüntüleme yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }

    return project;
  }

  // 3. Yeni proje oluştur (ownerId'yi oturum açan kullanıcıdan otomatik ata)
  async createProject(projectData, userId) {
    const dataToCreate = {
      ...pick(projectData, WRITABLE_FIELDS),
      ownerId: userId
    };

    return await this.projectRepository.create(dataToCreate);
  }

  // 4. Projeyi güncelle (Sadece proje sahibi güncelleyebilir)
  async updateProject(id, updateData, userId) {
    const project = await this.projectRepository.findById(id);
    if (!project) {
      const error = new Error('Proje bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    // Yetki kontrolü (Ownership check)
    if (project.ownerId !== userId) {
      const error = new Error('Bu projeyi güncelleme yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }

    return await this.projectRepository.update(id, pick(updateData, WRITABLE_FIELDS));
  }

  // 5. Projeyi sil (Sadece proje sahibi silebilir)
  async deleteProject(id, userId) {
    const project = await this.projectRepository.findById(id);
    if (!project) {
      const error = new Error('Proje bulunamadı.');
      error.statusCode = 404;
      throw error;
    }

    if (project.ownerId !== userId) {
      const error = new Error('Bu projeyi silme yetkiniz yok.');
      error.statusCode = 403;
      throw error;
    }

    return await this.projectRepository.delete(id);
  }

  // 6. Belirli bir kullanıcıya ait projeleri sayfalama ile getir
  async getProjectsByOwner(ownerId, queryParams, userId) {
    const { page, limit, offset } = parsePagination(queryParams);

    const where = { ownerId, [Op.and]: [await this.visibleTo(userId)] };

    if (queryParams.status) {
      where.status = queryParams.status;
    }
    
    const options = {
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']]
    };

    const { count, rows } = await this.projectRepository.model.findAndCountAll(options);

    return {
      totalItems: count,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      projects: rows
    };
  }
}

module.exports = ProjectService;