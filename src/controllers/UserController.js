const UserRepository = require("../repositories/UserRepository");
const UserService = require("../services/UserService");
const _context = require('../context/context');

// Hatalar Express 5 tarafından errorHandler middleware'ine iletilir.
class UserController {
    
    async changeRole(req, res) {
        const managerId = req.user.id;
        const { userId, newRole } = req.body;
            
        const updatedUser = await userService.changeRole(managerId, userId, newRole);

        return res.status(200).json({
            success: true,
            message: 'Kullanıcının rolü başarıyla değiştirildi.',
            data: updatedUser
        });
    }

    async deleteUser(req, res) {
        const managerId = req.user.id;
        const { userId } = req.params;

        await userService.deleteUser(managerId, userId);

        return res.status(200).json({
            success: true,
            message: 'Kullanıcı başarıyla silindi.'
        });
    }
}


const userRepository = new UserRepository(_context);
const userService = new UserService(userRepository);

module.exports = new UserController(userService);