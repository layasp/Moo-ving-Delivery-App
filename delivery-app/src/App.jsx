import React, { useState, useEffect } from 'react';
import { Truck, Calendar, Receipt, Plus, Cog, Send, CheckCircle, Loader2 } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = 'https://moo-ving-delivery-app.onrender.com/api';
const SECRET_CODE = import.meta.env.VITE_ADMIN_PASSCODE;

const App = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [selectedShift, setSelectedShift] = useState('Morning');
  const [selectedGroup, setSelectedGroup] = useState('MO1');
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [deliveryDate, setDeliveryDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('T')[0]);
  const [deliveredIds, setDeliveredIds] = useState([]);
  const [fromDate, setFromDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('T')[0]);
  const [toDate, setToDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('T')[0]);

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [lines, setLines] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deliveryState, setDeliveryState] = useState({});
  const [modifiedLogs, setModifiedLogs] = useState([]);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [isAddingLine, setIsAddingLine] = useState(false);
  const [newLineData, setNewLineData] = useState({ line_id: '', shift: 'Morning' });
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [formPrice, setFormPrice] = useState("");
  const [formName, setFormName] = useState("");
  const [formUnit, setFormUnit] = useState("");
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passcode, setPasscode] = useState("");

  // 1. Fetch Master Data
  useEffect(() => {
    const fetchMasterData = async () => {
      try {
        const [prodRes, custRes, lineRes, deliveryRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/products`),
          axios.get(`${API_BASE_URL}/customers`),
          axios.get(`${API_BASE_URL}/lines`),
          axios.get(`${API_BASE_URL}/deliveries`)
        ]);

        setProducts(prodRes.data);
        setCustomers(custRes.data);
        setLines(lineRes.data);
        setDeliveries(deliveryRes.data);

        const initialState = {};
        custRes.data.forEach(cust => {
          initialState[cust.customer_id] = [
            { productId: cust.default_product, qty: cust.default_qty }
          ];
        });
        setDeliveryState(initialState);
        setLoading(false);
      } catch (err) {
        console.error("Fetch Error:", err);
        setLoading(false);
      }
    };
    fetchMasterData();
  }, []);

  // ✅ Fix: Add deliveryDate to the dependency array
  useEffect(() => {
    if (activeTab === 'logs') {
      // It's better to fetch logs specifically for the selected date
      axios.get(`${API_BASE_URL}/billing-data?from=${fromDate}&to=${toDate}&is_modified=true`)
        .then(res => {
          setModifiedLogs(res.data);
        })
        .catch(err => console.error("Log fetch error:", err));
    }
    if (activeTab === 'billing') {
      axios.get(`${API_BASE_URL}/billing-data?from=${fromDate}&to=${toDate}`)
        .then(res => {
          setDeliveries(res.data);
        })
        .catch(err => console.error("Log fetch error:", err));
    }
  }, [activeTab, deliveryDate, fromDate, toDate]);

  const qtyOptions = Array.from({ length: 41 }, (_, i) => i * 0.25);

  const addProductRow = (cust) => {
    setDeliveryState(prev => ({
      ...prev,
      [cust.customer_id]: [...prev[cust.customer_id], { productId: cust.default_product, qty: 0.25 }]
    }));
  };

  const handleDelivery = async (custId) => {
    const items = deliveryState[custId];
    const customer = customers.find(c => c.customer_id === custId);
    const isModified = items.length > 1 || items[0].qty !== customer.default_qty || items[0].productId !== customer.default_product;
    const totalPrice = items.reduce((sum, item) => {
      const product = products.find(p => p.product_id === item.productId);
      const itemPrice = product ? (item.qty * product.price) : 0;
      return sum + itemPrice;
    }, 0);

    const payload = {
      customer_id: custId,
      date: todayStr,
      line_id: selectedGroup,
      status: "Delivered",
      items: items.map(item => ({
        product_id: item.productId,
        qty: item.qty
      })),
      price: totalPrice,
      is_modified: isModified
    };

    try {
      await axios.post(`${API_BASE_URL}/deliveries`, payload);
      setDeliveredIds(prev => [...prev, custId]);
      const audio = new Audio('/faaa.mp3');
      audio.play().catch(e => console.log("Audio play blocked by browser. User must interact first."));
      alert(`✅ Delivered to ${customer.name}`);
    } catch (err) { alert("❌ Save Failed"); }
  };
  const handleBulkImport = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();

    reader.onload = async (event) => {
      const text = event.target.result;
      const rows = text.split('\n').slice(1); // Skip header row

      const formattedData = rows.map(row => {
        const [id, name, line, prod, qty] = row.split(',');
        return {
          customer_id: id.trim(),
          name: name.trim(),
          line_id: line.trim(),
          default_product: prod.trim(),
          default_qty: parseFloat(qty)
        };
      }).filter(item => item.customer_id); // Remove empty lines

      try {
        await axios.post(`${API_BASE_URL}/customers/bulk`, formattedData);
        alert("Import Successful!");
        window.location.reload();
      } catch (err) { alert("Import Failed. Check CSV format."); }
    };

    reader.readAsText(file);
  };
  const submitNewLine = async () => {
    if (!newLineData.line_id.trim()) {
      alert("Please enter a Line ID");
      return;
    }

    try {
      await axios.post(`${API_BASE_URL}/lines`, newLineData);
      setLines([...lines, newLineData]);
      setIsAddingLine(false); // Hide form
      setNewLineData({ line_id: '', shift: 'Morning' }); // Reset
    } catch (err) {
      alert("Failed to add line. It might already exist.");
    }
  };
  const handleProductSubmit = async () => {
    try {
      if (isNewProduct) {
        const newProd = {
          product_id: formName.toUpperCase().replace(/\s+/g, '_'),
          product_name: formName,
          price: parseFloat(formPrice),
          unit: formUnit || 'Pkt',
          ui_color: '#f1f5f9'
        };
        await axios.post(`${API_BASE_URL}/products`, newProd);
        setProducts([...products, newProd]);
        alert("Product Added!");
      } else {
        await axios.put(`${API_BASE_URL}/products/${selectedProduct.product_id}`, {
          price: parseFloat(formPrice)
        });
        setProducts(products.map(p => p.product_id === selectedProduct.product_id ? { ...p, price: parseFloat(formPrice) } : p));
        alert("Price Updated!");
      }
      setSelectedProduct(null);
    } catch (err) { alert("Operation Failed"); }
  };
  if (loading) return (
    <div className="h-screen flex flex-col items-center justify-center text-blue-600">
      <Loader2 className="animate-spin mb-2" size={40} />
      <p>Loading Database...</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-24 font-sans">
      <div className={`p-4 shadow-md text-white flex justify-between items-center ${selectedShift === 'Morning' ? 'bg-blue-600' : 'bg-indigo-700'}`}>
        <h1 className="text-xl font-black italic">MOO-VING NOW 🐄</h1>
      </div>

      <nav className="fixed bottom-0 w-full bg-white border-t flex justify-around p-2 z-50">
        <button onClick={() => setActiveTab('home')} className={`flex flex-col items-center ${activeTab === 'home' ? 'text-blue-600' : 'text-gray-400'}`}>
          <Truck size={24} /> <span className="text-[10px]">Delivery</span>
        </button>
        <button onClick={() => setActiveTab('logs')} className={`flex flex-col items-center ${activeTab === 'logs' ? 'text-blue-600' : 'text-gray-400'}`}>
          <Calendar size={24} /> <span className="text-[10px]">Logs</span>
        </button>
        <button onClick={() => setActiveTab('billing')} className={`flex flex-col items-center ${activeTab === 'billing' ? 'text-blue-600' : 'text-gray-400'}`}>
          <Receipt size={24} /> <span className="text-[10px]">Billing</span>
        </button>
        <button onClick={() => setActiveTab('settings')} className={`flex flex-col items-center ${activeTab === 'settings' ? 'text-blue-600' : 'text-gray-400'}`}>
          <Cog size={24} /> <span className="text-[10px]">Settings</span>
        </button>
      </nav>

      {activeTab === 'home' && (
        <div className="p-4">
          <div className="flex gap-2 mb-4 bg-white p-1 rounded-xl shadow-sm border">
            {['Morning', 'Evening', 'Special'].map(s => (
              <button key={s} onClick={() => { setSelectedShift(s); setSelectedGroup(s === 'Morning' ? 'MO1' : s === 'Evening' ? 'EV1' : 'SP'); }}
                className={`flex-1 py-2 rounded-lg text-sm font-bold ${selectedShift === s ? 'bg-blue-600 text-white' : 'text-gray-500'}`}>
                {s}
              </button>
            ))}
          </div>

          <div className="flex gap-2 mb-6 overflow-x-auto py-1">
            {lines.filter(l => l.shift === selectedShift).map(line => (
              <button key={line.line_id} onClick={() => setSelectedGroup(line.line_id)}
                className={`px-6 py-1.5 rounded-full text-sm font-bold border-2 ${selectedGroup === line.line_id ? 'bg-blue-500 border-blue-500 text-white' : 'bg-white border-gray-200 text-gray-500'}`}>
                {line.line_id}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {customers.filter(c => c.line_id === selectedGroup).map((cust) => {
              const isDone = deliveredIds.includes(cust.customer_id) ||
                deliveries.some(d =>
                  d.customer_id === cust.customer_id &&
                  d.date.startsWith(todayStr) && // Only count today's records
                  d.status === 'Delivered'
                );
              return (
                <div key={cust.customer_id} className="bg-white rounded-2xl shadow-sm border p-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-gray-800 uppercase">{cust.name}</h3>
                    {!isDone && <button onClick={() => addProductRow(cust)} className="text-blue-600 bg-blue-50 p-1 rounded-full"><Plus size={20} /></button>}
                  </div>

                  {deliveryState[cust.customer_id]?.map((item, idx) => (
                    <div key={idx} className="flex gap-2 mb-2 items-center">
                      <select disabled={isDone} value={item.productId}
                        onChange={(e) => {
                          const newItems = [...deliveryState[cust.customer_id]];
                          newItems[idx].productId = e.target.value;
                          setDeliveryState({ ...deliveryState, [cust.customer_id]: newItems });
                        }}
                        className="flex-1 p-2 rounded-lg text-sm font-bold disabled:opacity-50"
                        style={{ backgroundColor: products.find(p => p.product_id === item.productId)?.ui_color || '#f1f5f9' }}
                      >
                        {products.map(p => <option key={p.product_id} value={p.product_id}>{p.product_name}</option>)}
                      </select>

                      <select disabled={isDone} value={item.qty}
                        onChange={(e) => {
                          const newItems = [...deliveryState[cust.customer_id]];
                          newItems[idx].qty = parseFloat(e.target.value);
                          setDeliveryState({ ...deliveryState, [cust.customer_id]: newItems });
                        }}
                        className="w-24 p-2 bg-gray-50 border rounded-lg text-sm font-bold"
                      >
                        {qtyOptions.map(q => <option key={q} value={q}>{q.toFixed(2)}</option>)}
                      </select>
                    </div>
                  ))}

                  <button onClick={() => handleDelivery(cust.customer_id)} disabled={isDone}
                    className={`w-full mt-4 font-bold py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 
                    ${isDone ? 'bg-blue-500 text-white opacity-90' : 'bg-green-500 text-white'}`}>
                    {isDone ? <><CheckCircle size={20} /> DELIVERED</> : <><Truck size={20} /> DELIVER</>}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {activeTab === 'logs' && (
        <div className="p-4">
          <div className="bg-white p-4 rounded-2xl shadow-sm border mb-6">
            <div className="flex flex-col md:flex-row items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400 uppercase">From</span>
                <input
                  type="date"
                  value={fromDate}
                  max={
                    toDate < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                      ? toDate
                      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                  }
                  onChange={(e) => setFromDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 p-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400 uppercase">To</span>
                <input
                  type="date"
                  value={toDate}
                  max={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('T')[0]}
                  min={fromDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 p-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
          <div className="p-4 animate-in fade-in duration-500">
            <h2 className="text-lg font-bold mb-4 text-slate-800">Daily Modifications</h2>
            <div className="overflow-y-auto max-h-[60vh] rounded-xl border border-gray-200 shadow-sm">
              <table className="w-full text-left bg-white scroll">
                <thead className="bg-slate-800 text-white text-xs uppercase">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">Default</th>
                    <th className="p-3">Modified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {modifiedLogs.length === 0 && (
                    <tr><td colSpan="4" className="p-10 text-center text-gray-400">No modifications found.</td></tr>
                  )}
                  {modifiedLogs
                    .filter(log => {
                      // Ensure we only show modified logs that match the chosen date
                      const logDate = log.date.split('T')[0];
                      return log.is_modified === true && logDate >= fromDate && logDate <= toDate;
                    }).map((log, i) => (
                      <tr key={i} className="text-sm hover:bg-slate-50">
                        <td className="p-3 text-gray-500">
                          {new Date(log.date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="p-3 font-bold text-slate-700">{log.customer_id}</td>
                        <td className="p-3 text-gray-400 font-medium">
                          {log.items && log.items.map((item, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded border border-blue-100"
                            >
                              {products.find(p => p.product_id === item.product_id)?.product_name}
                            </span>
                          ))}
                        </td>
                        <td className="p-3 text-gray-400 font-medium">
                          {log.items && log.items.map((item, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded border border-blue-100"
                            >
                              {customers.find(p => p.customer_id === log.customer_id)?.default_qty} ({products.find(p => p.product_id === item.product_id)?.unit})
                            </span>
                          ))}
                        </td>
                        <td className="p-3 text-orange-600 font-black">
                          {log.items && log.items.map((item, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded border border-blue-100"
                            >
                              {item.qty} ({products.find(p => p.product_id === item.product_id)?.unit})
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {activeTab === 'billing' && (
        <div className="p-4 animate-in fade-in duration-500">
          <div className="bg-white p-4 rounded-2xl shadow-sm border mb-6">
            <div className="flex flex-col md:flex-row items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400 uppercase">From</span>
                <input
                  type="date"
                  value={fromDate}
                  max={
                    toDate < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                      ? toDate
                      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
                  }
                  onChange={(e) => setFromDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 p-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400 uppercase">To</span>
                <input
                  type="date"
                  value={toDate}
                  max={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('T')[0]}
                  min={fromDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 p-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-4 text-xs font-bold text-slate-500">CUSTOMER</th>
                  <th className="p-4 text-xs font-bold text-slate-500 text-right">TOTAL BILL</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((item) => (
                  <tr key={item._id} className="border-b last:border-none">
                    <td className="p-4">
                      <p className="font-bold text-slate-800">{item.customer_id}</p>
                      <p className="text-[10px] text-slate-400">{item.items.length} Deliveries</p>
                    </td>
                    <td className="p-4 text-right">
                      <span className="font-black text-blue-600 text-lg">₹{item.price}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {activeTab === 'settings' && (
        <div className="p-4 space-y-6 pb-24">
          {!isUnlocked ? (
            /* 🔒 LOCK SCREEN VIEW */
            <div className="flex flex-col items-center justify-center py-20 animate-in fade-in zoom-in duration-300">
              <div className="bg-white p-8 rounded-[40px] shadow-xl border border-slate-100 flex flex-col items-center w-full max-w-xs">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-6 text-slate-400">
                  <Cog size={32} className="animate-spin-slow" />
                </div>
                <h2 className="text-xl font-black text-slate-800 mb-2">Admin Access</h2>
                <p className="text-xs text-slate-400 mb-6 uppercase tracking-widest font-bold">Enter Passcode</p>

                <input
                  type="password"
                  inputMode="numeric"
                  value={passcode}
                  maxLength={8}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPasscode(val);
                    if (val === SECRET_CODE) {
                      setIsUnlocked(true);
                    }
                  }}
                  className="w-full text-center text-3xl tracking-[1em] font-black text-blue-600 bg-slate-50 p-4 rounded-2xl outline-none border-2 border-transparent focus:border-blue-500 transition-all"
                  autoFocus
                />

                {passcode.length === 8 && passcode !== SECRET_CODE && (
                  <p className="text-red-500 text-[10px] font-bold mt-4 uppercase animate-bounce">Incorrect Code</p>
                )}
              </div>
            </div>
          ) : (
            <div className="animate-in slide-in-from-bottom-4 duration-500">
              <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-black text-slate-800">System Settings</h1>
                <button
                  onClick={() => { setIsUnlocked(false); setPasscode(""); }}
                  className="text-[10px] font-bold bg-slate-200 text-slate-600 px-3 py-1 rounded-full uppercase"
                >
                  Lock
                </button>
              </div>
              <div className="space-y-6">
                {/* Product Management */}
                <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100">
                  <h2 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><Receipt size={18} /> Product Management</h2>
                  <select className="w-full p-3 bg-slate-50 rounded-2xl font-bold text-slate-700 outline-none mb-4"
                    onChange={(e) => {
                      if (e.target.value === "NEW") { setIsNewProduct(true); setFormName(""); setFormPrice(""); setFormUnit(""); setSelectedProduct({ product_id: "" }); }
                      else if (e.target.value) { const p = products.find(x => x.product_id === e.target.value); setSelectedProduct(p); setFormName(p.product_name); setFormPrice(p.price); setFormUnit(p.unit); setIsNewProduct(false); }
                      else setSelectedProduct(null);
                    }}>
                    <option value="">Select Product to Edit...</option>
                    {products.map(p => <option key={p.product_id} value={p.product_id}>{p.product_name}</option>)}
                    <option value="NEW" className="text-blue-600 font-bold">+ ADD NEW PRODUCT</option>
                  </select>

                  {selectedProduct && (
                    <div className="space-y-4 p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      <div className="grid grid-cols-2 gap-2">
                        <input placeholder="Name" value={formName} disabled={!isNewProduct} onChange={(e) => setFormName(e.target.value)} className="p-2 bg-white rounded-lg text-sm border font-bold" />
                        <input placeholder="Price" type="number" value={formPrice} onChange={(e) => setFormPrice(e.target.value)} className="p-2 bg-white rounded-lg text-sm border font-bold" />
                        <input placeholder="Unit" value={formUnit} onChange={(e) => setFormUnit(e.target.value)} className="p-2 bg-white rounded-lg text-sm border font-bold" />
                      </div>
                      <button
                        onClick={handleProductSubmit}
                        disabled={
                          isNewProduct
                            ? (!formName || !formPrice || !formUnit) // Disable if fields are empty in 'Create' mode
                            : (parseFloat(formPrice) === selectedProduct?.price) // Disable if price hasn't changed in 'Update' mode
                        }
                        className={`w-full font-bold py-2 rounded-xl text-sm uppercase transition-all
    ${(isNewProduct ? (!formName || !formPrice || !formUnit) : (parseFloat(formPrice) === selectedProduct?.price))
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-900 text-white active:scale-95 shadow-lg'
                          }`}
                      >
                        {isNewProduct ? "Create Product" : "Update Price"}
                      </button>              </div>
                  )}
                </div>

                {/* Section 2: Customer Management */}
                <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-100">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Truck className="text-blue-600" size={20} />
                      <h2 className="font-bold text-slate-700">Customers</h2>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setShowAddCustomer(true)} className="p-2 bg-blue-50 text-blue-600 rounded-xl"><Plus size={20} /></button>
                      <label className="p-2 bg-green-50 text-green-600 rounded-xl cursor-pointer">
                        <Send size={20} className="rotate-90" />
                        <input type="file" className="hidden" accept=".csv" onChange={handleBulkImport} />
                      </label>
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mb-2">Total registered: {customers.length}</p>
                </div>

                {/* Section 3: Delivery Lines */}
                <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100">
                  <div className="flex items-center gap-2 mb-4">
                    <Calendar className="text-blue-600" size={20} />
                    <h2 className="font-bold text-slate-700">Delivery Lines</h2>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {lines.map(line => (
                      <span key={line.line_id} className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black uppercase border border-slate-200">
                        {line.line_id} ({line.shift[0]})
                      </span>
                    ))}
                  </div>

                  {!isAddingLine ? (
                    <button
                      onClick={() => setIsAddingLine(true)}
                      className="w-full py-3 border-2 border-dashed border-slate-200 text-slate-400 rounded-2xl text-xs font-bold hover:border-blue-400 hover:text-blue-400 hover:bg-blue-50 transition-all uppercase tracking-widest"
                    >
                      + Add New Line
                    </button>
                  ) : (
                    <div className="p-4 bg-slate-50 rounded-2xl border border-blue-100 animate-in slide-in-from-top-2 duration-300">
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 ml-1">Line ID</p>
                          <input
                            placeholder="e.g. MO3"
                            value={newLineData.line_id}
                            onChange={(e) => setNewLineData({ ...newLineData, line_id: e.target.value.toUpperCase() })}
                            className="w-full p-2.5 bg-white rounded-xl border-none font-bold text-slate-700 outline-none shadow-sm"
                          />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 ml-1">Shift</p>
                          <select
                            value={newLineData.shift}
                            onChange={(e) => setNewLineData({ ...newLineData, shift: e.target.value })}
                            className="w-full p-2.5 bg-white rounded-xl border-none font-bold text-slate-700 outline-none shadow-sm"
                          >
                            <option value="Morning">Morning</option>
                            <option value="Evening">Evening</option>
                            <option value="Special">Special</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setIsAddingLine(false)}
                          className="flex-1 py-2 text-xs font-bold text-slate-400 uppercase"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={submitNewLine}
                          className="flex-1 py-2 bg-blue-600 text-white rounded-xl text-xs font-black uppercase shadow-md shadow-blue-100"
                        >
                          Save Line
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )
      }

      {
        showAddCustomer && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[100] backdrop-blur-sm">
            <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl">
              <h2 className="text-xl font-black text-slate-800 mb-4">Add Single Customer</h2>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const newCust = Object.fromEntries(formData);
                try {
                  await axios.post(`${API_BASE_URL}/customers`, newCust);
                  setCustomers([...customers, newCust]);
                  setShowAddCustomer(false);
                  alert("Customer Added!");
                } catch (err) { alert("Error adding customer"); }
              }} className="space-y-3">
                <input name="customer_id" placeholder="Customer ID (C-101)" required className="w-full p-3 bg-slate-50 rounded-xl outline-none border" />
                <input name="name" placeholder="Full Name" required className="w-full p-3 bg-slate-50 rounded-xl outline-none border" />
                <input name="mobile" placeholder="Mobile Number" required className="w-full p-3 bg-slate-50 rounded-xl outline-none border" />
                <select name="line_id" className="w-full p-3 bg-slate-50 rounded-xl outline-none border">
                  {lines.map(l => <option key={l.line_id} value={l.line_id}>{l.line_id}</option>)}
                </select>
                <select name="default_product" className="w-full p-3 bg-slate-50 rounded-xl outline-none border">
                  {products.map(p => <option key={p.product_id} value={p.product_id}>{p.product_name}</option>)}
                </select>
                <input name="default_qty" type="number" step="0.25" placeholder="Default Qty" required className="w-full p-3 bg-slate-50 rounded-xl outline-none border" />

                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => setShowAddCustomer(false)} className="flex-1 py-3 font-bold text-slate-400">CANCEL</button>
                  <button type="submit" className="flex-1 py-3 bg-blue-600 text-white rounded-2xl font-bold">SAVE CUSTOMER</button>
                </div>
              </form>
            </div>
          </div>
        )
      }
    </div >
  );
};

export default App;