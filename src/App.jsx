import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';

const CART_KEY = 'qrmenu.cart.v1';
const PASS_KEY = 'qrmenu.adminPassword';

function rs(n) {
  return 'Rs ' + Number(n || 0).toLocaleString('en-PK');
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const password = sessionStorage.getItem(PASS_KEY);
  if (password) headers['x-admin-password'] = password;
  let res;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('SERVER_DOWN');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Kuch masla ho gaya, dobara try karein.');
    err.status = res.status;
    throw err;
  }
  return data;
}

function downscalePhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const max = 800;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [view, setView] = useState('menu'); // menu | admin | qr
  const [loading, setLoading] = useState(true);
  const [serverDown, setServerDown] = useState(false);
  const [settings, setSettings] = useState({ name: '', tagline: '', address: '', whatsapp: '', deliveryFee: 0 });
  const [items, setItems] = useState([]);
  const [adminProtected, setAdminProtected] = useState(false);
  const [whatsappApiConfigured, setWhatsappApiConfigured] = useState(false);
  const [cart, setCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch { return {}; }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [toast, setToast] = useState('');

  const loadMenu = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api('/api/menu');
      setSettings(data.settings);
      setItems(data.items);
      setAdminProtected(!!data.adminProtected);
      setWhatsappApiConfigured(!!data.whatsappApiConfigured);
      setServerDown(false);
    } catch {
      setServerDown(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMenu(); }, [loadMenu]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);
  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  const categories = useMemo(() => {
    const seen = [];
    for (const it of items) {
      const c = (it.category || 'General').trim() || 'General';
      if (!seen.includes(c)) seen.push(c);
    }
    return seen;
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (activeCategory !== 'All' && (it.category || 'General') !== activeCategory) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q)
      );
    });
  }, [items, search, activeCategory]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ item: items.find((i) => i.id === id), qty }))
        .filter((l) => l.item && l.qty > 0),
    [cart, items],
  );
  const cartCount = cartLines.reduce((s, l) => s + l.qty, 0);
  const subtotal = cartLines.reduce((s, l) => s + l.item.price * l.qty, 0);

  const setQty = (id, qty) => {
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = qty;
      return next;
    });
  };

  const restaurantName = settings.name.trim() || 'QR Menu';

  if (serverDown) {
    return (
      <div className="app">
        <main className="page">
          <section className="empty-state server-down">
            <div className="empty-icon" aria-hidden="true">⚠</div>
            <h1>Server band hai</h1>
            <p>
              Backend (Node.js server) nahi chal raha. <strong>START.bat</strong> dobara chalao,
              phir neeche wala button dabao. Agar START.bat chal raha hai to thoda intezaar karke try karo.
            </p>
            <button className="btn btn-primary" onClick={loadMenu}>Dobara try karein</button>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">QR</span>
          <span className="brand-name">{restaurantName}</span>
        </div>
        <nav className="topnav" aria-label="Main">
          <button className={view === 'menu' ? 'nav-btn active' : 'nav-btn'} onClick={() => setView('menu')}>Menu</button>
          <button className={view === 'admin' ? 'nav-btn active' : 'nav-btn'} onClick={() => setView('admin')}>Admin</button>
          <button className={view === 'qr' ? 'nav-btn active' : 'nav-btn'} onClick={() => setView('qr')}>QR Code</button>
        </nav>
      </header>

      {loading ? (
        <main className="page no-print">
          <section className="empty-state">
            <h2>Menu load ho raha hai…</h2>
            <p>Bas aik second.</p>
          </section>
        </main>
      ) : view === 'menu' ? (
        <MenuView
          settings={settings}
          restaurantName={restaurantName}
          items={items}
          visibleItems={visibleItems}
          categories={categories}
          activeCategory={activeCategory}
          setActiveCategory={setActiveCategory}
          search={search}
          setSearch={setSearch}
          cart={cart}
          setQty={setQty}
          goAdmin={() => setView('admin')}
        />
      ) : view === 'admin' ? (
        <AdminView
          settings={settings}
          setSettings={setSettings}
          items={items}
          setItems={setItems}
          categories={categories}
          adminProtected={adminProtected}
          whatsappApiConfigured={whatsappApiConfigured}
          setToast={setToast}
          goQr={() => setView('qr')}
          reload={loadMenu}
        />
      ) : (
        <QrView settings={settings} restaurantName={restaurantName} />
      )}

      {view === 'menu' && cartCount > 0 && !cartOpen && !loading && (
        <button className="cart-fab no-print" onClick={() => setCartOpen(true)}>
          <span>Cart dekhein · {cartCount} item{cartCount > 1 ? 's' : ''}</span>
          <strong>{rs(subtotal)}</strong>
        </button>
      )}

      {cartOpen && (
        <CartDrawer
          settings={settings}
          whatsappApiConfigured={whatsappApiConfigured}
          restaurantName={restaurantName}
          lines={cartLines}
          subtotal={subtotal}
          setQty={setQty}
          close={() => setCartOpen(false)}
          goAdmin={() => { setCartOpen(false); setView('admin'); }}
          clearCart={() => setCart({})}
        />
      )}

      {toast && <div className="toast no-print" role="status">{toast}</div>}
    </div>
  );
}

