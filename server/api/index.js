import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';

const { Schema, model, models } = mongoose;
const Product = models.Product || model('Product', new Schema({
  _id: String, name: String, price: Number, stock: Number, icon: String, description: String
}));
const Order = models.Order || model('Order', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  phone: { type: String, required: true, match: /^01\d{9}$/ },
  address: { type: String, required: true, trim: true, maxlength: 200 },
  items: [{ _id: false, product: String, name: String, price: Number, qty: Number }],
  total: Number,
  status: { type: String, default: 'Placed' }
}, { timestamps: true }));

// sample catalogue, inserted only if missing
const samples = [
  ['headphones', 'Wireless Headphones', 2500, 15, '🎧', 'Over-ear Bluetooth headphones with a built-in microphone.'],
  ['keyboard', 'Mechanical Keyboard', 3200, 10, '⌨️', 'Compact keyboard with tactile switches and a USB-C cable.'],
  ['mouse', 'Wireless Mouse', 850, 30, '🖱️', 'Quiet-click mouse with a 2.4 GHz receiver.'],
  ['backpack', 'Laptop Backpack', 1800, 20, '🎒', 'Water-resistant backpack that fits a 15.6 inch laptop.'],
  ['watch', 'Smart Watch', 4500, 8, '⌚', 'Step, heart rate and notification tracking.'],
  ['lamp', 'Desk Lamp', 1200, 12, '💡', 'LED lamp with three brightness levels.']
].map(([_id, name, price, stock, icon, description]) => ({ _id, name, price, stock, icon, description }));

let ready;
async function init() {
  await mongoose.connect(process.env.MONGODB_URI);
  await Product.bulkWrite(samples.map(p => ({
    updateOne: { filter: { _id: p._id }, update: { $setOnInsert: p }, upsert: true }
  })));
  await Order.init();
}

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }), express.json({ limit: '10kb' }));
app.use(async (req, res, next) => {
  ready ||= init().catch(e => { ready = null; throw e; });
  await ready; next();
});
const fail = (status, message) => Object.assign(new Error(message), { status });

app.get('/api/products', async (req, res) => res.json(await Product.find().lean()));
app.get('/api/products/:id', async (req, res) => {
  const product = await Product.findById(req.params.id).lean();
  if (!product) throw fail(404, 'Product not found.');
  res.json(product);
});

app.post('/api/orders', async (req, res) => {
  const { name, phone, address, items } = req.body;
  if (!Array.isArray(items) || !items.length || items.length > 20) throw fail(400, 'Your cart is empty.');
  if (new Set(items.map(i => i?.id)).size !== items.length) throw fail(400, 'Duplicate items in cart.');
  let order;
  // all stock updates and the order succeed together, or nothing changes
  await mongoose.connection.transaction(async session => {
    const lines = [];
    for (const item of items) {
      const qty = Number(item?.qty);
      if (!Number.isInteger(qty) || qty < 1) throw fail(400, 'Invalid quantity.');
      const p = await Product.findOneAndUpdate(
        { _id: String(item.id), stock: { $gte: qty } }, { $inc: { stock: -qty } }, { session, new: true });
      if (!p) throw fail(409, 'Not enough stock for an item. Update your cart.');
      lines.push({ product: p._id, name: p.name, price: p.price, qty }); // price comes from the database
    }
    const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    [order] = await Order.create([{ name, phone, address, items: lines, total }], { session });
  });
  res.status(201).json({ id: order.id, total: order.total });
});

app.get('/api/orders/:id', async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, phone: String(req.query.phone) }).lean();
  if (!order) throw fail(404, 'No order matches that ID and phone number.');
  res.json(order);
});

app.use((err, req, res, next) => {
  const bad = ['ValidationError', 'CastError'].includes(err.name);
  const status = err.status || (bad ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: bad ? 'Check your details. Phone must be 11 digits starting with 01.' : status === 500 ? 'Server error. Try again.' : err.message });
});
export default app;
