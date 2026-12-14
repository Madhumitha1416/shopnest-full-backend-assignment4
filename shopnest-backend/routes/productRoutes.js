const express = require('express');
const {
  getProducts,
  getProductsByCategory,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect } = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/adminMiddleware');

const router = express.Router();

router.get('/', getProducts); // supports ?category= and ?maxPrice=
router.post('/', protect, adminOnly, createProduct);

// Must be declared before "/:id" so "category" is not treated as an id.
router.get('/category/:category', getProductsByCategory);

router.get('/:id', getProductById);
router.put('/:id', protect, adminOnly, updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);

module.exports = router;
