const Order = require('../models/Order');
const Food = require('../models/Food');
const Cart = require('../models/Cart');
const { isValidObjectId } = require('../middleware/errorHandler');

const ALLOWED_STATUS_UPDATES = ['Out for Delivery', 'Delivered'];

// POST /api/orders - Place a new order (from request items or user's cart)
const placeOrder = async (req, res, next) => {
  try {
    const { userName, items: requestedItems, deliveryAddress } = req.body;

    if (!userName || !deliveryAddress) {
      return res.status(400).json({
        success: false,
        message: 'userName and deliveryAddress are required',
      });
    }

    let sourceItems = requestedItems;
    let orderedFromCart = false;

    if (!Array.isArray(sourceItems) || sourceItems.length === 0) {
      const cartItems = await Cart.find({ userName: userName.trim() });
      if (cartItems.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No order items provided and user cart is empty',
        });
      }
      sourceItems = cartItems.map((c) => ({
        foodId: c.foodId,
        quantity: c.quantity,
      }));
      orderedFromCart = true;
    }

    // Aggregate quantities in case the same foodId appears multiple times
    const aggregatedMap = new Map();
    for (const item of sourceItems) {
      if (!item.foodId || !isValidObjectId(item.foodId)) {
        return res.status(400).json({
          success: false,
          message: `Invalid foodId: ${item.foodId}`,
        });
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Each item quantity must be a positive integer greater than zero',
        });
      }
      const key = String(item.foodId);
      aggregatedMap.set(key, (aggregatedMap.get(key) || 0) + item.quantity);
    }

    const orderItems = [];
    let totalAmount = 0;

    for (const [foodId, quantity] of aggregatedMap.entries()) {
      const food = await Food.findById(foodId);
      if (!food) {
        return res.status(404).json({
          success: false,
          message: `Food item not found: ${foodId}`,
        });
      }
      if (food.availableQuantity < quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${food.itemName}. Available: ${food.availableQuantity}, Requested: ${quantity}`,
        });
      }

      const subtotal = food.price * quantity;
      totalAmount += subtotal;
      orderItems.push({
        foodId: food._id,
        itemName: food.itemName,
        price: food.price,
        quantity,
        subtotal,
      });
    }

    // Atomically decrement stock and roll back if any concurrent update causes insufficiency
    const decremented = [];
    for (const item of orderItems) {
      const updated = await Food.findOneAndUpdate(
        { _id: item.foodId, availableQuantity: { $gte: item.quantity } },
        { $inc: { availableQuantity: -item.quantity } },
        { returnDocument: 'after' }
      );
      if (!updated) {
        for (const prev of decremented) {
          await Food.findByIdAndUpdate(prev.foodId, {
            $inc: { availableQuantity: prev.quantity },
          });
        }
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${item.itemName}`,
        });
      }
      decremented.push(item);
    }

    const order = await Order.create({
      userName: userName.trim(),
      items: orderItems,
      deliveryAddress: deliveryAddress.trim(),
      totalAmount,
      orderStatus: 'Placed',
    });

    if (orderedFromCart) {
      await Cart.deleteMany({ userName: userName.trim() });
    }

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders - Retrieve all orders
const getAllOrders = async (req, res, next) => {
  try {
    const orders = await Order.find().sort({ orderDate: -1 });
    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/:id - Retrieve an order by ID
const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID format' });
    }

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/orders/:id/status - Update order status
const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { orderStatus } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID format' });
    }

    if (!orderStatus || !ALLOWED_STATUS_UPDATES.includes(orderStatus)) {
      return res.status(400).json({
        success: false,
        message: `orderStatus must be one of: ${ALLOWED_STATUS_UPDATES.join(', ')}`,
      });
    }

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    order.orderStatus = orderStatus;
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      data: order,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  placeOrder,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
};
