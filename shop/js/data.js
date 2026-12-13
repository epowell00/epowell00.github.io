/*
 * TestMart seed data.
 * Everything here is fake and exists only to drive UI test automation.
 */
window.TM_DATA = {
  // All accounts share the same password unless noted.
  password: 'Password123!',

  users: {
    standard_user:      { name: 'Standard User',  behavior: 'standard' },
    locked_user:        { name: 'Locked User',    behavior: 'locked' },
    cart_error_user:    { name: 'Cart Error User', behavior: 'cart_error' },
    checkout_fail_user: { name: 'Checkout Fail User', behavior: 'checkout_fail' },
    slow_user:          { name: 'Slow User',      behavior: 'slow' },
    expired_user:       { name: 'Expired User',   behavior: 'expired_password' }
  },

  // stock: 0 = out of stock. failAdd: always fails to add to cart.
  products: [
    { id: 101, name: 'Wireless Headphones',  category: 'Electronics', price: 79.99,  stock: 25, rating: 4.5,
      description: 'Over-ear Bluetooth headphones with 30-hour battery life and active noise cancellation.' },
    { id: 102, name: 'Smart Watch',          category: 'Electronics', price: 199.00, stock: 10, rating: 4.2,
      description: 'Fitness tracking, heart-rate monitoring, and notifications on your wrist.' },
    { id: 103, name: '4K Action Camera',     category: 'Electronics', price: 249.50, stock: 0,  rating: 4.7,
      description: 'Waterproof action camera that records 4K at 60fps. Currently unavailable.' },
    { id: 104, name: 'USB-C Charging Cable', category: 'Electronics', price: 12.99,  stock: 100, rating: 4.0,
      description: 'Braided 2m USB-C to USB-C cable supporting 100W fast charging.' },
    { id: 201, name: 'Cotton T-Shirt',       category: 'Clothing',    price: 19.99,  stock: 50, rating: 4.1,
      description: 'Soft 100% cotton crew-neck tee. Machine washable.' },
    { id: 202, name: 'Running Shoes',        category: 'Clothing',    price: 89.95,  stock: 2,  rating: 4.6,
      description: 'Lightweight running shoes with responsive cushioning. Low stock: only 2 left.' },
    { id: 203, name: 'Winter Jacket',        category: 'Clothing',    price: 149.00, stock: 0,  rating: 4.8,
      description: 'Insulated, water-resistant winter jacket. Currently unavailable.' },
    { id: 301, name: 'Coffee Maker',         category: 'Home',        price: 59.99,  stock: 15, rating: 3.9,
      description: '12-cup programmable drip coffee maker with auto shut-off.' },
    { id: 302, name: 'Desk Lamp',            category: 'Home',        price: 34.50,  stock: 30, rating: 4.3,
      description: 'Dimmable LED desk lamp with adjustable arm and USB charging port.' },
    { id: 303, name: 'Glitched Blender',     category: 'Home',        price: 44.00,  stock: 20, rating: 2.1, failAdd: true,
      description: 'This item always fails to add to the cart. Use it to test add-to-cart error handling.' },
    { id: 401, name: 'Paperback Novel',      category: 'Books',       price: 14.99,  stock: 40, rating: 4.4,
      description: 'A best-selling mystery novel. 352 pages.' },
    { id: 402, name: 'Cookbook',             category: 'Books',       price: 27.00,  stock: 8,  rating: 4.0,
      description: 'Over 200 weeknight recipes with full-color photos.' }
  ],

  promoCodes: {
    SAVE10:   { type: 'percent', value: 10, label: '10% off' },
    FREESHIP: { type: 'shipping', value: 0, label: 'Free shipping' },
    EXPIRED:  { expired: true }
  },

  // Test card numbers (digits only) and the result they produce.
  cards: {
    '4111111111111111': 'success',
    '5555555555554444': 'success',
    '4000000000000002': 'declined',
    '4000000000009995': 'insufficient_funds',
    '4000000000000119': 'processing_error'
  },

  shipping: { standard: 5.99, express: 19.99, freeOver: 100 },
  taxRate: 0.08,
  maxLoginAttempts: 3
};
