(() => {
  const KEY = 'magnifica_cart';
  const WA = '525566705704';
  const money = n => '$' + n.toFixed(2) + ' MXN';

  // 1. Catálogo
  const catalog = {};
  const modalsHTML = [];
  document.querySelectorAll('article').forEach(a => {
    const link = a.querySelector('.btn-carrito-card');
    if (!link) return;
    const id = link.getAttribute('href').replace('#carrito-', '');
    const name = a.querySelector('h4').textContent.trim();
    const priceTxt = a.querySelector('.precio').textContent.trim();
    const desc = a.querySelector('p').textContent.trim();
    const img = a.querySelector('img').src;
    catalog[id] = { name, price: parseFloat(priceTxt.replace(/[^\d.]/g, '')), img };
    modalsHTML.push(`<div class="modal-overlay" id="modal-${id}"><div class="modal-container"><a href="#" class="modal-close"><i class="fa-solid fa-xmark"></i></a><img src="${img}" alt="${name}" class="modal-img"><div class="modal-body"><h3 class="modal-title">${name}</h3><div class="modal-price">${priceTxt}</div><p class="modal-desc">${desc}</p><a href="#carrito-${id}" class="btn-comprar" style="width:100%; text-align:center; display:block; background:#25d366; color:#fff; padding:8px;">Añadir al Carrito</a></div></div></div>`);
  });
  document.body.insertAdjacentHTML('beforeend', modalsHTML.join(''));

  // 2. Cantidad
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  Object.keys(cart).forEach(id => { if (!catalog[id] || !(cart[id] > 0)) delete cart[id]; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} };

  // 3. Panel del carrito
  const drawer = document.createElement('div');
  drawer.id = 'cart-drawer';
  drawer.innerHTML = `
    <div class="cart-backdrop" data-close></div>
    <aside class="cart-panel">
      <div class="cart-head"><h3>🛒 Tu pedido</h3><button data-close aria-label="Cerrar">✕</button></div>
      <div class="cart-items"></div>
      <div class="cart-foot">
        <div class="cart-total"><span>Total</span><strong id="cart-total">$0.00 MXN</strong></div>
        <a id="cart-send" class="cart-send" target="_blank" rel="noopener">Enviar pedido por WhatsApp</a>
        <button id="cart-clear" class="cart-clear">Vaciar carrito</button>
      </div>
    </aside>`;
  document.body.appendChild(drawer);

  const toast = document.createElement('div');
  toast.className = 'cart-toast';
  document.body.appendChild(toast);
  let toastTimer;
  const showToast = msg => {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  };

  const badge = document.getElementById('cart-count');
  const itemsBox = drawer.querySelector('.cart-items');
  const totalEl = drawer.querySelector('#cart-total');
  const sendBtn = drawer.querySelector('#cart-send');

  // 4. Render
  function render() {
    const ids = Object.keys(cart);
    let total = 0, count = 0, lines = [];
    itemsBox.innerHTML = ids.length ? ids.map(id => {
      const p = catalog[id], q = cart[id], sub = p.price * q;
      total += sub; count += q;
      lines.push(`• ${q} x ${p.name} = ${money(sub)}`);
      return `<div class="cart-item">
        <img src="${p.img}" alt="">
        <div class="cart-info">
          <b>${p.name}</b>
          <small>${money(p.price)} c/u</small>
          <div class="cart-qty">
            <button data-act="dec" data-id="${id}">−</button>
            <span>${q}</span>
            <button data-act="inc" data-id="${id}">+</button>
            <button data-act="del" data-id="${id}" class="cart-del" aria-label="Quitar">🗑</button>
          </div>
        </div>
        <div class="cart-sub">${money(sub)}</div>
      </div>`;
    }).join('') : '<p class="cart-empty">Tu carrito está vacío.</p>';

    totalEl.textContent = money(total);
    if (badge) badge.textContent = count;
    drawer.classList.toggle('has-items', ids.length > 0);
    const msg = `Hola, deseo hacer el siguiente pedido:\n${lines.join('\n')}\n\nTotal: ${money(total)}`;
    sendBtn.href = `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;
    save();
  }

  // 5. Acciones
  const add = id => {
    if (!catalog[id]) return;
    cart[id] = (cart[id] || 0) + 1;
    render();
    showToast(`✔ ${catalog[id].name} añadido (${cart[id]})`);
  };
  const open = () => drawer.classList.add('open');
  const close = () => drawer.classList.remove('open');

  document.addEventListener('click', e => {
    const addLink = e.target.closest('a[href^="#carrito-"]');
    if (addLink) { e.preventDefault(); add(addLink.getAttribute('href').replace('#carrito-', '')); return; }
    if (e.target.closest('.cart-btn')) { e.preventDefault(); open(); return; }
    if (e.target.closest('[data-close]')) { close(); return; }
    const b = e.target.closest('[data-act]');
    if (b) {
      const id = b.dataset.id;
      if (b.dataset.act === 'inc') cart[id]++;
      if (b.dataset.act === 'dec' && --cart[id] <= 0) delete cart[id];
      if (b.dataset.act === 'del') delete cart[id];
      render();
    }
  });
  drawer.querySelector('#cart-clear').addEventListener('click', () => { cart = {}; render(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  // 6. Buscador
  const input = document.querySelector('.search-box input');
  if (input) {
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      document.querySelectorAll('.categoria-seccion').forEach(sec => {
        let visibles = 0;
        sec.querySelectorAll('article').forEach(a => {
          const show = !q || a.textContent.toLowerCase().includes(q);
          a.style.display = show ? '' : 'none';
          if (show) visibles++;
        });
        sec.style.display = visibles ? '' : 'none';
      });
    });
  }

  render();
})();
