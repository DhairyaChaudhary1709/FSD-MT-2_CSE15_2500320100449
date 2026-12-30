process.env.USE_IN_MEMORY_DB = 'true';

const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');

let server;
let baseUrl;

const request = async (method, path, body) => {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
};

const runTests = async () => {
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  try {
    // --- Module 1: Food Item Management ---
    const badFood = await request('POST', '/api/foods', {
      itemName: 'Invalid Pizza',
      category: 'Pizza',
      price: 0,
      availableQuantity: 5,
    });
    assert.equal(badFood.status, 400);

    const negQtyFood = await request('POST', '/api/foods', {
      itemName: 'Invalid Burger',
      category: 'Burger',
      price: 100,
      availableQuantity: -1,
    });
    assert.equal(negQtyFood.status, 400);

    const createdFood1 = await request('POST', '/api/foods', {
      itemName: 'Margherita Pizza',
      category: 'Pizza',
      price: 250,
      availableQuantity: 10,
      description: 'Classic cheese pizza',
    });
    assert.equal(createdFood1.status, 201);
    assert.equal(createdFood1.data.data.itemName, 'Margherita Pizza');
    const pizzaId = createdFood1.data.data._id;

    const createdFood2 = await request('POST', '/api/foods', {
      itemName: 'Veg Burger',
      category: 'Burger',
      price: 120,
      availableQuantity: 5,
      description: 'Crispy veg patty',
    });
    assert.equal(createdFood2.status, 201);
    const burgerId = createdFood2.data.data._id;

    const allFoods = await request('GET', '/api/foods');
    assert.equal(allFoods.status, 200);
    assert.equal(allFoods.data.count, 2);

    const singleFood = await request('GET', `/api/foods/${pizzaId}`);
    assert.equal(singleFood.status, 200);
    assert.equal(singleFood.data.data.price, 250);

    const notFoundFood = await request(
      'GET',
      `/api/foods/${new mongoose.Types.ObjectId()}`
    );
    assert.equal(notFoundFood.status, 404);

    const invalidIdFood = await request('GET', '/api/foods/invalid-id');
    assert.equal(invalidIdFood.status, 400);

    const updatedFood = await request('PUT', `/api/foods/${pizzaId}`, {
      price: 300,
    });
    assert.equal(updatedFood.status, 200);
    assert.equal(updatedFood.data.data.price, 300);

    // --- Module 2: Cart Management ---
    const badCartQty = await request('POST', '/api/cart', {
      userName: 'rahul',
      foodId: pizzaId,
      quantity: 0,
    });
    assert.equal(badCartQty.status, 400);

    const overStockCart = await request('POST', '/api/cart', {
      userName: 'rahul',
      foodId: pizzaId,
      quantity: 99,
    });
    assert.equal(overStockCart.status, 400);

    const addCart1 = await request('POST', '/api/cart', {
      userName: 'rahul',
      foodId: pizzaId,
      quantity: 2,
    });
    assert.equal(addCart1.status, 201);
    const cartItemId = addCart1.data.data._id;

    const addCart2 = await request('POST', '/api/cart', {
      userName: 'rahul',
      foodId: burgerId,
      quantity: 1,
    });
    assert.equal(addCart2.status, 201);
    const burgerCartId = addCart2.data.data._id;

    const getCart = await request('GET', '/api/cart/rahul');
    assert.equal(getCart.status, 200);
    assert.equal(getCart.data.count, 2);
    assert.equal(getCart.data.totalCartValue, 300 * 2 + 120 * 1);

    const updateCart = await request('PUT', `/api/cart/${cartItemId}`, {
      quantity: 3,
    });
    assert.equal(updateCart.status, 200);
    assert.equal(updateCart.data.data.quantity, 3);

    const deleteBurgerCart = await request('DELETE', `/api/cart/${burgerCartId}`);
    assert.equal(deleteBurgerCart.status, 200);

    // --- Module 3: Order Management ---
    // Place order from remaining cart (3 x Margherita Pizza @ 300 = 900)
    const orderRes = await request('POST', '/api/orders', {
      userName: 'rahul',
      deliveryAddress: 'Sector 62, Noida',
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.data.data.totalAmount, 900);
    assert.equal(orderRes.data.data.orderStatus, 'Placed');
    const orderId = orderRes.data.data._id;

    // Verify stock reduced from 10 to 7
    const pizzaAfterOrder = await request('GET', `/api/foods/${pizzaId}`);
    assert.equal(pizzaAfterOrder.data.data.availableQuantity, 7);

    // Verify cart was cleared
    const cartAfterOrder = await request('GET', '/api/cart/rahul');
    assert.equal(cartAfterOrder.data.count, 0);

    // Insufficient stock order check
    const overOrder = await request('POST', '/api/orders', {
      userName: 'rahul',
      deliveryAddress: 'Sector 62, Noida',
      items: [{ foodId: pizzaId, quantity: 20 }],
    });
    assert.equal(overOrder.status, 400);

    const allOrders = await request('GET', '/api/orders');
    assert.equal(allOrders.status, 200);
    assert.equal(allOrders.data.count, 1);

    const singleOrder = await request('GET', `/api/orders/${orderId}`);
    assert.equal(singleOrder.status, 200);

    const invalidStatus = await request('PUT', `/api/orders/${orderId}/status`, {
      orderStatus: 'Cancelled',
    });
    assert.equal(invalidStatus.status, 400);

    const outForDelivery = await request('PUT', `/api/orders/${orderId}/status`, {
      orderStatus: 'Out for Delivery',
    });
    assert.equal(outForDelivery.status, 200);
    assert.equal(outForDelivery.data.data.orderStatus, 'Out for Delivery');

    const delivered = await request('PUT', `/api/orders/${orderId}/status`, {
      orderStatus: 'Delivered',
    });
    assert.equal(delivered.status, 200);
    assert.equal(delivered.data.data.orderStatus, 'Delivered');

    // Delete food item check
    const deletedBurger = await request('DELETE', `/api/foods/${burgerId}`);
    assert.equal(deletedBurger.status, 200);

    // Unknown route -> 404
    const unknownRoute = await request('GET', '/api/unknown');
    assert.equal(unknownRoute.status, 404);

    console.log('ALL API TESTS PASSED!');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
};

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
