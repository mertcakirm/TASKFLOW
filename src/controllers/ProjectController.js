const ProjectService = require('../services/ProjectService');
const _context = require('../context/context');
const ProjectRepository = require('../repositories/ProjectRepository');

// Hatalar Express 5 tarafından errorHandler middleware'ine iletilir.
class ProjectController {
  
  // 1. Tüm projeleri listele
  async getAllProjects(req, res) {
    const result = await projectService.getAllProjects(req.query, req.user.id);
    return res.status(200).json({
      success: true,
      data: result
    });
  }

  // 2. ID'ye göre proje getir (Owner bilgisiyle)
  async getProjectById(req, res) {
    const { id } = req.params;
    const project = await projectService.getProjectById(id, req.user.id);
    return res.status(200).json({
      success: true,
      data: project
    });
  }

  // 3. Yeni proje oluştur
  async createProject(req, res) {
    const userId = req.user.id; 
    const newProject = await projectService.createProject(req.body, userId);
      
    return res.status(201).json({
      success: true,
      message: 'Proje başarıyla oluşturuldu.',
      data: newProject
    });
  }

  // 4. Projeyi güncelle (Sadece proje sahibi)
  async updateProject(req, res) {
    const { id } = req.params;
    const userId = req.user.id;
    const updatedProject = await projectService.updateProject(id, req.body, userId);
      
    return res.status(200).json({
      success: true,
      message: 'Proje başarıyla güncellendi.',
      data: updatedProject
    });
  }

  // 5. Projeyi sil (Sadece proje sahibi)
  async deleteProject(req, res) {
    const { id } = req.params;
    const userId = req.user.id;
    await projectService.deleteProject(id, userId);
      
    return res.status(200).json({
      success: true,
      message: 'Proje başarıyla silindi.'
    });
  }

  // 6. Belirli bir kullanıcıya ait projeleri getir
  async getProjectsByOwner(req, res) {
    // Eğer parametrede ownerId verilmişse onu, verilmemişse giriş yapan kullanıcının ID'sini al
    const ownerId = req.params.ownerId || req.user.id;
    const result = await projectService.getProjectsByOwner(ownerId, req.query, req.user.id);
      
    return res.status(200).json({
      success: true,
      data: result
    });
  }
}

const projectRepository = new ProjectRepository(_context);
const projectService = new ProjectService(projectRepository);

module.exports = new ProjectController();