const Order = require('../models/Order');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isValidObjectId, validateObjectId, isNonEmptyString } = require('../utils/validators');

const { ORDER_STATUSES } = Order;

// Atomically reserve stock for each item. If any item lacks stock, everything reserved so far is released.
const reserveStock = async (lines) => {
  const reserved = [];
  for (const line of lines) {
    const result = await Product.updateOne(
      { _id: line.product, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity } }
    );
    if (result.modifiedCount !== 1) {
      await releaseStock(reserved);
      throw new ApiError(400, `Insufficient stock for product "${line.name}"`);
    }
    reserved.push(line);
  }
  return reserved;
};

const releaseStock = async (lines) => {
  await Promise.all(
    lines.map((line) => Product.updateOne({ _id: line.product }, { $inc: { stock: line.quantity } }))
  );
};

const validateOrderInput = (body) => {
  const { items, shippingAddress } = body || {};
  const errors = [];

  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Validation failed', ['items must be a non-empty array']);
  }
  if (items.length > 50) {
    throw new ApiError(400, 'Validation failed', ['An order cannot contain more than 50 distinct items']);
  }

  const quantities = new Map(); // productId -> quantity (duplicates merged)
  items.forEach((item, i) => {
    const productId = item && item.product;
    const qty = item && item.quantity;
    let ok = true;
    if (!isValidObjectId(productId)) {
      errors.push(`items[${i}].product must be a valid product id`);
      ok = false;
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      errors.push(`items[${i}].quantity must be a whole number between 1 and 100`);
      ok = false;
    }
    if (ok) quantities.set(productId, (quantities.get(productId) || 0) + qty);
  });

  let address;
  if (shippingAddress !== undefined) {
    if (!shippingAddress || typeof shippingAddress !== 'object' || Array.isArray(shippingAddress)) {
      errors.push('shippingAddress must be an object');
    } else {
      ['address', 'city', 'postalCode', 'country'].forEach((f) => {
        if (!isNonEmptyString(shippingAddress[f])) errors.push(`shippingAddress.${f} is required`);
      });
      address = {
        address: String(shippingAddress.address || '').trim(),
        city: String(shippingAddress.city || '').trim(),
        postalCode: String(shippingAddress.postalCode || '').trim(),
        country: String(shippingAddress.country || '').trim(),
      };
    }
  }

  if (errors.length) throw new ApiError(400, 'Validation failed', errors);
  return { quantities, address };
};

// POST /api/orders  (private)
const createOrder = asyncHandler(async (req, res) => {
  const { quantities, address } = validateOrderInput(req.body);

  const ids = [...quantities.keys()];
  const products = await Product.find({ _id: { $in: ids } });
  const found = new Map(products.map((p) => [String(p._id), p]));

  const missing = ids.filter((id) => !found.has(id));
  if (missing.length) {
    throw new ApiError(404, `Product(s) not found: ${missing.join(', ')}`);
  }

  // Prices come from the database, never from the client. Totals are computed in cents to avoid float drift.
  let totalCents = 0;
  const lines = ids.map((id) => {
    const product = found.get(id);
    const quantity = quantities.get(id);
    totalCents += Math.round(product.price * 100) * quantity;
    return { product: product._id, name: product.name, price: product.price, quantity };
  });

  const reserved = await reserveStock(lines);

  let order;
  try {
    order = await Order.create({
      user: req.user._id,
      items: lines,
      shippingAddress: address,
      totalAmount: totalCents / 100,
    });
  } catch (err) {
    await releaseStock(reserved);
    throw err;
  }

  await order.populate('user', 'name email');
  res.status(201).json({ success: true, message: 'Order created successfully', data: order });
});

// GET /api/orders/my  (private)
const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id })
    .populate('user', 'name email')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, count: orders.length, data: orders });
});

// GET /api/orders  (admin)
const getAllOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find().populate('user', 'name email').sort({ createdAt: -1 });
  res.status(200).json({ success: true, count: orders.length, data: orders });
});

// GET /api/orders/:id  (owner or admin)
const getOrderById = asyncHandler(async (req, res) => {
  validateObjectId(req.params.id, 'order id');
  const order = await Order.findById(req.params.id).populate('user', 'name email');
  if (!order) throw new ApiError(404, 'Order not found');

  const ownerId = String(order.user._id || order.user);
  if (req.user.role !== 'admin' && ownerId !== String(req.user._id)) {
    throw new ApiError(403, 'Forbidden: you can only view your own orders');
  }
  res.status(200).json({ success: true, data: order });
});

// PUT /api/orders/:id/status  (admin)
const updateOrderStatus = asyncHandler(async (req, res) => {
  validateObjectId(req.params.id, 'order id');

  const { status } = req.body || {};
  if (!isNonEmptyString(status)) {
    throw new ApiError(400, 'Validation failed', [`status is required. Allowed: ${ORDER_STATUSES.join(', ')}`]);
  }
  const newStatus = ORDER_STATUSES.find((s) => s.toLowerCase() === status.trim().toLowerCase());
  if (!newStatus) {
    throw new ApiError(400, `Invalid status "${status}". Allowed: ${ORDER_STATUSES.join(', ')}`);
  }

  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found');

  if (order.status === 'Cancelled' || order.status === 'Delivered') {
    throw new ApiError(400, `Order is already ${order.status} and its status can no longer be changed`);
  }

  if (newStatus === 'Cancelled') {
    await releaseStock(order.items.map((i) => ({ product: i.product, quantity: i.quantity })));
  }

  order.status = newStatus;
  await order.save();
  await order.populate('user', 'name email');

  res.status(200).json({ success: true, message: `Order status updated to ${newStatus}`, data: order });
});

module.exports = { createOrder, getMyOrders, getAllOrders, getOrderById, updateOrderStatus };