function MenuView({ settings, restaurantName, items, visibleItems, categories, activeCategory, setActiveCategory, search, setSearch, cart, setQty, goAdmin }) {
  return (
    <main className="page no-print">
      <section className="hero">
        <p className="hero-kicker">Scan · Select · WhatsApp Order</p>
        <h1>{restaurantName}</h1>
        <p className="hero-tagline">{settings.tagline.trim() || 'Khana select karein, order seedha WhatsApp par bhejein.'}</p>
        {settings.address.trim() && <p className="hero-address">{settings.address}</p>}
      </section>

      {items.length === 0 ? (
        <section className="empty-state">
          <div className="empty-icon" aria-hidden="true">🍽</div>
          <h2>Menu abhi khaali hai</h2>
          <p>
            Restaurant owner: <strong>Admin</strong> mein ja kar apne khane add karein —
            naam aur price likhein, bas. Ya pehle test karne ke liye Admin se
            example menu load kar lein.
          </p>
          <button className="btn btn-primary" onClick={goAdmin}>Admin mein menu add karein</button>
        </section>
      ) : (
        <>
          <div className="menu-tools">
            <input
              className="search-input"
              type="search"
              placeholder="Khana search karein… (biryani, burger, karahi)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Menu search"
            />
            <div className="chips" role="tablist" aria-label="Categories">
              {['All', ...categories].map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={activeCategory === c}
                  className={activeCategory === c ? 'chip active' : 'chip'}
                  onClick={() => setActiveCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <section className="empty-state small">
              <h2>Kuch nahi mila</h2>
              <p>Search ya category change karke dobara dekhein.</p>
            </section>
          ) : (
            <section className="menu-grid">
              {visibleItems.map((item) => (
                <ItemCard key={item.id} item={item} qty={cart[item.id] || 0} setQty={setQty} />
              ))}
            </section>
          )}
        </>
      )}

      <footer className="footer">
        <p>{restaurantName} · QR Menu + WhatsApp Order</p>
      </footer>
    </main>
  );
}

