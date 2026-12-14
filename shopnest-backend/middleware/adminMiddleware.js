const ApiError = require('../utils/ApiError');

// Must be used after `protect`.
const adminOnly = (req, res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Not authorized: please log in'));
  }
  if (req.user.role !== 'admin') {
    return next(new ApiError(403, 'Forbidden: admin access required'));
  }
  next();
};

module.exports = { adminOnly };
