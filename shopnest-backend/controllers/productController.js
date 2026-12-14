const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateObjectId, isNonEmptyString, escapeRegex } = require('../utils/validators');

const ALLOWED_FIELDS = ['name', 'description', 'price', 'category', 'image', 'stock'];

const pickFields = (body) => {
  const data = {};
  ALLOWED_FIELDS.forEach((f) => {
    if (body[f] !== undefined) data[f] = body[f];
  });
  return data;
};

// Validates types of any supplied fields. When `requireAll` is true, name/price/category are mandatory.
const validateProductData = (data, requireAll) => {
  const errors = [];

  if (requireAll || data.name !== undefined) {
    if (!isNonEmptyString(data.name)) errors.push('Name is required and must be a non-empty string');
  }
  if (requireAll || data.price !== undefined) {
    if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price < 0) {
      errors.push('Price is required and must be a number greater than or equal to 0');
    }
  }
  if (requireAll || data.category !== undefined) {
    if (!isNonEmptyString(data.category)) errors.push('Category is required and must be a non-empty string');
  }
  if (data.description !== undefined && typeof data.description !== 'string') {
    errors.push('Description must be a string');
  }
  if (data.image !== undefined && typeof data.image !== 'string') {
    errors.push('Image must be a string (URL)');
  }
  if (data.stock !== undefined && (!Number.isInteger(data.stock) || data.stock < 0)) {
    errors.push('Stock must be a whole number greater than or equal to 0');
  }

  if (errors.length) throw new ApiError(400, 'Validation failed', errors);
};

// GET /api/products?category=&maxPrice=
const getProducts = asyncHandler(async (req, res) => {
  const { category, maxPrice } = req.query;
  const filter = {};

  if (category !== undefined) {
    if (typeof category !== 'string' || !category.trim()) {
      throw new ApiError(400, 'category must be a non-empty string');
    }
    filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, 'i');
  }

  if (maxPrice !== undefined) {
    const max = Number(maxPrice);
    if (typeof maxPrice !== 'string' || maxPrice.trim() === '' || !Number.isFinite(max) || max < 0) {
      throw new ApiError(400, 'maxPrice must be a non-negative number');
    }
    filter.price = { $lte: max };
  }

  const products = await Product.find(filter).sort({ createdAt: -1 });
  res.status(200).json({ success: true, count: products.length, data: products });
});

// GET /api/products/category/:category
const getProductsByCategory = asyncHandler(async (req, res) => {
  const category = (req.params.category || '').trim();
  if (!category) throw new ApiError(400, 'Category is required');

  const products = await Product.find({ category: new RegExp(`^${escapeRegex(category)}$`, 'i') }).sort({
    createdAt: -1,
  });
  res.status(200).json({ success: true, count: products.length, data: products });
});

// GET /api/products/:id
const getProductById = asyncHandler(async (req, res) => {
  validateObjectId(req.params.id, 'product id');
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  res.status(200).json({ success: true, data: product });
});

// POST /api/products  (admin)
const createProduct = asyncHandler(async (req, res) => {
  const data = pickFields(req.body || {});
  validateProductData(data, true);
  const product = await Product.create(data);
  res.status(201).json({ success: true, message: 'Product created successfully', data: product });
});

// PUT /api/products/:id  (admin)
const updateProduct = asyncHandler(async (req, res) => {
  validateObjectId(req.params.id, 'product id');
  const data = pickFields(req.body || {});
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, `Provide at least one field to update: ${ALLOWED_FIELDS.join(', ')}`);
  }
  validateProductData(data, false);

  const product = await Product.findByIdAndUpdate(req.params.id, data, {
    new: true,
    runValidators: true,
  });
  if (!product) throw new ApiError(404, 'Product not found');
  res.status(200).json({ success: true, message: 'Product updated successfully', data: product });
});

// DELETE /api/products/:id  (admin)
const deleteProduct = asyncHandler(async (req, res) => {
  validateObjectId(req.params.id, 'product id');
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  res.status(200).json({ success: true, message: 'Product deleted successfully', data: { _id: product._id } });
});

module.exports = {
  getProducts,
  getProductsByCategory,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
