const express = require('express');
const {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
} = require('../controllers/orderController');
const { protect } = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/adminMiddleware');

const router = express.Router();

router.post('/', protect, createOrder);
router.get('/', protect, adminOnly, getAllOrders);

// Must be declared before "/:id".
router.get(['/my', '/myorders'], protect, getMyOrders);

router.get('/:id', protect, getOrderById);
router.put('/:id/status', protect, adminOnly, updateOrderStatus);
router.patch('/:id/status', protect, adminOnly, updateOrderStatus);

module.exports = router;
