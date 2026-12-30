const Food = require('../models/Food');
const { isValidObjectId } = require('../middleware/errorHandler');

// POST /api/foods - Add a new food item
const addFood = async (req, res, next) => {
  try {
    const { itemName, category, price, availableQuantity, description } = req.body;

    const food = await Food.create({
      itemName,
      category,
      price,
      availableQuantity,
      description,
    });

    res.status(201).json({
      success: true,
      message: 'Food item created successfully',
      data: food,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/foods - Retrieve all food items
const getAllFoods = async (req, res, next) => {
  try {
    const foods = await Food.find().sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      count: foods.length,
      data: foods,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/foods/:id - Retrieve a food item by ID
const getFoodById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid food ID format' });
    }

    const food = await Food.findById(id);
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food item not found' });
    }

    res.status(200).json({
      success: true,
      data: food,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/foods/:id - Update a food item
const updateFood = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid food ID format' });
    }

    const food = await Food.findByIdAndUpdate(id, req.body, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!food) {
      return res.status(404).json({ success: false, message: 'Food item not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Food item updated successfully',
      data: food,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/foods/:id - Delete a food item
const deleteFood = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid food ID format' });
    }

    const food = await Food.findByIdAndDelete(id);
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food item not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Food item deleted successfully',
      data: food,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  addFood,
  getAllFoods,
  getFoodById,
  updateFood,
  deleteFood,
};
