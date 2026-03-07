const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// 1. Database Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Connected to MongoDB Atlas"))
  .catch(err => console.error("❌ Connection error", err));

// --- SCHEMAS ---
const deliverySchema = new mongoose.Schema({
  date: { type: Date, required: true },
  customer_id: { type: String, required: true },
  line_id: { type: String, required: true },
  status: { type: String, required: true, enum: ['Delivered', 'Pending'] },
  items: [{ product_id: String, qty: Number }],
  price: { type: Number, required: true },
  is_modified: { type: Boolean, default: false },
});

const productSchema = new mongoose.Schema({
  product_id: { type: String, required: true, unique: true },
  product_name: { type: String, required: true },
  price: { type: Number, required: true },
  unit: { type: String, default: 'Pkt' },
  ui_color: { type: String, default: '#f1f5f9' },
});

const customerSchema = new mongoose.Schema({
  customer_id: String,
  name: { type: String, required: true },
  mobile: { type: String, required: true },
  line_id: { type: String, required: true },
  default_product: { type: String, required: true },
  default_qty: { type: Number, required: true },
  is_active: { type: Boolean, default: true },
});

const lineSchema = new mongoose.Schema({
  line_id: {
    type: String,
    required: true,
    unique: true, // 👈 This creates the unique index
    trim: true,   // Removes accidental spaces
    uppercase: true // Ensures 'mo1' is saved as 'MO1'
  },
  shift: {
    type: String,
    required: true,
    enum: ['Morning', 'Evening', 'Special'] // Optional: Restricts values
  },
});

const Delivery = mongoose.model('Delivery', deliverySchema);
const Product = mongoose.model('Product', productSchema);
const Customer = mongoose.model('Customer', customerSchema);
const Line = mongoose.model('Line', lineSchema);

// --- API ROUTES ---

// PRODUCTS: Fetch, Add, Update Price
app.get('/api/products', async (req, res) => {
  try {
    const data = await Product.find();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/products', async (req, res) => {
  try {
    const newProduct = new Product(req.body);
    await newProduct.save();
    res.json({ success: true });
  } catch (e) { res.status(500).send(e.message); }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    console.log(req.params.id);
    await Product.updateOne({ product_id: req.params.id }, { $set: { price: parseFloat(req.body.price) } });
    res.json({ success: true });
  } catch (e) { res.status(500).send(e.message); }
});

// CUSTOMERS: Fetch, Single Add, Bulk Import
app.get('/api/customers', async (req, res) => {
  try {
    const data = await Customer.find();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/customers', async (req, res) => {
  try {
    const newCust = new Customer(req.body);
    await newCust.save();
    res.json({ success: true });
  } catch (err) { res.status(500).send(err.message); }
});

app.post('/api/customers/bulk', async (req, res) => {
  try {
    await Customer.insertMany(req.body);
    res.json({ success: true, count: req.body.length });
  } catch (e) { res.status(500).send(e.message); }
});

// LINES: Fetch, Add
app.get('/api/lines', async (req, res) => {
  try {
    const data = await Line.find();
    res.json(data);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/lines', async (req, res) => {
  try {
    const newLine = new Line(req.body);
    await newLine.save();
    res.json({ success: true });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({
        error: "Line ID already exists. Please use a unique ID."
      });
    }
    res.status(500).send(err.message);
  }
});

// DELIVERIES & BILLING
app.get('/api/deliveries', async (req, res) => {
  try {
    const { is_modified, date } = req.query;
    let filter = {};
    if (is_modified) filter.is_modified = (is_modified === 'true');
    if (date) {
      const start = new Date(date); start.setUTCHours(0, 0, 0, 0);
      const end = new Date(date); end.setUTCHours(23, 59, 59, 999);
      filter.date = { $gte: start, $lte: end };
    }
    const data = await Delivery.find(filter);
    res.json(data);
  } catch (e) { res.status(500).send(e.message); }
});

app.get('/api/billing-data', async (req, res) => {
  try {
    const { from, to, is_modified } = req.query;
    let filter = {};
    if (is_modified) filter.is_modified = (is_modified === 'true');
    if (from && to) {
      const start = new Date(from); start.setUTCHours(0, 0, 0, 0);
      const end = new Date(to); end.setUTCHours(23, 59, 59, 999);
      filter.date = { $gte: start, $lte: end };
    }
    const results = await Delivery.find(filter);
    res.json(results);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/deliveries', async (req, res) => {
  try {
    const { customer_id, date } = req.body;
    // We normalize the incoming date to the start of the day for consistent lookup
    const searchDate = new Date(date);
    searchDate.setUTCHours(0, 0, 0, 0);

    const savedDelivery = await Delivery.findOneAndUpdate(
      { customer_id, date: { $gte: searchDate, $lt: new Date(searchDate.getTime() + 86400000) } },
      { ...req.body, date: new Date(date) },
      { upsert: true, new: true }
    );
    res.status(200).json(savedDelivery);
  } catch (err) { res.status(500).send(err.message); }
});

// --- START SERVER ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));