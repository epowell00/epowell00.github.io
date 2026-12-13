/*
 * TestMart – a fake storefront for practicing UI test automation.
 * Pure client-side: state lives in sessionStorage (login) and localStorage (cart, stock, settings).
 */
(function () {
  'use strict';

  const D = window.TM_DATA;
  const KEYS = {
    session: 'tm_session',
    failed: 'tm_failed_attempts',
    stock: 'tm_stock',
    settings: 'tm_settings',
    orders: 'tm_orders',
    lastOrder: 'tm_last_order'
  };
  const DEFAULT_SETTINGS = {
    delayMs: 0,
    forceAddFail: false,
    forceCheckoutFail: false,
    sellOutAtCheckout: false,
    outOfStockIds: []
  };

  // ---------- storage helpers ----------
  const read = (store, key, fallback) => {
    try { const v = store.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  };
  const write = (store, key, val) => store.setItem(key, JSON.stringify(val));

  const getSettings = () => Object.assign({}, DEFAULT_SETTINGS, read(localStorage, KEYS.settings, {}));
  const saveSettings = (s) => write(localStorage, KEYS.settings, s);

  const getSession = () => read(sessionStorage, KEYS.session, null);
  const currentUser = () => { const s = getSession(); return s ? Object.assign({ username: s.username }, D.users[s.username]) : null; };

  const cartKey = () => 'tm_cart_' + (getSession() || {}).username;
  const getCart = () => read(localStorage, cartKey(), []);
  const saveCart = (c) => { write(localStorage, cartKey(), c); updateCartBadge(); };

  // ---------- product / stock ----------
  const getProduct = (id) => D.products.find((p) => p.id === Number(id));
  const getStock = (id) => {
    const settings = getSettings();
    if (settings.outOfStockIds.map(Number).includes(Number(id))) return 0;
    const overrides = read(localStorage, KEYS.stock, {});
    if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
    const p = getProduct(id);
    return p ? p.stock : 0;
  };
  const setStock = (id, qty) => {
    const overrides = read(localStorage, KEYS.stock, {});
    overrides[id] = Math.max(0, qty);
    write(localStorage, KEYS.stock, overrides);
  };

  // ---------- utilities ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const money = (n) => '$' + n.toFixed(2);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const params = () => new URLSearchParams(location.search);

  function wait() {
    const user = currentUser();
    let ms = Number(getSettings().delayMs) || 0;
    if (user && user.behavior === 'slow') ms += 2000;
    return new Promise((r) => setTimeout(r, ms));
  }

  // Persistent page-level alert. type: 'error' | 'success' | 'info' | 'warning'
  function showAlert(message, type) {
    const box = $('#alert');
    if (!box) return;
    box.className = 'alert alert-' + (type || 'error');
    box.setAttribute('data-alert-type', type || 'error');
    box.hidden = false;
    $('#alert-message', box).textContent = message;
    box.scrollIntoView({ block: 'nearest' });
  }
  function clearAlert() {
    const box = $('#alert');
    if (box) { box.hidden = true; $('#alert-message', box).textContent = ''; }
  }

  function setLoading(btn, loading, label) {
    if (!btn) return;
    if (loading) {
      btn.dataset.originalText = btn.textContent;
      btn.textContent = label || 'Loading…';
      btn.disabled = true;
      btn.classList.add('loading');
      btn.setAttribute('aria-busy', 'true');
    } else {
      btn.textContent = btn.dataset.originalText || btn.textContent;
      btn.disabled = false;
      btn.classList.remove('loading');
      btn.removeAttribute('aria-busy');
    }
  }

  // Flash message carried across a redirect.
  const flash = (msg, type) => sessionStorage.setItem('tm_flash', JSON.stringify({ msg, type }));
  function consumeFlash() {
    const f = read(sessionStorage, 'tm_flash', null);
    if (f) { sessionStorage.removeItem('tm_flash'); showAlert(f.msg, f.type); }
  }

  // ---------- auth ----------
  function requireLogin() {
    if (!getSession()) {
      flash('You must be logged in to view that page.', 'error');
      location.replace('index.html');
      return false;
    }
    return true;
  }

  function logout() {
    sessionStorage.removeItem(KEYS.session);
    flash('You have been logged out.', 'info');
    location.href = 'index.html';
  }

  function resetAppState() {
    Object.keys(localStorage).filter((k) => k.startsWith('tm_')).forEach((k) => localStorage.removeItem(k));
    const session = getSession();
    sessionStorage.clear();
    if (session) write(sessionStorage, KEYS.session, session);
    updateCartBadge();
  }

  // ---------- cart ----------
  const cartCount = () => getCart().reduce((n, i) => n + i.qty, 0);
  function updateCartBadge() {
    const badge = $('#cart-badge');
    if (!badge || !getSession()) return;
    const n = cartCount();
    badge.textContent = n;
    badge.hidden = n === 0;
  }

  /** Returns { ok: true } or { ok: false, error } */
  async function addToCart(id, qty) {
    qty = Number(qty) || 1;
    const product = getProduct(id);
    const user = currentUser();
    const settings = getSettings();
    await wait();

    if (!product) return { ok: false, error: 'Product not found.' };
    if (qty < 1) return { ok: false, error: 'Quantity must be at least 1.' };
    if (user.behavior === 'cart_error' || settings.forceAddFail || product.failAdd) {
      return { ok: false, error: 'Unable to add item to cart. Please try again later.' };
    }
    const stock = getStock(id);
    if (stock <= 0) return { ok: false, error: `Sorry, "${product.name}" is out of stock.` };

    const cart = getCart();
    const line = cart.find((i) => i.id === product.id);
    const newQty = (line ? line.qty : 0) + qty;
    if (newQty > stock) {
      return { ok: false, error: `Only ${stock} of "${product.name}" available. You have ${line ? line.qty : 0} in your cart.` };
    }
    if (newQty > 10) return { ok: false, error: 'You can only purchase up to 10 of each item.' };
    if (line) line.qty = newQty; else cart.push({ id: product.id, qty });
    saveCart(cart);
    return { ok: true };
  }

  function removeFromCart(id) {
    saveCart(getCart().filter((i) => i.id !== Number(id)));
  }

  function cartTotals(promo, shippingMethod) {
    const cart = getCart();
    const subtotal = cart.reduce((s, i) => s + getProduct(i.id).price * i.qty, 0);
    let discount = 0;
    let shipping = 0;
    if (cart.length) {
      shipping = shippingMethod === 'express' ? D.shipping.express
        : (subtotal >= D.shipping.freeOver ? 0 : D.shipping.standard);
    }
    if (promo && promo.type === 'percent') discount = +(subtotal * promo.value / 100).toFixed(2);
    if (promo && promo.type === 'shipping') shipping = 0;
    const tax = +((subtotal - discount) * D.taxRate).toFixed(2);
    const total = +(subtotal - discount + shipping + tax).toFixed(2);
    return { subtotal, discount, shipping, tax, total };
  }

  // ---------- shared header ----------
  function renderHeader() {
    const header = $('#site-header');
    if (!header) return;
    const user = currentUser();
    header.innerHTML = `
      <div class="header-inner">
        <a href="${user ? 'products.html' : 'index.html'}" class="logo" data-testid="logo">Test<span>Mart</span></a>
        ${user ? `
        <form class="header-search" id="header-search" role="search" action="products.html">
          <input type="search" name="q" id="header-search-input" data-testid="header-search-input"
                 placeholder="Search products" aria-label="Search products" value="${esc(params().get('q') || '')}">
          <button type="submit" data-testid="header-search-button">Search</button>
        </form>
        <nav class="header-nav" aria-label="Main">
          <span class="greeting" data-testid="user-greeting">Hello, ${esc(user.name)}</span>
          <a href="products.html" data-testid="nav-products">Products</a>
          <a href="orders.html" data-testid="nav-orders">Orders</a>
          <a href="settings.html" data-testid="nav-settings">Test Settings</a>
          <a href="cart.html" class="cart-link" data-testid="nav-cart" aria-label="Cart">
            Cart <span class="badge" id="cart-badge" data-testid="cart-badge" hidden>0</span>
          </a>
          <button type="button" class="link-button" id="logout-button" data-testid="logout-button">Log out</button>
        </nav>` : ''}
      </div>`;
    const lo = $('#logout-button');
    if (lo) lo.addEventListener('click', logout);
    updateCartBadge();
  }

  // ---------- pages ----------
  const pages = {};

  // LOGIN
  pages.login = function () {
    if (getSession()) { location.replace('products.html'); return; }
    consumeFlash();
    const form = $('#login-form');
    const userEl = $('#username');
    const passEl = $('#password');
    const btn = $('#login-button');

    [userEl, passEl].forEach((el) => el.addEventListener('input', () => {
      el.classList.remove('invalid'); el.removeAttribute('aria-invalid');
    }));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const username = userEl.value.trim();
      const password = passEl.value;

      if (!username && !password) return fieldError([userEl, passEl], 'Username and password are required.');
      if (!username) return fieldError([userEl], 'Username is required.');
      if (!password) return fieldError([passEl], 'Password is required.');

      setLoading(btn, true, 'Signing in…');
      const user = D.users[username];
      if (user && user.behavior === 'slow') await new Promise((r) => setTimeout(r, 2000));
      await new Promise((r) => setTimeout(r, Number(getSettings().delayMs) || 0));
      setLoading(btn, false);

      const failed = read(sessionStorage, KEYS.failed, {});
      if ((failed[username] || 0) >= D.maxLoginAttempts) {
        return fieldError([], 'Too many failed login attempts. This account is temporarily locked.');
      }
      if (!user || password !== D.password) {
        if (user) {
          failed[username] = (failed[username] || 0) + 1;
          write(sessionStorage, KEYS.failed, failed);
          const left = D.maxLoginAttempts - failed[username];
          if (left <= 0) return fieldError([userEl, passEl], 'Too many failed login attempts. This account is temporarily locked.');
          return fieldError([userEl, passEl], `Invalid username or password. ${left} attempt${left === 1 ? '' : 's'} remaining.`);
        }
        return fieldError([userEl, passEl], 'Invalid username or password.');
      }
      if (user.behavior === 'locked') return fieldError([], 'Sorry, this account has been locked. Please contact customer support.');
      if (user.behavior === 'expired_password') return fieldError([], 'Your password has expired. Please reset your password to continue.');

      delete failed[username];
      write(sessionStorage, KEYS.failed, failed);
      write(sessionStorage, KEYS.session, { username, loginAt: Date.now() });
      const next = params().get('next');
      location.href = next && /^[a-z]+\.html(\?[\w=&%-]*)?$/.test(next) ? next : 'products.html';
    });

    function fieldError(els, msg) {
      els.forEach((el) => { el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); });
      showAlert(msg, 'error');
    }

    const toggle = $('#toggle-password');
    toggle.addEventListener('click', () => {
      const show = passEl.type === 'password';
      passEl.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'Hide' : 'Show';
      toggle.setAttribute('aria-pressed', String(show));
    });

    $('#forgot-password').addEventListener('click', (e) => {
      e.preventDefault();
      showAlert('Password reset is not available in this demo. The password for every account is shown below.', 'info');
    });
  };

  // PRODUCT LIST
  pages.products = function () {
    if (!requireLogin()) return;
    consumeFlash();
    const p = params();
    const search = $('#search');
    const cat = $('#category');
    const sort = $('#sort');
    const stockOnly = $('#in-stock-only');
    search.value = p.get('q') || '';
    cat.value = p.get('category') || '';
    sort.value = p.get('sort') || 'featured';

    const categories = [...new Set(D.products.map((x) => x.category))];
    categories.forEach((c) => cat.insertAdjacentHTML('beforeend', `<option value="${esc(c)}">${esc(c)}</option>`));
    cat.value = p.get('category') || '';

    function render() {
      const q = search.value.trim().toLowerCase();
      let list = D.products.filter((x) =>
        (!q || x.name.toLowerCase().includes(q) || x.description.toLowerCase().includes(q)) &&
        (!cat.value || x.category === cat.value) &&
        (!stockOnly.checked || getStock(x.id) > 0));
      const sorters = {
        'name-asc': (a, b) => a.name.localeCompare(b.name),
        'name-desc': (a, b) => b.name.localeCompare(a.name),
        'price-asc': (a, b) => a.price - b.price,
        'price-desc': (a, b) => b.price - a.price,
        'rating-desc': (a, b) => b.rating - a.rating
      };
      if (sorters[sort.value]) list = list.slice().sort(sorters[sort.value]);

      $('#result-count').textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;
      const grid = $('#product-grid');
      $('#no-results').hidden = list.length > 0;
      grid.innerHTML = list.map(cardHtml).join('');
    }

    function cardHtml(x) {
      const stock = getStock(x.id);
      const oos = stock <= 0;
      return `
        <article class="product-card${oos ? ' out-of-stock' : ''}" data-testid="product-card" data-product-id="${x.id}">
          <a href="product.html?id=${x.id}" class="product-image" data-testid="product-image-link" aria-hidden="true" tabindex="-1">
            <span>${esc(x.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span>
          </a>
          <div class="product-body">
            <a href="product.html?id=${x.id}" class="product-name" data-testid="product-name">${esc(x.name)}</a>
            <div class="product-category" data-testid="product-category">${esc(x.category)}</div>
            <div class="rating" data-testid="product-rating" aria-label="Rated ${x.rating} out of 5">★ ${x.rating.toFixed(1)}</div>
            <div class="product-price" data-testid="product-price">${money(x.price)}</div>
            <div class="stock ${oos ? 'stock-out' : stock <= 5 ? 'stock-low' : 'stock-in'}" data-testid="product-stock">
              ${oos ? 'Out of Stock' : stock <= 5 ? `Only ${stock} left` : 'In Stock'}
            </div>
            <div class="card-message" data-testid="card-message" role="status" aria-live="polite"></div>
            <button type="button" class="btn btn-primary add-to-cart" data-testid="add-to-cart-${x.id}"
              data-id="${x.id}" ${oos ? 'disabled aria-disabled="true"' : ''}>${oos ? 'Out of Stock' : 'Add to Cart'}</button>
          </div>
        </article>`;
    }

    $('#product-grid').addEventListener('click', async (e) => {
      const btn = e.target.closest('.add-to-cart');
      if (!btn) return;
      const card = btn.closest('.product-card');
      const msg = $('.card-message', card);
      msg.textContent = ''; msg.className = 'card-message';
      clearAlert();
      setLoading(btn, true, 'Adding…');
      const res = await addToCart(btn.dataset.id, 1);
      setLoading(btn, false);
      if (res.ok) {
        msg.textContent = 'Added to cart';
        msg.classList.add('msg-success');
        showAlert(`"${getProduct(btn.dataset.id).name}" was added to your cart.`, 'success');
      } else {
        msg.textContent = res.error;
        msg.classList.add('msg-error');
        showAlert(res.error, 'error');
      }
    });

    [search, cat, sort, stockOnly].forEach((el) => el.addEventListener(el === search ? 'input' : 'change', render));
    $('#clear-filters').addEventListener('click', () => {
      search.value = ''; cat.value = ''; sort.value = 'featured'; stockOnly.checked = false; render();
    });
    render();
  };

  // PRODUCT DETAIL
  pages.product = function () {
    if (!requireLogin()) return;
    const x = getProduct(params().get('id'));
    const root = $('#product-detail');
    if (!x) {
      root.innerHTML = `<div class="empty-state" data-testid="product-not-found">
        <h1>Product not found</h1><p>The product you are looking for does not exist.</p>
        <a class="btn btn-primary" href="products.html" data-testid="back-to-products">Back to products</a></div>`;
      return;
    }
    document.title = x.name + ' – TestMart';
    const stock = getStock(x.id);
    const oos = stock <= 0;
    root.innerHTML = `
      <a href="products.html" class="back-link" data-testid="back-to-products">← Back to products</a>
      <div class="detail-grid">
        <div class="product-image large" aria-hidden="true"><span>${esc(x.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span></div>
        <div>
          <h1 data-testid="product-detail-name">${esc(x.name)}</h1>
          <div class="product-category" data-testid="product-detail-category">${esc(x.category)}</div>
          <div class="rating" data-testid="product-detail-rating">★ ${x.rating.toFixed(1)} / 5</div>
          <div class="product-price big" data-testid="product-detail-price">${money(x.price)}</div>
          <p data-testid="product-detail-description">${esc(x.description)}</p>
          <div class="stock ${oos ? 'stock-out' : stock <= 5 ? 'stock-low' : 'stock-in'}" data-testid="product-detail-stock">
            ${oos ? 'Out of Stock – this item is currently unavailable.' : stock <= 5 ? `Only ${stock} left in stock` : `In Stock (${stock} available)`}
          </div>
          <form id="add-form" class="add-form">
            <label for="quantity">Quantity</label>
            <input type="number" id="quantity" name="quantity" data-testid="quantity-input" min="1" max="10" value="1" ${oos ? 'disabled' : ''}>
            <button type="submit" id="add-to-cart" class="btn btn-primary" data-testid="add-to-cart-button" ${oos ? 'disabled aria-disabled="true"' : ''}>
              ${oos ? 'Out of Stock' : 'Add to Cart'}</button>
          </form>
          ${oos ? '<button type="button" class="btn btn-secondary" id="notify-me" data-testid="notify-me-button">Notify me when available</button>' : ''}
        </div>
      </div>`;

    const form = $('#add-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const qtyEl = $('#quantity');
      const qty = Number(qtyEl.value);
      if (!Number.isInteger(qty) || qty < 1) return showAlert('Please enter a valid quantity of 1 or more.', 'error');
      const btn = $('#add-to-cart');
      setLoading(btn, true, 'Adding…');
      const res = await addToCart(x.id, qty);
      setLoading(btn, false);
      if (res.ok) showAlert(`Added ${qty} × "${x.name}" to your cart.`, 'success');
      else showAlert(res.error, 'error');
    });
    const notify = $('#notify-me');
    if (notify) notify.addEventListener('click', () => {
      notify.disabled = true;
      notify.textContent = 'You will be notified';
      showAlert(`We'll let you know when "${x.name}" is back in stock.`, 'info');
    });
  };

  // CART
  pages.cart = function () {
    if (!requireLogin()) return;
    consumeFlash();

    function render() {
      const cart = getCart();
      const list = $('#cart-items');
      $('#cart-empty').hidden = cart.length > 0;
      $('#cart-content').hidden = cart.length === 0;
      let hasOos = false;
      list.innerHTML = cart.map((i) => {
        const x = getProduct(i.id);
        const stock = getStock(i.id);
        const oos = stock <= 0;
        const over = !oos && i.qty > stock;
        if (oos || over) hasOos = true;
        return `
          <li class="cart-item${oos ? ' out-of-stock' : ''}" data-testid="cart-item" data-product-id="${x.id}">
            <div class="product-image small" aria-hidden="true"><span>${esc(x.name.split(' ').map((w) => w[0]).join('').slice(0, 2))}</span></div>
            <div class="cart-item-info">
              <a href="product.html?id=${x.id}" data-testid="cart-item-name">${esc(x.name)}</a>
              <div class="muted" data-testid="cart-item-price">${money(x.price)} each</div>
              ${oos ? '<div class="stock stock-out" data-testid="cart-item-warning">This item is now out of stock. Please remove it to continue.</div>' : ''}
              ${over ? `<div class="stock stock-low" data-testid="cart-item-warning">Only ${stock} available. Please reduce the quantity.</div>` : ''}
            </div>
            <div class="qty-control">
              <button type="button" class="qty-btn" data-action="dec" data-id="${x.id}" data-testid="qty-decrease-${x.id}" aria-label="Decrease quantity">−</button>
              <span class="qty" data-testid="cart-item-qty">${i.qty}</span>
              <button type="button" class="qty-btn" data-action="inc" data-id="${x.id}" data-testid="qty-increase-${x.id}" aria-label="Increase quantity">+</button>
            </div>
            <div class="line-total" data-testid="cart-item-total">${money(x.price * i.qty)}</div>
            <button type="button" class="link-button danger" data-action="remove" data-id="${x.id}" data-testid="remove-${x.id}">Remove</button>
          </li>`;
      }).join('');
      const t = cartTotals(null, 'standard');
      $('#summary-items').textContent = cartCount();
      $('#summary-subtotal').textContent = money(t.subtotal);
      const checkoutBtn = $('#checkout-button');
      checkoutBtn.disabled = hasOos;
      $('#cart-blocked').hidden = !hasOos;
    }

    $('#cart-items').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-action]');
      if (!b) return;
      clearAlert();
      const id = Number(b.dataset.id);
      const name = getProduct(id).name;
      const cart = getCart();
      const line = cart.find((i) => i.id === id);
      if (b.dataset.action === 'remove') {
        removeFromCart(id);
        showAlert(`"${name}" was removed from your cart.`, 'info');
      } else if (b.dataset.action === 'inc') {
        const stock = getStock(id);
        if (line.qty + 1 > stock) showAlert(`Only ${stock} of "${name}" available.`, 'error');
        else if (line.qty + 1 > 10) showAlert('You can only purchase up to 10 of each item.', 'error');
        else { line.qty += 1; saveCart(cart); }
      } else if (b.dataset.action === 'dec') {
        if (line.qty <= 1) { removeFromCart(id); showAlert(`"${name}" was removed from your cart.`, 'info'); }
        else { line.qty -= 1; saveCart(cart); }
      }
      render();
    });

    $('#clear-cart').addEventListener('click', () => {
      if (!confirm('Remove all items from your cart?')) return;
      saveCart([]);
      showAlert('Your cart has been cleared.', 'info');
      render();
    });
    $('#checkout-button').addEventListener('click', () => { location.href = 'checkout.html'; });
    render();
  };

  // CHECKOUT
  pages.checkout = function () {
    if (!requireLogin()) return;
    const cart = getCart();
    if (!cart.length) { flash('Your cart is empty. Add items before checking out.', 'error'); location.replace('cart.html'); return; }

    let promo = null;
    const form = $('#checkout-form');

    function renderSummary() {
      const method = (form.querySelector('input[name="shippingMethod"]:checked') || {}).value || 'standard';
      const t = cartTotals(promo, method);
      $('#summary-lines').innerHTML = getCart().map((i) => {
        const x = getProduct(i.id);
        return `<li data-testid="summary-line"><span>${esc(x.name)} × ${i.qty}</span><span>${money(x.price * i.qty)}</span></li>`;
      }).join('');
      $('#sum-subtotal').textContent = money(t.subtotal);
      $('#sum-discount-row').hidden = !t.discount;
      $('#sum-discount').textContent = '−' + money(t.discount);
      $('#sum-shipping').textContent = t.shipping ? money(t.shipping) : 'FREE';
      $('#sum-tax').textContent = money(t.tax);
      $('#sum-total').textContent = money(t.total);
      return t;
    }

    $$('input[name="shippingMethod"]').forEach((r) => r.addEventListener('change', renderSummary));

    $('#apply-promo').addEventListener('click', () => {
      const code = $('#promo-code').value.trim().toUpperCase();
      const msg = $('#promo-message');
      msg.className = 'field-msg';
      if (!code) { msg.textContent = 'Please enter a promo code.'; msg.classList.add('msg-error'); return; }
      const p = D.promoCodes[code];
      if (!p) { promo = null; msg.textContent = 'Invalid promo code.'; msg.classList.add('msg-error'); }
      else if (p.expired) { promo = null; msg.textContent = 'This promo code has expired.'; msg.classList.add('msg-error'); }
      else { promo = Object.assign({ code }, p); msg.textContent = `Promo code applied: ${p.label}.`; msg.classList.add('msg-success'); }
      renderSummary();
    });

    // Card number formatting
    $('#card-number').addEventListener('input', (e) => {
      const d = e.target.value.replace(/\D/g, '').slice(0, 16);
      e.target.value = d.replace(/(.{4})/g, '$1 ').trim();
    });
    $('#card-expiry').addEventListener('input', (e) => {
      let d = e.target.value.replace(/\D/g, '').slice(0, 4);
      if (d.length > 2) d = d.slice(0, 2) + '/' + d.slice(2);
      e.target.value = d;
    });

    const validators = {
      firstName: (v) => v ? '' : 'First name is required.',
      lastName: (v) => v ? '' : 'Last name is required.',
      email: (v) => !v ? 'Email is required.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Please enter a valid email address.',
      address: (v) => v ? '' : 'Street address is required.',
      city: (v) => v ? '' : 'City is required.',
      state: (v) => v ? '' : 'State is required.',
      zip: (v) => !v ? 'ZIP code is required.' : /^\d{5}(-\d{4})?$/.test(v) ? '' : 'Please enter a valid 5-digit ZIP code.',
      cardName: (v) => v ? '' : 'Name on card is required.',
      cardNumber: (v) => {
        const d = v.replace(/\s/g, '');
        if (!d) return 'Card number is required.';
        return /^\d{16}$/.test(d) ? '' : 'Card number must be 16 digits.';
      },
      cardExpiry: (v) => {
        if (!v) return 'Expiration date is required.';
        const m = /^(\d{2})\/(\d{2})$/.exec(v);
        if (!m || +m[1] < 1 || +m[1] > 12) return 'Enter expiration as MM/YY.';
        const exp = new Date(2000 + +m[2], +m[1], 1); // first day of month after expiry
        return exp > new Date() ? '' : 'Your card has expired.';
      },
      cardCvv: (v) => !v ? 'CVV is required.' : /^\d{3,4}$/.test(v) ? '' : 'CVV must be 3 or 4 digits.'
    };

    function validateField(name) {
      const el = form.elements[name];
      const err = validators[name](el.value.trim());
      const msg = $(`#${el.id}-error`);
      el.classList.toggle('invalid', !!err);
      if (err) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      if (msg) { msg.textContent = err; msg.hidden = !err; }
      return !err;
    }
    Object.keys(validators).forEach((n) => form.elements[n].addEventListener('blur', () => validateField(n)));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const results = Object.keys(validators).map(validateField);
      if (results.includes(false)) {
        showAlert('Please correct the highlighted fields.', 'error');
        const first = form.querySelector('.invalid');
        if (first) first.focus();
        return;
      }
      const btn = $('#place-order');
      setLoading(btn, true, 'Processing payment…');
      await wait();
      await new Promise((r) => setTimeout(r, 800)); // simulated processing
      const result = processOrder();
      setLoading(btn, false);
      if (!result.ok) {
        showAlert(result.error, 'error');
        renderSummary();
        return;
      }
      location.href = 'confirmation.html?order=' + result.order.id;
    });

    function processOrder() {
      const user = currentUser();
      const settings = getSettings();
      const items = getCart();

      // Stock check — including the "sell out during checkout" simulation.
      if (settings.sellOutAtCheckout) {
        const victim = items[0];
        setStock(victim.id, 0);
        settings.sellOutAtCheckout = false; // one-shot
        saveSettings(settings);
        return { ok: false, error: `Sorry, "${getProduct(victim.id).name}" sold out while you were checking out. Please return to your cart and remove it.` };
      }
      for (const i of items) {
        const stock = getStock(i.id);
        if (stock <= 0) return { ok: false, error: `"${getProduct(i.id).name}" is out of stock. Please remove it from your cart.` };
        if (i.qty > stock) return { ok: false, error: `Only ${stock} of "${getProduct(i.id).name}" available. Please update your cart.` };
      }

      if (user.behavior === 'checkout_fail' || settings.forceCheckoutFail) {
        return { ok: false, error: 'We were unable to process your order at this time. Please try again later. (Error code: ORD-500)' };
      }

      const card = form.elements.cardNumber.value.replace(/\s/g, '');
      const outcome = D.cards[card] || 'declined';
      const cardErrors = {
        declined: 'Your card was declined. Please use a different payment method.',
        insufficient_funds: 'Payment failed: insufficient funds.',
        processing_error: 'An error occurred while processing your payment. Please try again.'
      };
      if (outcome !== 'success') return { ok: false, error: cardErrors[outcome] };

      const method = form.elements.shippingMethod.value;
      const totals = cartTotals(promo, method);
      items.forEach((i) => setStock(i.id, getStock(i.id) - i.qty));
      const order = {
        id: 'TM-' + Date.now().toString().slice(-8),
        date: new Date().toISOString(),
        user: user.username,
        items: items.map((i) => ({ id: i.id, name: getProduct(i.id).name, price: getProduct(i.id).price, qty: i.qty })),
        shipTo: ['firstName', 'lastName', 'address', 'city', 'state', 'zip'].reduce((o, k) => (o[k] = form.elements[k].value.trim(), o), {}),
        shippingMethod: method,
        cardLast4: card.slice(-4),
        promo: promo ? promo.code : null,
        totals
      };
      const orders = read(localStorage, KEYS.orders, []);
      orders.unshift(order);
      write(localStorage, KEYS.orders, orders);
      saveCart([]);
      return { ok: true, order };
    }

    renderSummary();
  };

  // CONFIRMATION
  pages.confirmation = function () {
    if (!requireLogin()) return;
    const id = params().get('order');
    const order = read(localStorage, KEYS.orders, []).find((o) => o.id === id && o.user === getSession().username);
    const root = $('#confirmation');
    if (!order) {
      root.innerHTML = `<div class="empty-state" data-testid="order-not-found"><h1>Order not found</h1>
        <a class="btn btn-primary" href="products.html">Continue shopping</a></div>`;
      return;
    }
    root.innerHTML = `
      <div class="confirm-box" data-testid="order-confirmation">
        <div class="check" aria-hidden="true">✓</div>
        <h1 data-testid="confirmation-heading">Thank you for your order!</h1>
        <p>Your order number is <strong data-testid="order-number">${esc(order.id)}</strong>.</p>
        <p class="muted">A confirmation email has been sent (not really — this is a test site).</p>
        ${orderDetailHtml(order)}
        <a class="btn btn-primary" href="products.html" data-testid="continue-shopping">Continue shopping</a>
      </div>`;
  };

  function orderDetailHtml(o) {
    return `
      <table class="order-table" data-testid="order-items">
        <thead><tr><th>Item</th><th>Qty</th><th>Price</th></tr></thead>
        <tbody>${o.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price * i.qty)}</td></tr>`).join('')}</tbody>
        <tfoot>
          <tr><td colspan="2">Subtotal</td><td>${money(o.totals.subtotal)}</td></tr>
          ${o.totals.discount ? `<tr><td colspan="2">Discount (${esc(o.promo)})</td><td>−${money(o.totals.discount)}</td></tr>` : ''}
          <tr><td colspan="2">Shipping (${esc(o.shippingMethod)})</td><td>${o.totals.shipping ? money(o.totals.shipping) : 'FREE'}</td></tr>
          <tr><td colspan="2">Tax</td><td>${money(o.totals.tax)}</td></tr>
          <tr class="total"><td colspan="2">Total</td><td data-testid="order-total">${money(o.totals.total)}</td></tr>
        </tfoot>
      </table>
      <p class="muted" data-testid="order-ship-to">Shipping to ${esc(o.shipTo.firstName)} ${esc(o.shipTo.lastName)},
        ${esc(o.shipTo.address)}, ${esc(o.shipTo.city)}, ${esc(o.shipTo.state)} ${esc(o.shipTo.zip)} · Card ending in ${esc(o.cardLast4)}</p>`;
  }

  // ORDER HISTORY
  pages.orders = function () {
    if (!requireLogin()) return;
    const orders = read(localStorage, KEYS.orders, []).filter((o) => o.user === getSession().username);
    $('#orders-empty').hidden = orders.length > 0;
    $('#orders-list').innerHTML = orders.map((o) => `
      <details class="order-card" data-testid="order-card" data-order-id="${esc(o.id)}">
        <summary><strong>${esc(o.id)}</strong> · ${new Date(o.date).toLocaleString()} · <span data-testid="order-card-total">${money(o.totals.total)}</span></summary>
        ${orderDetailHtml(o)}
      </details>`).join('');
  };

  // TEST SETTINGS
  pages.settings = function () {
    if (!requireLogin()) return;
    const s = getSettings();
    const form = $('#settings-form');
    form.elements.delayMs.value = s.delayMs;
    form.elements.forceAddFail.checked = s.forceAddFail;
    form.elements.forceCheckoutFail.checked = s.forceCheckoutFail;
    form.elements.sellOutAtCheckout.checked = s.sellOutAtCheckout;

    $('#oos-list').innerHTML = D.products.map((x) => `
      <label class="check-row"><input type="checkbox" name="oos" value="${x.id}" data-testid="oos-toggle-${x.id}"
        ${s.outOfStockIds.map(Number).includes(x.id) ? 'checked' : ''}> ${esc(x.name)} <span class="muted">(base stock ${x.stock})</span></label>`).join('');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const delay = Number(form.elements.delayMs.value);
      if (!Number.isFinite(delay) || delay < 0 || delay > 10000) return showAlert('Delay must be between 0 and 10000 ms.', 'error');
      saveSettings({
        delayMs: delay,
        forceAddFail: form.elements.forceAddFail.checked,
        forceCheckoutFail: form.elements.forceCheckoutFail.checked,
        sellOutAtCheckout: form.elements.sellOutAtCheckout.checked,
        outOfStockIds: $$('input[name="oos"]:checked').map((c) => Number(c.value))
      });
      showAlert('Test settings saved.', 'success');
    });

    $('#reset-state').addEventListener('click', () => {
      resetAppState();
      flash('App state reset: cart, stock, orders and test settings cleared.', 'success');
      location.reload();
    });
    consumeFlash();
  };

  // ---------- boot ----------
  document.addEventListener('DOMContentLoaded', () => {
    renderHeader();
    const dismiss = $('#alert-dismiss');
    if (dismiss) dismiss.addEventListener('click', clearAlert);
    const page = document.body.dataset.page;
    if (pages[page]) pages[page]();
  });

  // Exposed for debugging / test hooks.
  window.TestMart = { resetAppState, getCart, getSettings, getStock };
})();
