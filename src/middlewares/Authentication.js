const { verifyToken, passwordStamp } = require('../utils/jwt');
const { User } = require('../context/context');

// 1. Token doğrulama ve kullanıcıyı (id, role vb.) req.user'a atama
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Erişim reddedildi: Token bulunamadı.' });
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    return res.status(403).json({ message: 'Geçersiz veya süresi dolmuş token.' });
  }

  // Rol token'dan değil veritabanından okunur: silinen veya rolü değişen kullanıcı hemen etkilenir
  const user = await User.findByPk(decoded.id);
  if (!user || decoded.pwd !== passwordStamp(user.password)) {
    return res.status(401).json({ message: 'Oturum geçersiz. Lütfen tekrar giriş yapın.' });
  }

  req.user = { id: user.id, role: user.role };
  next();
};

// 2. Rol kontrolü middleware
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Yetkilendirme başarısız: Kullanıcı bulunamadı.' });
    }

    const userRole = req.user.role ? req.user.role.toLowerCase() : '';
    const normalizedRoles = roles.map(role => role.toLowerCase());
    
    if (!normalizedRoles.includes(userRole)) {
      return res.status(403).json({ message: 'Erişim yetkiniz bulunmamaktadır.' });
    }

    next();
  };
};


module.exports = {
  authenticateToken,
  requireRole,
};