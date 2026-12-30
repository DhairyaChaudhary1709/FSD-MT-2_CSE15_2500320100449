const express = require('express');
const {
  addFood,
  getAllFoods,
  getFoodById,
  updateFood,
  deleteFood,
} = require('../controllers/foodController');

const router = express.Router();

router.post('/', addFood);
router.get('/', getAllFoods);
router.get('/:id', getFoodById);
router.put('/:id', updateFood);
router.delete('/:id', deleteFood);

module.exports = router;
