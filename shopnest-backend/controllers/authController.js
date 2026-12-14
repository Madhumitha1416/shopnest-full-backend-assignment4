const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { EMAIL_REGEX, isNonEmptyString } = require('../utils/validators');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

// POST /api/auth/register  (public) - always creates a role "user"
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  const errors = [];

  if (!isNonEmptyString(name) || name.trim().length < 2) errors.push('Name must be at least 2 characters');
  if (!isNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) errors.push('A valid email is required');
  if (typeof password !== 'string' || password.length < 8) errors.push('Password must be at least 8 characters');
  if (errors.length) throw new ApiError(400, 'Validation failed', errors);

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.findOne({ email: normalizedEmail })) {
    throw new ApiError(409, 'A user with this email already exists');
  }

  // `role` from the request body is deliberately ignored: public users can never become admin.
  const user = await User.create({ name: name.trim(), email: normalizedEmail, password, role: 'user' });

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: { user: publicUser(user), token: generateToken(user._id) },
  });
});

// POST /api/auth/login  (public)
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!isNonEmptyString(email) || typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: { user: publicUser(user), token: generateToken(user._id) },
  });
});

// GET /api/auth/me  (private)
const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: publicUser(req.user) } });
});

module.exports = { register, login, getMe };
