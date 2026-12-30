const Cart = require('../models/Cart');
const Food = require('../models/Food');
const { isValidObjectId } = require('../middleware/errorHandler');

// POST /api/cart - Add an item to cart
const addToCart = async (req, res, next) => {
  try {
    const { userName, foodId, quantity } = req.body;

    if (!userName || !foodId || quantity === undefined) {
      return res.status(400).json({
        success: false,
        message: 'userName, foodId, and quantity are required',
      });
    }

    if (!isValidObjectId(foodId)) {
      return res.status(400).json({ success: false, message: 'Invalid foodId format' });
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be a positive integer greater than zero',
      });
    }

    const food = await Food.findById(foodId);
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food item not found' });
    }

    const existingItem = await Cart.findOne({ userName: userName.trim(), foodId });
    const totalRequestedQty = existingItem ? existingItem.quantity + quantity : quantity;

    if (totalRequestedQty > food.availableQuantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available quantity: ${food.availableQuantity}`,
      });
    }

    if (existingItem) {
      existingItem.quantity = totalRequestedQty;
      await existingItem.save();
      const populated = await existingItem.populate('foodId');
      return res.status(200).json({
        success: true,
        message: 'Cart item quantity updated',
        data: populated,
      });
    }

    const cartItem = await Cart.create({
      userName: userName.trim(),
      foodId,
      quantity,
    });

    const populated = await cartItem.populate('foodId');
    res.status(201).json({
      success: true,
      message: 'Item added to cart',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/cart/:userName - Retrieve a user's cart
const getUserCart = async (req, res, next) => {
  try {
    const { userName } = req.params;
    const cartItems = await Cart.find({ userName: userName.trim() })
      .populate('foodId')
      .sort({ addedAt: -1 });

    const totalCartValue = cartItems.reduce((sum, item) => {
      const price = item.foodId ? item.foodId.price : 0;
      return sum + price * item.quantity;
    }, 0);

    res.status(200).json({
      success: true,
      count: cartItems.length,
      totalCartValue,
      data: cartItems,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/cart/:id - Update cart item quantity
const updateCartQuantity = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { quantity } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid cart item ID format' });
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be a positive integer greater than zero',
      });
    }

    const cartItem = await Cart.findById(id);
    if (!cartItem) {
      return res.status(404).json({ success: false, message: 'Cart item not found' });
    }

    const food = await Food.findById(cartItem.foodId);
    if (!food) {
      return res.status(404).json({ success: false, message: 'Referenced food item not found' });
    }

    if (quantity > food.availableQuantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient stock. Available quantity: ${food.availableQuantity}`,
      });
    }

    cartItem.quantity = quantity;
    await cartItem.save();
    const populated = await cartItem.populate('foodId');

    res.status(200).json({
      success: true,
      message: 'Cart quantity updated',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/cart/:id - Remove an item from cart
const removeFromCart = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid cart item ID format' });
    }

    const cartItem = await Cart.findByIdAndDelete(id);
    if (!cartItem) {
      return res.status(404).json({ success: false, message: 'Cart item not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Item removed from cart',
      data: cartItem,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addToCart,
  getUserCart,
  updateCartQuantity,
  removeFromCart,
};