function ItemCard({ item, qty, setQty }) {
  const unavailable = item.available === false;
  return (
    <article className={unavailable ? 'card unavailable' : 'card'}>
      <div className="card-media">
        {item.photo ? (
          <img src={item.photo} alt={item.name} loading="lazy" />
        ) : (
          <div className="card-placeholder" aria-hidden="true">
            <span>{item.name.trim().charAt(0).toUpperCase() || '?'}</span>
          </div>
        )}
        {item.popular && <span className="badge-popular">★ Popular</span>}
        {unavailable && <span className="badge-unavailable">Abhi available nahi</span>}
      </div>
      <div className="card-body">
        <div className="card-head">
          <h3>{item.name}</h3>
          <span className="card-price">{rs(item.price)}</span>
        </div>
        <p className="card-category">{item.category || 'General'}</p>
        {item.description && <p className="card-desc">{item.description}</p>}
        <div className="card-actions">
          {unavailable ? (
            <button className="btn btn-ghost" disabled>Available nahi</button>
          ) : qty === 0 ? (
            <button className="btn btn-primary" onClick={() => setQty(item.id, 1)}>+ Cart mein add karein</button>
          ) : (
            <div className="stepper" aria-label={`${item.name} quantity`}>
              <button onClick={() => setQty(item.id, qty - 1)} aria-label="Kam karein">−</button>
              <span>{qty}</span>
              <button onClick={() => setQty(item.id, qty + 1)} aria-label="Zyada karein">+</button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function CartDrawer({ settings, whatsappApiConfigured, restaurantName, lines, subtotal, setQty, close, goAdmin, clearCart }) {
  const [orderType, setOrderType] = useState('dinein');
  const [tableNo, setTableNo] = useState('');
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [placed, setPlaced] = useState(false);

  const deliveryFee = orderType === 'delivery' ? Number(settings.deliveryFee || 0) : 0;
  const total = subtotal + deliveryFee;
  const waNumber = (settings.whatsapp || '').replace(/\D/g, '');
  const typeLabel = orderType === 'dinein' ? 'Dine-in' : orderType === 'takeaway' ? 'Takeaway' : 'Delivery';

  function buildMessage() {
    const out = [];
    out.push('Assalam o Alaikum! Main order karna chahta hoon.');
    out.push('');
    out.push(`Restaurant: ${restaurantName}`);
    out.push(`Naam: ${name.trim()}`);
    if (phone.trim()) out.push(`Phone: ${phone.trim()}`);
    out.push(`Order type: ${typeLabel}`);
    if (orderType === 'dinein' && tableNo.trim()) out.push(`Table no: ${tableNo.trim()}`);
    if (orderType === 'delivery') out.push(`Address: ${address.trim()}`);
    out.push('');
    out.push('Order:');
    for (const l of lines) out.push(`${l.qty} x ${l.item.name} — ${rs(l.item.price * l.qty)}`);
    out.push('');
    out.push(`Subtotal: ${rs(subtotal)}`);
    if (orderType === 'delivery') out.push(`Delivery fee: ${rs(deliveryFee)}`);
    out.push(`Total: ${rs(total)}`);
    if (note.trim()) {
      out.push('');
      out.push(`Note: ${note.trim()}`);
    }
    return out.join('\n');
  }

  function openWhatsApp() {
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(buildMessage())}`;
    window.open(url, '_blank', 'noopener');
  }

  async function sendOrder() {
    if (lines.length === 0) return setError('Cart khaali hai, pehle khana add karein.');
    if (!name.trim()) return setError('Apna naam likhein.');
    if (orderType === 'delivery' && !phone.trim()) return setError('Delivery ke liye phone number likhein.');
    if (orderType === 'delivery' && !address.trim()) return setError('Delivery ke liye address likhein.');
    if (!whatsappApiConfigured && !waNumber) {
      return setError('Restaurant ka WhatsApp number set nahi hai. Admin mein ja kar number add karein.');
    }
    setError('');
    setSaveFailed(false);
    setSending(true);
    try {
      const data = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          tableNo: tableNo.trim(),
          address: address.trim(),
          note: note.trim(),
          customer: { name: name.trim(), phone: phone.trim() },
          lines: lines.map((l) => ({ itemId: l.item.id, name: l.item.name, price: l.item.price, qty: l.qty })),
        }),
      });
      if (data.order?.whatsapp?.status === 'sent') {
        // Official API se order khud restaurant ke WhatsApp par chala gaya.
        setPlaced(true);
        clearCart();
      } else if (whatsappApiConfigured) {
        // API set thi lekin message nahi gaya — order save hai, fallback dete hain.
        setSaveFailed(true);
        setError('Order save ho gaya hai lekin WhatsApp message khud nahi gaya. Neeche wale button se WhatsApp par bhej dein.');
      } else {
        openWhatsApp();
      }
    } catch {
      // Order system mein save nahi hua — lekin customer ka order zaya na ho,
      // is liye WhatsApp par bhejne ka option phir bhi dete hain.
      setSaveFailed(true);
      setError('Order system mein save nahi ho saka (server masla). Aap phir bhi WhatsApp par order bhej sakte hain.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="drawer-overlay no-print" onClick={close}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Cart">
        <div className="drawer-head">
          <h2>Aap ka order</h2>
          <button className="icon-btn" onClick={close} aria-label="Cart band karein">✕</button>
        </div>

        {placed ? (
          <div className="empty-state small">
            <h3>Order mil gaya! ✅</h3>
            <p>Aap ka order restaurant ko WhatsApp par bhej diya gaya hai. Restaurant jald rabta karega.</p>
            <button className="btn btn-primary" onClick={close}>Theek hai</button>
          </div>
        ) : lines.length === 0 ? (
          <div className="empty-state small">
            <h3>Cart khaali hai</h3>
            <p>Menu se khana add karein, phir yahan se order bhejein.</p>
            <button className="btn btn-primary" onClick={close}>Menu dekhein</button>
          </div>
        ) : (
          <>
            <ul className="cart-lines">
              {lines.map(({ item, qty }) => (
                <li key={item.id} className="cart-line">
                  <div className="cart-line-info">
                    <strong>{item.name}</strong>
                    <span>{rs(item.price)} × {qty} = {rs(item.price * qty)}</span>
                  </div>
                  <div className="stepper small">
                    <button onClick={() => setQty(item.id, qty - 1)} aria-label="Kam karein">−</button>
                    <span>{qty}</span>
                    <button onClick={() => setQty(item.id, qty + 1)} aria-label="Zyada karein">+</button>
                  </div>
                  <button className="icon-btn danger" onClick={() => setQty(item.id, 0)} aria-label={`${item.name} remove karein`}>🗑</button>
                </li>
              ))}
            </ul>
            <button className="link-btn" onClick={clearCart}>Cart khaali karein</button>

            <div className="segmented" role="tablist" aria-label="Order type">
              <button className={orderType === 'dinein' ? 'seg active' : 'seg'} onClick={() => setOrderType('dinein')}>Dine-in</button>
              <button className={orderType === 'takeaway' ? 'seg active' : 'seg'} onClick={() => setOrderType('takeaway')}>Takeaway</button>
              <button className={orderType === 'delivery' ? 'seg active' : 'seg'} onClick={() => setOrderType('delivery')}>Delivery</button>
            </div>

            <div className="form-grid">
              {orderType === 'dinein' && (
                <label>Table number
                  <input value={tableNo} onChange={(e) => setTableNo(e.target.value)} placeholder="Masalan: 5" />
                </label>
              )}
              {orderType === 'delivery' && (
                <label className="span-2">Delivery address *
                  <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Ghar number, gali, area…" rows={2} />
                </label>
              )}
              <label>Aap ka naam *
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Naam likhein" />
              </label>
              <label>Phone number{orderType === 'delivery' ? ' *' : ''}
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" inputMode="tel" />
              </label>
              <label className="span-2">Note (optional)
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: mirch kam rakhna" />
              </label>
            </div>

            <div className="totals">
              <div><span>Subtotal</span><strong>{rs(subtotal)}</strong></div>
              {orderType === 'delivery' && (
                <div><span>Delivery fee</span><strong>{rs(deliveryFee)}</strong></div>
              )}
              <div className="grand"><span>Total</span><strong>{rs(total)}</strong></div>
            </div>

            {!whatsappApiConfigured && !waNumber && (
              <div className="warning-box">
                <strong>WhatsApp number set nahi hai.</strong>
                <p>Order bhejne ke liye pehle Admin mein restaurant ka WhatsApp number add karein.</p>
                <button className="btn btn-ghost" onClick={goAdmin}>Admin mein number add karein</button>
              </div>
            )}

            {error && <p className="error-text" role="alert">{error}</p>}

            {saveFailed ? (
              <button className="btn btn-whatsapp" onClick={openWhatsApp} disabled={!waNumber}>
                Phir bhi WhatsApp par order bhejo · {rs(total)}
              </button>
            ) : (
              <button
                className="btn btn-whatsapp"
                onClick={sendOrder}
                disabled={(!whatsappApiConfigured && !waNumber) || sending}
              >
                {sending
                  ? 'Order bhej raha hai…'
                  : whatsappApiConfigured
                    ? `Order karein · ${rs(total)}`
                    : `WhatsApp par order bhejo · ${rs(total)}`}
              </button>
            )}
            <p className="helper-text">
              {whatsappApiConfigured
                ? 'Order seedha restaurant ko WhatsApp par chala jayega — aap ko WhatsApp kholna nahi padega.'
                : 'Order pehle system mein save hota hai, phir WhatsApp khulta hai — wahan bas Send dabana hai.'}
            </p>
          </>
        )}
      </aside>
    </div>
  );
}

const emptyForm = { name: '', price: '', category: '', description: '', photo: '', available: true, popular: false };

function AdminView({ settings, setSettings, items, setItems, categories, adminProtected, whatsappApiConfigured, setToast, goQr, reload }) {
  const [tab, setTab] = useState('menu'); // menu | orders
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [bulkText, setBulkText] = useState('');
  const [formError, setFormError] = useState('');
  const [settingsForm, setSettingsForm] = useState(settings);
  const [password, setPassword] = useState(() => sessionStorage.getItem(PASS_KEY) || '');
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState('');
  const importRef = useRef(null);

  useEffect(() => { setSettingsForm(settings); }, [settings]);

  const loadOrders = useCallback(async () => {
    try {
      const data = await api('/api/orders');
      setOrders(data.orders);
      setOrdersError('');
    } catch (err) {
      setOrdersError(err.message === 'SERVER_DOWN' ? 'Server band hai, START.bat dobara chalao.' : err.message);
    }
  }, []);

  useEffect(() => { if (tab === 'orders') loadOrders(); }, [tab, loadOrders]);

  function handleError(err) {
    if (err.message === 'SERVER_DOWN') setToast('Server band hai, START.bat dobara chalao.');
    else if (err.status === 401) setToast('Admin password ghalat hai. Upar sahi password likhein.');
    else setToast(err.message);
  }

  async function onPhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await downscalePhoto(file);
      setForm((f) => ({ ...f, photo: dataUrl }));
    } catch {
      setFormError('Photo load nahi hui, koi aur photo try karein.');
    }
    e.target.value = '';
  }

  async function saveSettings(e) {
    e.preventDefault();
    try {
      const data = await api('/api/settings', { method: 'PUT', body: JSON.stringify(settingsForm) });
      setSettings(data.settings);
      setToast('Settings save ho gayi.');
    } catch (err) { handleError(err); }
  }

  async function saveItem(e) {
    e.preventDefault();
    const name = form.name.trim();
    const price = Number(form.price);
    if (!name) return setFormError('Item ka naam zaroor likhein.');
    if (!form.price || Number.isNaN(price) || price < 0) return setFormError('Sahi price likhein (masalan 350).');
    setFormError('');
    const body = JSON.stringify({
      name, price,
      category: form.category.trim() || 'General',
      description: form.description.trim(),
      photo: form.photo || '',
      available: !!form.available,
      popular: !!form.popular,
    });
    try {
      const data = editingId
        ? await api(`/api/items/${editingId}`, { method: 'PUT', body })
        : await api('/api/items', { method: 'POST', body });
      setItems(data.items);
      setToast(editingId ? `"${name}" update ho gaya.` : `"${name}" menu mein add ho gaya.`);
      setForm(emptyForm);
      setEditingId(null);
    } catch (err) { handleError(err); }
  }

  function editItem(item) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      price: String(item.price),
      category: item.category || '',
      description: item.description || '',
      photo: item.photo || '',
      available: item.available !== false,
      popular: !!item.popular,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function copyItem(item) {
    try {
      const data = await api('/api/items', {
        method: 'POST',
        body: JSON.stringify({ ...item, id: undefined, name: item.name + ' (copy)' }),
      });
      setItems(data.items);
      setToast(`"${item.name}" ki copy ban gayi.`);
    } catch (err) { handleError(err); }
  }

  async function deleteItem(item) {
    if (!window.confirm(`"${item.name}" menu se delete kar dein?`)) return;
    try {
      const data = await api(`/api/items/${item.id}`, { method: 'DELETE' });
      setItems(data.items);
      if (editingId === item.id) { setEditingId(null); setForm(emptyForm); }
      setToast(`"${item.name}" delete ho gaya.`);
    } catch (err) { handleError(err); }
  }

  async function toggleItem(item, key) {
    try {
      const data = await api(`/api/items/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...item, [key]: !item[key] }),
      });
      setItems(data.items);
    } catch (err) { handleError(err); }
  }

  async function bulkAdd() {
    try {
      const data = await api('/api/items/bulk', {
        method: 'POST',
        body: JSON.stringify({ text: bulkText }),
      });
      setItems(data.items);
      setBulkText('');
      setToast(`${data.added} items add ho gaye${data.skipped ? `, ${data.skipped} lines skip hui (format check karein)` : ''}.`);
    } catch (err) { handleError(err); }
  }

  async function loadExample() {
    if (items.length > 0 && !window.confirm('Example menu load karne se maujooda menu replace ho jayega. Theek hai?')) return;
    try {
      const data = await api('/api/admin/example-menu', { method: 'POST', body: '{}' });
      setItems(data.items);
      setSettings(data.settings);
      setToast('Example menu load ho gaya (sirf test ke liye).');
    } catch (err) { handleError(err); }
  }

  async function clearAll() {
    if (!window.confirm('Saara menu delete kar dein? Ye wapas nahi aayega.')) return;
    try {
      const data = await api('/api/admin/menu', { method: 'DELETE' });
      setItems(data.items);
      setEditingId(null);
      setForm(emptyForm);
      setToast('Saara menu delete ho gaya.');
    } catch (err) { handleError(err); }
  }

  async function exportBackup() {
    try {
      const data = await api('/api/admin/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'qr-menu-backup.json';
      a.click();
      URL.revokeObjectURL(url);
      setToast('Backup file download ho gayi.');
    } catch (err) { handleError(err); }
  }

  function importBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!window.confirm('Backup import karne se maujooda menu aur settings replace ho jayengi. Theek hai?')) return;
        const data = await api('/api/admin/restore', { method: 'POST', body: JSON.stringify(parsed) });
        setItems(data.items);
        setSettings(data.settings);
        setToast('Backup import ho gaya.');
      } catch (err) {
        if (err instanceof SyntaxError) setToast('Ye backup file sahi nahi hai.');
        else handleError(err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function changeOrderStatus(order, status) {
    try {
      const data = await api(`/api/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setOrders(data.orders);
    } catch (err) { handleError(err); }
  }

  async function deleteOrder(order) {
    if (!window.confirm('Ye order delete kar dein?')) return;
    try {
      const data = await api(`/api/orders/${order.id}`, { method: 'DELETE' });
      setOrders(data.orders);
      setToast('Order delete ho gaya.');
    } catch (err) { handleError(err); }
  }

  async function testWhatsApp() {
    try {
      await api('/api/admin/whatsapp-test', { method: 'POST', body: JSON.stringify({}) });
      setToast('Test WhatsApp message bhej diya gaya hai.');
    } catch (err) { handleError(err); }
  }

  function savePassword() {
    if (password) sessionStorage.setItem(PASS_KEY, password);
    else sessionStorage.removeItem(PASS_KEY);
    setToast('Admin password save ho gaya (sirf is browser tab ke liye).');
    if (tab === 'orders') loadOrders();
  }

  const newOrders = orders.filter((o) => o.status === 'new').length;

  return (
    <main className="page admin-page no-print">
      <h1 className="page-title">Admin</h1>
      <p className="helper-text">
        Yahan se restaurant ki settings, menu aur orders manage karein.
        Data backend server ki file <strong>server/data/db.json</strong> mein save hota hai.
      </p>

      {adminProtected ? (
        <section className="panel lock-panel">
          <h2>🔒 Admin password</h2>
          <p className="helper-text">Server par ADMIN_PASSWORD set hai. Changes karne ke liye password likhein.</p>
          <div className="btn-row">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin password"
              aria-label="Admin password"
            />
            <button className="btn btn-primary" onClick={savePassword}>Password save karein</button>
          </div>
        </section>
      ) : (
        <div className="warning-box">
          <strong>Note:</strong>
          <p>
            Admin abhi bina password ke khula hai — apne computer par test ke liye theek hai.
            Website internet par deploy karne se pehle server par <strong>ADMIN_PASSWORD</strong> set
            karna, warna koi bhi menu change kar sakega.
          </p>
        </div>
      )}

      <div className="segmented admin-tabs" role="tablist" aria-label="Admin sections">
        <button className={tab === 'menu' ? 'seg active' : 'seg'} onClick={() => setTab('menu')}>Menu & Settings</button>
        <button className={tab === 'orders' ? 'seg active' : 'seg'} onClick={() => setTab('orders')}>
          Orders{newOrders > 0 ? ` (${newOrders} naye)` : ''}
        </button>
      </div>

      {tab === 'orders' ? (
        <section className="panel">
          <div className="panel-head">
            <h2>Orders ({orders.length})</h2>
            <button className="btn btn-small btn-ghost" onClick={loadOrders}>Refresh</button>
          </div>
          {ordersError && <p className="error-text" role="alert">{ordersError}</p>}
          {orders.length === 0 && !ordersError ? (
            <p className="helper-text">Abhi koi order nahi aaya. Customer jab menu se order bheje ga, yahan show hoga.</p>
          ) : (
            <ul className="orders-list">
              {orders.map((order) => (
                <li key={order.id} className={`order-card status-${order.status}`}>
                  <div className="order-head">
                    <strong>{order.customer?.name || 'Customer'}</strong>
                    <span className={`status-badge ${order.status}`}>
                      {order.status === 'new' ? 'Naya order' : order.status === 'preparing' ? 'Ban raha hai' : 'Complete'}
                    </span>
                  </div>
                  <p className="order-meta">
                    {new Date(order.createdAt).toLocaleString('en-PK')} ·{' '}
                    {order.orderType === 'dinein' ? `Dine-in${order.tableNo ? ` · Table ${order.tableNo}` : ''}` : order.orderType === 'takeaway' ? 'Takeaway' : 'Delivery'}
                    {order.customer?.phone ? ` · ${order.customer.phone}` : ''}
                  </p>
                  {order.address && <p className="order-meta">Address: {order.address}</p>}
                  <ul className="order-lines">
                    {order.lines.map((l, i) => (
                      <li key={i}>{l.qty} x {l.name} — {rs(l.price * l.qty)}</li>
                    ))}
                  </ul>
                  {order.note && <p className="order-meta">Note: {order.note}</p>}
                  {order.whatsapp?.status === 'sent' && (
                    <p className="order-meta">✅ WhatsApp par khud bhej diya gaya</p>
                  )}
                  {order.whatsapp?.status === 'failed' && (
                    <p className="order-meta">⚠ WhatsApp auto message nahi gaya{order.whatsapp.error ? `: ${order.whatsapp.error}` : ''}</p>
                  )}
                  <div className="order-foot">
                    <strong>Total: {rs(order.total)}</strong>
                    <div className="btn-row">
                      <select
                        value={order.status}
                        onChange={(e) => changeOrderStatus(order, e.target.value)}
                        aria-label="Order status"
                      >
                        <option value="new">Naya</option>
                        <option value="preparing">Ban raha hai</option>
                        <option value="done">Complete</option>
                      </select>
                      <button className="btn btn-small btn-danger" onClick={() => deleteOrder(order)}>Delete</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <section className="panel">
            <h2>Restaurant settings</h2>
            <form onSubmit={saveSettings}>
              <div className="form-grid">
                <label>Restaurant ka naam
                  <input value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} placeholder="Masalan: Rana Restaurant" />
                </label>
                <label>Tagline
                  <input value={settingsForm.tagline} onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })} placeholder="Masalan: Garam khana, tez service" />
                </label>
                <label className="span-2">Address
                  <input value={settingsForm.address} onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })} placeholder="Masalan: Main Bazaar, Lahore" />
                </label>
                <label>WhatsApp number (country code ke sath)
                  <input
                    value={settingsForm.whatsapp}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })}
                    placeholder="Masalan: 923001234567"
                    inputMode="tel"
                  />
                  <span className="field-hint">Pakistan ka number 92 se shuru karein, bina + aur bina spaces ke. Order isi number par aayega.</span>
                </label>
                <label>Delivery fee (Rs)
                  <input
                    type="number"
                    min="0"
                    value={settingsForm.deliveryFee}
                    onChange={(e) => setSettingsForm({ ...settingsForm, deliveryFee: Number(e.target.value) || 0 })}
                    placeholder="0"
                  />
                  <span className="field-hint">Sirf Delivery order par lagegi. Free delivery ke liye 0 rakhein.</span>
                </label>
              </div>
              <div className="btn-row">
                <button type="submit" className="btn btn-primary">Settings save karein</button>
              </div>
            </form>
            <div className={whatsappApiConfigured ? 'warning-box' : 'warning-box'}>
              <strong>
                {whatsappApiConfigured
                  ? '✅ Official WhatsApp API lagi hui hai'
                  : 'Official WhatsApp API abhi set nahi hai'}
              </strong>
              <p>
                {whatsappApiConfigured
                  ? 'Order hote hi restaurant ko khud WhatsApp message chala jayega, customer ko WhatsApp kholna nahi padega.'
                  : 'Abhi order par customer ka WhatsApp khulta hai aur Send dabana padta hai. Auto message ke liye server par WHATSAPP_TOKEN aur WHATSAPP_PHONE_NUMBER_ID set karein (guide README mein hai).'}
              </p>
              {whatsappApiConfigured && (
                <button className="btn btn-ghost" onClick={testWhatsApp}>Test WhatsApp message bhejo</button>
              )}
            </div>
          </section>

          <section className="panel">
            <h2>{editingId ? 'Item edit karein' : 'Naya item add karein'}</h2>
            <form onSubmit={saveItem}>
              <div className="form-grid">
                <label>Item ka naam *
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Masalan: Chicken Biryani" />
                </label>
                <label>Price (Rs) *
                  <input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="350" />
                </label>
                <label>Category
                  <input
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Masalan: Biryani"
                    list="category-list"
                  />
                  <datalist id="category-list">
                    {categories.map((c) => <option key={c} value={c} />)}
                  </datalist>
                </label>
                <label>Photo (optional)
                  <input type="file" accept="image/*" onChange={onPhoto} />
                </label>
                <label className="span-2">Description (optional)
                  <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} placeholder="Khane ke baray mein aik line…" />
                </label>
              </div>
              {form.photo && (
                <div className="photo-preview">
                  <img src={form.photo} alt="Item photo preview" />
                  <button type="button" className="link-btn" onClick={() => setForm({ ...form, photo: '' })}>Photo hata dein</button>
                </div>
              )}
              <div className="check-row">
                <label className="check"><input type="checkbox" checked={form.available} onChange={(e) => setForm({ ...form, available: e.target.checked })} /> Available hai</label>
                <label className="check"><input type="checkbox" checked={form.popular} onChange={(e) => setForm({ ...form, popular: e.target.checked })} /> Popular badge lagayein</label>
              </div>
              {formError && <p className="error-text" role="alert">{formError}</p>}
              <div className="btn-row">
                <button type="submit" className="btn btn-primary">{editingId ? 'Changes save karein' : 'Item add karein'}</button>
                {editingId && (
                  <button type="button" className="btn btn-ghost" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel</button>
                )}
              </div>
            </form>
          </section>

          <section className="panel">
            <h2>Bulk add — aik sath bohat se items</h2>
            <p className="helper-text">Har line mein is tarah likhein: <strong>Naam, Price, Category</strong></p>
            <textarea
              className="bulk-area"
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Chicken Biryani, 350, Biryani\nZinger Burger, 420, Fast Food\nMint Margarita, 180, Drinks'}
            />
            <div className="btn-row">
              <button className="btn btn-primary" onClick={bulkAdd} disabled={!bulkText.trim()}>Saare items add karein</button>
            </div>
          </section>

          <section className="panel">
            <h2>Menu items ({items.length})</h2>
            {items.length === 0 ? (
              <p className="helper-text">Abhi koi item nahi hai. Upar se add karein, bulk paste karein, ya neeche se example menu load karke test karein.</p>
            ) : (
              <ul className="admin-list">
                {items.map((item) => (
                  <li key={item.id} className="admin-row">
                    {item.photo ? <img className="admin-thumb" src={item.photo} alt="" /> : <span className="admin-thumb placeholder">{item.name.trim().charAt(0).toUpperCase()}</span>}
                    <div className="admin-row-info">
                      <strong>{item.name}</strong>
                      <span>{rs(item.price)} · {item.category || 'General'}{item.available === false ? ' · Available nahi' : ''}{item.popular ? ' · ★ Popular' : ''}</span>
                    </div>
                    <div className="admin-row-actions">
                      <button className="btn btn-small btn-ghost" onClick={() => toggleItem(item, 'available')}>{item.available === false ? 'Available karein' : 'Unavailable karein'}</button>
                      <button className="btn btn-small btn-ghost" onClick={() => toggleItem(item, 'popular')}>{item.popular ? 'Popular hatayein' : 'Popular karein'}</button>
                      <button className="btn btn-small btn-ghost" onClick={() => editItem(item)}>Edit</button>
                      <button className="btn btn-small btn-ghost" onClick={() => copyItem(item)}>Copy</button>
                      <button className="btn btn-small btn-danger" onClick={() => deleteItem(item)}>Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <h2>Backup, example aur QR</h2>
            <div className="btn-row wrap">
              <button className="btn btn-ghost" onClick={exportBackup}>Backup download karein (JSON)</button>
              <button className="btn btn-ghost" onClick={() => importRef.current?.click()}>Backup import karein</button>
              <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importBackup} />
              <button className="btn btn-ghost" onClick={goQr}>QR Code banayein</button>
              <button className="btn btn-ghost" onClick={reload}>Menu refresh karein</button>
            </div>
            <div className="btn-row wrap danger-zone">
              <button className="btn btn-ghost" onClick={loadExample}>Example menu load karo (sirf test ke liye)</button>
              <button className="btn btn-danger" onClick={clearAll} disabled={items.length === 0}>Saara menu delete karo</button>
            </div>
            <p className="helper-text">
              Note: saara data server ki file <strong>server/data/db.json</strong> mein hai.
              Backup ke liye wo file copy kar lein, ya upar se JSON backup download kar lein.
            </p>
          </section>
        </>
      )}
    </main>
  );
}

function QrView({ settings, restaurantName }) {
  const [url, setUrl] = useState(() => window.location.href.split('#')[0]);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!url.trim()) { setQrDataUrl(''); return; }
    QRCode.toDataURL(url.trim(), { width: 640, margin: 2, errorCorrectionLevel: 'M' })
      .then((dataUrl) => { if (!cancelled) { setQrDataUrl(dataUrl); setQrError(''); } })
      .catch(() => { if (!cancelled) setQrError('QR nahi ban saka, link check karein.'); });
    return () => { cancelled = true; };
  }, [url]);

  async function downloadQr() {
    try {
      const dataUrl = await QRCode.toDataURL(url.trim(), { width: 1024, margin: 2, errorCorrectionLevel: 'M' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'restaurant-menu-qr.png';
      a.click();
    } catch {
      setQrError('QR download nahi ho saka, link check karein.');
    }
  }

  const isLocal = /localhost|127\.0\.0\.1/.test(url);

  return (
    <main className="page qr-page">
      <div className="no-print">
        <h1 className="page-title">QR Code</h1>
        <p className="helper-text">
          Ye QR table par lagayein. Customer phone se scan kare ga, menu khule ga,
          aur order WhatsApp par bhej sakay ga.
        </p>
        {isLocal && (
          <div className="warning-box">
            <strong>Note:</strong>
            <p>
              Abhi ye website aap ke computer par (localhost) chal rahi hai, is liye ye QR
              sirf isi computer par chalega. Pehle website ko internet par deploy karein,
              phir wahan ke link se QR download karke table par lagayein — tab customers ke
              phone par menu khule ga.
            </p>
          </div>
        )}
        <label className="qr-url-label">Menu ka link
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://aapki-website.com" />
          <span className="field-hint">Deploy karne ke baad apni website ka link yahan likh kar bhi QR bana sakte hain.</span>
        </label>
        {qrError && <p className="error-text" role="alert">{qrError}</p>}
        <div className="btn-row wrap">
          <button className="btn btn-primary" onClick={downloadQr} disabled={!qrDataUrl}>QR PNG download karein</button>
          <button className="btn btn-ghost" onClick={() => window.print()} disabled={!qrDataUrl}>Poster print karein</button>
        </div>
      </div>

      <section className="poster" aria-label="QR poster preview">
        <p className="poster-kicker">QR MENU</p>
        <h2>{restaurantName}</h2>
        {settings.tagline.trim() && <p className="poster-tagline">{settings.tagline}</p>}
        {qrDataUrl ? <img className="poster-qr" src={qrDataUrl} alt="Menu ka QR code" /> : <div className="poster-qr placeholder">QR</div>}
        <p className="poster-text">Scan karke menu dekhein</p>
        <p className="poster-sub">Khana select karein · Order WhatsApp par bhejein</p>
        {settings.address.trim() && <p className="poster-address">{settings.address}</p>}
      </section>
    </main>
  );
}
