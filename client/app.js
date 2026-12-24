const $ = id => document.getElementById(id);
const content = $('content');
const taka = n => `৳${n.toLocaleString('en-IN')}`;
const say = text => { $('message').textContent = text; };

function h(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

async function api(path, body) {
  const res = await fetch(`${API_URL}/api${path}`, body && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

// cart: { productId: quantity }
const getCart = () => JSON.parse(localStorage.getItem('cart') || '{}');
function setCart(cart) {
  localStorage.setItem('cart', JSON.stringify(cart));
  $('count').textContent = Object.values(cart).reduce((a, b) => a + b, 0);
}
function addToCart(product, qty) {
  const cart = getCart();
  const total = (cart[product._id] || 0) + qty;
  if (total > product.stock) return say(`Only ${product.stock} in stock.`);
  setCart({ ...cart, [product._id]: total });
  say(`${product.name} added to cart.`);
}

const pages = {
  async home() {
    const products = await api('/products');
    content.className = 'grid';
    content.replaceChildren(...products.map(p => h('article', {},
      h('div', { className: 'icon' }, p.icon),
      h('h2', {}, h('a', { href: `product.html?id=${p._id}` }, p.name)),
      h('p', {}, taka(p.price)),
      h('button', { disabled: !p.stock, onclick: () => addToCart(p, 1) }, p.stock ? 'Add to cart' : 'Out of stock')
    )));
  },

  async product() {
    const id = new URLSearchParams(location.search).get('id');
    const p = await api(`/products/${encodeURIComponent(id)}`);
    const qty = h('input', { type: 'number', min: 1, max: p.stock, value: 1, ariaLabel: 'Quantity' });
    content.replaceChildren(h('article', {},
      h('div', { className: 'icon' }, p.icon),
      h('h2', {}, p.name),
      h('p', {}, p.description),
      h('p', {}, h('strong', {}, taka(p.price)), ` · ${p.stock} in stock`),
      qty,
      h('button', { disabled: !p.stock, onclick: () => qty.reportValidity() && addToCart(p, Number(qty.value) || 1) }, 'Add to cart')
    ));
  },

  async cart() {
    const products = await api('/products');
    const cart = getCart();
    const lines = products.filter(p => cart[p._id]).map(p => ({ ...p, qty: cart[p._id] }));
    if (!lines.length) return content.replaceChildren(h('p', {}, 'Your cart is empty. ', h('a', { href: 'index.html' }, 'Browse products')));

    const change = (id, qty) => {
      const next = getCart();
      if (qty > 0) next[id] = qty; else delete next[id];
      setCart(next);
      pages.cart();
    };
    const rows = lines.map(l => h('article', { className: 'line' },
      h('span', {}, `${l.icon} ${l.name} · ${taka(l.price)}`),
      h('input', { type: 'number', min: 1, max: l.stock, value: l.qty, ariaLabel: `Quantity of ${l.name}`,
        onchange: e => change(l._id, Math.min(Math.floor(e.target.value), l.stock)) }),
      h('button', { onclick: () => change(l._id, 0) }, 'Remove')
    ));
    const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0);

    // keep what was typed when quantities change
    const form = content.querySelector('form') || checkoutForm();
    content.replaceChildren(...rows, h('h2', {}, `Total: ${taka(total)}`), form);
  },

  order() {
    const form = h('form', { className: 'stack' },
      h('input', { name: 'id', placeholder: 'Order ID', required: true }),
      h('input', { name: 'phone', placeholder: 'Phone number used for the order', required: true }),
      h('button', {}, 'Find order'));
    const result = h('div');
    form.onsubmit = async e => {
      e.preventDefault();
      result.replaceChildren();
      try {
        const { id, phone } = Object.fromEntries(new FormData(form));
        const o = await api(`/orders/${encodeURIComponent(id.trim())}?phone=${encodeURIComponent(phone.trim())}`);
        result.append(h('article', {},
          h('h2', {}, `Status: ${o.status}`),
          ...o.items.map(i => h('p', {}, `${i.name} × ${i.qty} = ${taka(i.price * i.qty)}`)),
          h('p', {}, h('strong', {}, `Total: ${taka(o.total)}`))));
        say('');
      } catch (err) { say(err.message); }
    };
    content.replaceChildren(form, result);
  }
};

function checkoutForm() {
  const button = h('button', {}, 'Place order (cash on delivery)');
  const form = h('form', { className: 'stack' },
    h('input', { name: 'name', placeholder: 'Full name', required: true, maxLength: 60 }),
    h('input', { name: 'phone', placeholder: 'Phone (01XXXXXXXXX)', required: true, pattern: '01[0-9]{9}' }),
    h('textarea', { name: 'address', placeholder: 'Delivery address', required: true, maxLength: 200 }),
    button);
  form.onsubmit = async e => {
    e.preventDefault();
    button.disabled = true; // prevents a double order
    try {
      const items = Object.entries(getCart()).map(([id, qty]) => ({ id, qty }));
      const order = await api('/orders', { ...Object.fromEntries(new FormData(form)), items });
      setCart({});
      say('');
      content.replaceChildren(h('article', {},
        h('h2', {}, 'Order placed'),
        h('p', {}, `Total: ${taka(order.total)}`),
        h('p', {}, `Order ID: ${order.id} (save this to track your order)`)));
    } catch (err) {
      say(err.message);
      button.disabled = false;
    }
  };
  return form;
}

setCart(getCart());
(async () => {
  try { say(''); await pages[document.body.dataset.page](); }
  catch (e) { say(e.message); }
})();
