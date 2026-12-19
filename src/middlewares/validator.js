const validateRequiredFields = (requiredFields) => {
  return (req, res, next) => {
    const missingFields = [];

    for (const field of requiredFields) {
      const value = req.body?.[field];
      if (typeof value !== 'string' || value.trim() === '') {
        missingFields.push(field);
      }
    }

    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Eksik, boş veya metin olmayan zorunlu alanlar: ${missingFields.join(', ')}`,
      });
    }

    next();
  };
};
//body içini kontrol eden middleware. Eksik, boş veya metin olmayan alan varsa 400 döner.

module.exports = { validateRequiredFields };
