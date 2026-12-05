
(() => {
    const KEY = 'magnifica_cart';
    const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=80';

    const categories = [
        { id: 'salados', name: 'Panes Salados', key: 'panes salados' },
        { id: 'dulces', name: 'Pan Dulce Tradicional', key: 'pan dulce tradicional' },
        { id: 'reposteria', name: 'Galletas y Repostería', key: 'galletas y reposteria' },
        { id: 'pasteles', name: 'Pasteles', key: 'pasteles' }
    ];

    const money = value => '$' + Number(value || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + ' MXN';

    const normalize = value => String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);

    const imageURL = value => {
        const image = String(value || '').trim();

        if (!image) return DEFAULT_IMAGE;
        if (/^https?:\/\//i.test(image)) return image;

        return '/' + image.replace(/^\/+/, '');
    };

    const $ = id => document.getElementById(id);

    const catalogContainer = $('catalogo-productos');
    const modalsContainer = $('contenedor-modales-productos');
    const authContainer = $('contenedor-autenticacion');
    const checkoutContainer = $('contenedor-checkout');
    const confirmationContainer = $('contenedor-confirmacion');

    let products = [];
    const catalog = new Map();
    let cart = {};
    let currentUser = null;
    let pendingCheckout = false;
    let checkoutBusy = false;
    let state = { category: '' };
    let pendingOrderData = null;
    let cachedOrders = [];
    let ordersView = 'active';

    try {
        cart = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (error) {
        cart = {};
    }

    const drawer = document.createElement('div');
    drawer.id = 'cart-drawer';

    drawer.innerHTML = `
        <div class="cart-backdrop" data-close-cart></div>

        <aside class="cart-panel">
            <div class="cart-head">
                <div class="cart-head-title">
                    <h3><i class="fa-solid fa-basket-shopping"></i> Mi carrito</h3>
                    <p>Revisa tus productos antes de continuar</p>
                </div>
                <button data-close-cart aria-label="Cerrar">✕</button>
            </div>

            <div class="cart-items"></div>

            <div class="cart-foot">
                <div class="cart-foot-summary">
                    <div class="cart-total">
                        <span>Subtotal de productos</span>
                        <strong id="cart-total">$0.00 MXN</strong>
                    </div>
                    <p><i class="fa-solid fa-circle-info"></i> El costo de entrega se calculará durante el proceso de compra.</p>
                </div>

                <button id="cart-checkout" class="cart-checkout">
                    Realizar pedido
                </button>

                <button id="cart-clear" class="cart-clear">
                    Vaciar carrito
                </button>
            </div>
        </aside>
    `;

    document.body.appendChild(drawer);

    const toast = document.createElement('div');
    toast.className = 'cart-toast';
    document.body.appendChild(toast);

    let toastTimer;

    function showToast(message) {
        toast.textContent = message;
        toast.classList.add('show');

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 2000);
    }

    const itemsBox = drawer.querySelector('.cart-items');
    const totalEl = drawer.querySelector('#cart-total');
    const badge = $('cart-count');

    function saveCart() {
        localStorage.setItem(KEY, JSON.stringify(cart));
    }

    function cartDetails() {
        return Object.entries(cart)
            .filter(([id, quantity]) => catalog.has(id) && Number(quantity) > 0)
            .map(([id, quantity]) => ({
                product: catalog.get(id),
                quantity: Number(quantity)
            }));
    }

    function cartSubtotal() {
        return cartDetails().reduce(
            (total, item) => total + item.product.price * item.quantity,
            0
        );
    }

    function renderCart() {
        const items = cartDetails();

        let count = 0;

        itemsBox.innerHTML = items.length
            ? items.map(({ product, quantity }) => {
                const subtotal = product.price * quantity;
                count += quantity;

                return `
                    <div class="cart-item">
                        <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}">

                        <div class="cart-info">
                            <b>${escapeHTML(product.name)}</b>
                            <small class="cart-category">${escapeHTML(product.category || 'Panadería')}</small>
                            <small>${money(product.price)} por pieza</small>

                            <div class="cart-qty">
                                <button data-act="dec" data-id="${escapeHTML(product.id)}">−</button>
                                <span>${quantity}</span>
                                <button data-act="inc" data-id="${escapeHTML(product.id)}">+</button>
                                <button data-act="del" data-id="${escapeHTML(product.id)}" class="cart-del" aria-label="Eliminar">🗑</button>
                            </div>
                        </div>

                        <div class="cart-sub">${money(subtotal)}</div>
                    </div>
                `;
            }).join('')
            : `
                <div class="cart-empty-state">
                    <i class="fa-solid fa-basket-shopping"></i>
                    <h4>Tu carrito está vacío</h4>
                    <p>Agrega tus panes y productos favoritos para comenzar tu pedido.</p>
                    <button type="button" data-close-cart>Explorar productos</button>
                </div>
            `;

        totalEl.textContent = money(cartSubtotal());

        if (badge) badge.textContent = String(count);

        drawer.classList.toggle('has-items', items.length > 0);

        $('cart-checkout').disabled = items.length === 0;

        saveCart();
    }

    function addProduct(id) {
        const product = catalog.get(id);

        if (!product) return;

        cart[id] = (Number(cart[id]) || 0) + 1;

        renderCart();
        showToast(`${product.name} añadido al carrito`);
    }

    function closeDrawer() {
        drawer.classList.remove('open');
    }

    function createCard(product) {
        return `
            <article data-product-id="${escapeHTML(product.id)}">

                ${product.tag
                    ? `<div class="etiqueta-oferta">${escapeHTML(product.tag)}</div>`
                    : ''
                }

                <a href="#modal-${escapeHTML(product.id)}" class="img-link">
                    <img
                        src="${escapeHTML(product.image)}"
                        alt="${escapeHTML(product.name)}"
                        class="producto-imagen"
                        loading="lazy"
                    >
                </a>

                <div class="info-producto">
                    <div>
                        <h4>${escapeHTML(product.name)}</h4>
                        <p>${escapeHTML(product.description)}</p>
                    </div>

                    <div>
                        <span class="precio">${money(product.price)}</span>

                        <div class="botones-card">
                            <a href="#modal-${escapeHTML(product.id)}" class="btn-comprar">
                                Detalle
                            </a>

                            <a href="#carrito-${escapeHTML(product.id)}" class="btn-carrito-card">
                                <i class="fa-solid fa-cart-plus"></i> Añadir
                            </a>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }

    function createModal(product) {
        return `
            <div class="modal-overlay" id="modal-${escapeHTML(product.id)}">

                <div class="modal-container">
                    <a href="#productos" class="modal-close" aria-label="Cerrar">
                        <i class="fa-solid fa-xmark"></i>
                    </a>

                    <img
                        src="${escapeHTML(product.image)}"
                        alt="${escapeHTML(product.name)}"
                        class="modal-img producto-imagen"
                    >

                    <div class="modal-body">
                        <h3 class="modal-title">${escapeHTML(product.name)}</h3>
                        <div class="modal-price">${money(product.price)}</div>
                        <p class="modal-desc">${escapeHTML(product.description)}</p>

                        <a
                            href="#carrito-${escapeHTML(product.id)}"
                            class="btn-comprar"
                            style="width:100%;text-align:center;display:block;padding:10px;"
                        >
                            <i class="fa-solid fa-cart-plus"></i>
                            Añadir al carrito
                        </a>
                    </div>
                </div>
            </div>
        `;
    }

    function renderCatalog() {
        const groups = categories.map(category => ({
            ...category,
            products: products.filter(product => product.categoryKey === category.key)
        })).filter(group => group.products.length > 0);

        catalogContainer.innerHTML = groups.map(group => `
            <div
                id="${group.id}"
                class="categoria-seccion"
                data-category-section="${group.key}"
            >
                <h2 class="categoria-titulo">${group.name}</h2>

                <div class="grid-productos">
                    ${group.products.map(createCard).join('')}
                </div>
            </div>
        `).join('');

        modalsContainer.innerHTML = products.map(createModal).join('');

        $('catalogo-vacio').hidden = products.length > 0;

        applyFilters();
    }

    function applyFilters() {
        const query = normalize($('buscador-productos')?.value || '');
        const sections = catalogContainer.querySelectorAll('.categoria-seccion');

        let visibleCount = 0;

        sections.forEach(section => {
            let sectionCount = 0;

            section.querySelectorAll('article').forEach(article => {
                const matchText = normalize(article.textContent).includes(query);
                const matchCategory = !state.category ||
                    section.dataset.categorySection === state.category;

                const visible = matchText && matchCategory;

                article.style.display = visible ? '' : 'none';

                if (visible) {
                    sectionCount++;
                    visibleCount++;
                }
            });

            section.style.display = sectionCount ? '' : 'none';
        });

        $('catalogo-vacio').hidden = visibleCount > 0;
    }

    async function loadProducts() {
        try {
            const response = await fetch('/api/productos', {
                cache: 'no-store'
            });

            if (!response.ok) {
                throw new Error(`Error HTTP ${response.status}`);
            }

            const data = await response.json();

            if (!Array.isArray(data)) {
                throw new Error('La API no devolvió una lista de productos');
            }

            products = data.map(item => {
                const id = String(item._id || item.id || '');

                if (!id) return null;

                return {
                    id,
                    name: String(item.nombre || 'Producto'),
                    category: String(item.categoria || ''),
                    categoryKey: normalize(item.categoria),
                    description: String(item.descripcion || ''),
                    price: Number(item.precio || 0),
                    image: imageURL(item.imagen),
                    tag: String(item.etiqueta || '')
                };
            }).filter(Boolean);

            catalog.clear();

            products.forEach(product => catalog.set(product.id, product));

            Object.keys(cart).forEach(id => {
                if (!catalog.has(id) || Number(cart[id]) <= 0) {
                    delete cart[id];
                }
            });

            renderCatalog();
            renderCart();

            console.log(`${products.length} productos cargados desde MongoDB`);

        } catch (error) {
            console.error('Error al cargar productos:', error);

            catalogContainer.innerHTML = `
                <div class="flow-error">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    <h3>No se pudieron cargar los productos</h3>
                    <p>Comprueba la conexión con el servidor.</p>
                    <button onclick="location.reload()" class="flow-primary">
                        Intentar nuevamente
                    </button>
                </div>
            `;
        }
    }

    function updateAccountButton() {
        const label = $('estado-cuenta');

        if (label) {
            label.textContent = currentUser
                ? currentUser.nombre.split(' ')[0]
                : 'Mi cuenta';
        }
    }

    
function showAuth(mode = 'login', message = '') {
    authContainer.innerHTML = `
        <div class="flow-overlay is-open">
            <section class="flow-card">

                <button type="button" class="flow-close" data-close-auth>
                    ×
                </button>

                <div class="flow-heading">
                    <i class="fa-solid fa-user-circle"></i>
                    <h2>${mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
                    <p>Panadería La Magnífica</p>
                </div>

                <div class="flow-tabs">
                    <button type="button" data-auth-mode="login"
                        class="${mode === 'login' ? 'active' : ''}">
                        Iniciar sesión
                    </button>

                    <button type="button" data-auth-mode="register"
                        class="${mode === 'register' ? 'active' : ''}">
                        Registrarme
                    </button>
                </div>

                <div class="flow-message" role="alert">${escapeHTML(message)}</div>

                ${mode === 'login' ? `
                    <form id="login-form" class="flow-form">

                        <label>Correo electrónico</label>
                        <input type="email" name="email" required autocomplete="email">

                        <label>Contraseña</label>
                        <input type="password" name="password" required autocomplete="current-password">

                        <button class="flow-primary" type="submit">
                            Iniciar sesión
                        </button>
                    </form>
                ` : `
                    <form id="register-form" class="flow-form">

                        <label>Nombre completo</label>
                        <input type="text" name="nombre" required maxlength="100" autocomplete="name">
                        <small class="field-help">Ingresa tu nombre completo.</small>

                        <label>Correo electrónico</label>
                        <input type="email" name="email" required autocomplete="email">
                        <small class="field-help">Utiliza un correo al que tengas acceso.</small>

                        <label>Teléfono</label>
                        <input type="tel" name="telefono" maxlength="20" autocomplete="tel">
                        <small class="field-help">Este dato es opcional.</small>

                        <label>Contraseña</label>
                        <input
                            type="password"
                            name="password"
                            id="register-password"
                            minlength="8"
                            required
                            autocomplete="new-password"
                        >

                        <small id="register-password-help" class="field-help">
                            Debe tener al menos 8 caracteres, una mayúscula,
                            una minúscula y un número.
                        </small>

                        <label>Confirmar contraseña</label>
                        <input
                            type="password"
                            name="confirmPassword"
                            id="register-confirm-password"
                            minlength="8"
                            required
                            autocomplete="new-password"
                        >

                        <small id="register-confirm-help" class="field-help">
                            Repite exactamente la contraseña anterior.
                        </small>

                        <button class="flow-primary" type="submit" disabled>
                            Crear cuenta
                        </button>

                    </form>
                `}
            </section>
        </div>
    `;

    validatePasswordFields();
}


function validatePasswordFields() {
    const password = $('register-password');
    const confirmation = $('register-confirm-password');
    const submit = $('register-form')?.querySelector('button[type="submit"]');

    if (!password || !confirmation || !submit) return;

    const value = password.value;

    const checks = {
        length: value.length >= 8,
        upper: /[A-Z]/.test(value),
        lower: /[a-z]/.test(value),
        number: /[0-9]/.test(value)
    };

    const validPassword = Object.values(checks).every(Boolean);
    const validConfirmation = value.length > 0 &&
        value === confirmation.value;

    const passwordHelp = $('register-password-help');
    const confirmationHelp = $('register-confirm-help');

    passwordHelp.textContent = validPassword
        ? '✓ Contraseña válida.'
        : 'Debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.';

    passwordHelp.className = validPassword
        ? 'field-help valid'
        : 'field-help invalid';

    if (!confirmation.value) {
        confirmationHelp.textContent = 'Repite exactamente la contraseña anterior.';
    } else {
        confirmationHelp.textContent = validConfirmation
            ? '✓ Las contraseñas coinciden.'
            : 'Las contraseñas no coinciden.';
    }

    confirmationHelp.className = validConfirmation
        ? 'field-help valid'
        : 'field-help invalid';

    submit.disabled = !validPassword || !validConfirmation;
}


    
function showProfile() {
    ordersView = 'active';
    if (!currentUser) {
        showAuth('login');
        return;
    }

    authContainer.innerHTML = `
        <div class="flow-overlay is-open">
            <section class="flow-card flow-card-wide">

                <button type="button" class="flow-close" data-close-auth>
                    ×
                </button>

                <div class="flow-heading">
                    <i class="fa-solid fa-circle-user"></i>
                    <h2>Mi perfil</h2>
                    <p>Bienvenido, ${escapeHTML(currentUser.nombre)}</p>
                </div>

                <div class="profile-info">
                    <h3>Información de mi cuenta</h3>

                    <p><strong>Nombre:</strong> ${escapeHTML(currentUser.nombre)}</p>
                    <p><strong>Correo:</strong> ${escapeHTML(currentUser.email)}</p>
                    <p><strong>Teléfono:</strong> ${escapeHTML(currentUser.telefono || 'No registrado')}</p>
                </div>

                <div class="profile-orders">
                    <div class="profile-orders-heading">
                        <h3>
                            <i class="fa-solid fa-receipt"></i>
                            Mis compras
                        </h3>

                        <button type="button" data-refresh-orders>
                            <i class="fa-solid fa-rotate"></i> Actualizar
                        </button>
                    </div>

                    <div class="orders-tabs" role="tablist" aria-label="Secciones de pedidos">
                        <button type="button" class="active" data-order-view="active" role="tab" aria-selected="true">
                            <i class="fa-solid fa-box"></i> Pedidos activos
                            <span id="active-orders-count">0</span>
                        </button>
                        <button type="button" data-order-view="history" role="tab" aria-selected="false">
                            <i class="fa-solid fa-clock-rotate-left"></i> Historial de compras
                        </button>
                    </div>

                    <div id="my-orders-content">
                        <p class="orders-loading">Cargando tus pedidos...</p>
                    </div>
                </div>

                <button type="button" class="flow-primary" data-logout>
                    <i class="fa-solid fa-right-from-bracket"></i>
                    Cerrar sesión
                </button>

            </section>
        </div>
    `;

    loadMyOrders();
}


function formatOrderDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return 'Fecha no disponible';
    }

    return date.toLocaleString('es-MX', {
        dateStyle: 'long',
        timeStyle: 'short'
    });
}

function renderMyOrders(orders) {
    const container = $('my-orders-content');
    if (!container) return;

    cachedOrders = Array.isArray(orders) ? orders : [];

    const activeOrders = cachedOrders.filter(order => !order.archivado);
    const historyOrders = cachedOrders.filter(order => Boolean(order.archivado));
    const count = $('active-orders-count');
    if (count) count.textContent = String(activeOrders.length);

    document.querySelectorAll('[data-order-view]').forEach(button => {
        const selected = button.dataset.orderView === ordersView;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', String(selected));
    });

    const visibleOrders = ordersView === 'history' ? historyOrders : activeOrders;

    if (!visibleOrders.length) {
        container.innerHTML = ordersView === 'history' ? `
            <div class="orders-empty">
                <i class="fa-solid fa-clock-rotate-left"></i>
                <h4>Tu historial está vacío</h4>
                <p>Los pedidos que archives desde Pedidos activos aparecerán aquí. Se conservarán todos sus datos.</p>
            </div>
        ` : `
            <div class="orders-empty">
                <i class="fa-solid fa-bag-shopping"></i>
                <h4>No tienes pedidos activos</h4>
                <p>Cuando realices una compra aparecerá aquí para que puedas consultar su estado.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = visibleOrders.map(order => {
        const paid = String(order.estado || '').toLowerCase().includes('pagado');
        const productsHTML = (order.productos || []).map(item => `
            <div class="order-product">
                <span>${Number(item.cantidad)} × ${escapeHTML(item.nombre)}</span>
                <strong>${money(item.subtotal)}</strong>
            </div>
        `).join('');

        const address = order.direccion;
        const addressText = address ? [
            address.calle,
            address.numeroExterior,
            address.numeroInterior,
            address.colonia,
            address.municipio,
            address.estado,
            address.codigoPostal
        ].filter(Boolean).join(', ') : '';

        const archiveButton = ordersView === 'active' ? `
            <button type="button" class="order-archive-btn" data-archive-order="${escapeHTML(order._id)}">
                <i class="fa-solid fa-box-archive"></i> Pasar al historial
            </button>
        ` : `
            <div class="order-archived-note"><i class="fa-solid fa-circle-check"></i> Compra archivada</div>
        `;

        return `
            <article class="profile-order">
                <div class="profile-order-header">
                    <div>
                        <span class="order-label">Orden</span>
                        <strong>${escapeHTML(order.numeroOrden)}</strong>
                    </div>
                    <span class="order-status ${paid ? 'status-paid' : 'status-pending'}">
                        ${escapeHTML(order.estado || 'Sin estado')}
                    </span>
                </div>

                <div class="profile-order-info">
                    <div><span>Fecha</span><strong>${formatOrderDate(order.fechaCreacion)}</strong></div>
                    <div><span>Entrega</span><strong>${order.tipoEntrega === 'domicilio' ? 'A domicilio' : 'Recoger en tienda'}</strong></div>
                    <div><span>Pago</span><strong>${escapeHTML(order.metodoPago || 'No especificado')}</strong></div>
                    <div><span>Estado del pago</span><strong class="${paid ? 'status-paid' : 'status-pending'}">${paid ? 'Pagado' : 'Pendiente de pago'}</strong></div>
                </div>

                ${addressText ? `
                    <div class="profile-order-address">
                        <strong>Dirección de entrega:</strong>
                        <p>${escapeHTML(addressText)}</p>
                        ${address.referencias ? `<small>Referencias: ${escapeHTML(address.referencias)}</small>` : ''}
                    </div>
                ` : ''}

                <details class="profile-order-details">
                    <summary>Ver productos y detalles</summary>
                    <div class="order-products">${productsHTML}</div>
                    <div class="order-total-line"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>
                    <div class="order-total-line"><span>Envío</span><strong>${money(order.costoEnvio)}</strong></div>
                    <div class="order-total-final"><span>Total de la compra</span><strong>${money(order.total)}</strong></div>
                </details>

                <div class="order-card-actions">${archiveButton}</div>
            </article>
        `;
    }).join('');
}

async function loadMyOrders() {
    const container = $('my-orders-content');
    if (!container) return;

    container.innerHTML = '<p class="orders-loading">Consultando tus pedidos...</p>';

    try {
        const response = await fetch('/api/pedidos/mis-pedidos', {
            credentials: 'same-origin',
            cache: 'no-store'
        });

        if (response.status === 401) {
            currentUser = null;
            updateAccountButton();
            showAuth('login', 'Tu sesión expiró. Inicia sesión nuevamente.');
            return;
        }

        if (!response.ok) throw new Error('No se pudieron consultar tus pedidos.');

        const orders = await response.json();
        if (!Array.isArray(orders)) throw new Error('La respuesta de pedidos no es válida.');

        renderMyOrders(orders);
    } catch (error) {
        console.error('Error al consultar pedidos:', error);
        container.innerHTML = `
            <div class="orders-empty">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <p>${escapeHTML(error.message)}</p>
                <button type="button" data-refresh-orders>Intentar nuevamente</button>
            </div>
        `;
    }
}

async function archiveOrder(orderId, button) {
    if (!orderId || button?.disabled) return;

    if (!window.confirm('¿Quieres pasar este pedido al historial de compras? El pedido no se eliminará.')) return;

    if (button) {
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Archivando...';
    }

    try {
        const response = await fetch(`/api/pedidos/${encodeURIComponent(orderId)}/archivar`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' }
        });
        const result = await response.json();

        if (response.status === 401) {
            currentUser = null;
            updateAccountButton();
            showAuth('login', 'Tu sesión expiró. Inicia sesión nuevamente.');
            return;
        }
        if (!response.ok) throw new Error(result.mensaje || 'No se pudo archivar el pedido.');

        const order = cachedOrders.find(item => String(item._id) === String(orderId));
        if (order) {
            order.archivado = true;
            order.fechaArchivado = result.fechaArchivado || new Date().toISOString();
        }

        renderMyOrders(cachedOrders);
        showToast('Pedido enviado al historial');
    } catch (error) {
        showToast(error.message);
        if (button) {
            button.disabled = false;
            button.innerHTML = '<i class="fa-solid fa-box-archive"></i> Pasar al historial';
        }
    }
}

    async function checkSession() {
        try {
            const response = await fetch('/api/auth/me', {
                credentials: 'same-origin'
            });

            if (!response.ok) {
                currentUser = null;
                updateAccountButton();
                return;
            }

            const data = await response.json();
            currentUser = data.usuario || null;

        } catch (error) {
            currentUser = null;
        }

        updateAccountButton();
    }

    async function authenticate(form, endpoint) {
        const submit = form.querySelector('button[type="submit"]');
        const message = authContainer.querySelector('.flow-message');

        submit.disabled = true;
        submit.textContent = 'Procesando...';

        try {
            const body = Object.fromEntries(new FormData(form).entries());

            const response = await fetch(`/api/auth/${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify(body)
            });
            if (endpoint === 'register') {
    const validPassword =
        body.password.length >= 8 &&
        /[A-Z]/.test(body.password) &&
        /[a-z]/.test(body.password) &&
        /[0-9]/.test(body.password);

    if (!validPassword || body.password !== body.confirmPassword) {
        message.textContent = !validPassword
            ? 'La contraseña no cumple los requisitos.'
            : 'Las contraseñas no coinciden.';

        submit.disabled = false;
        submit.textContent = 'Crear cuenta';
        return;
    }
}

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.mensaje || 'No se pudo completar la solicitud');
            }

            currentUser = data.usuario;
            updateAccountButton();

            authContainer.innerHTML = '';

            showToast(data.mensaje);

            if (pendingCheckout) {
                pendingCheckout = false;
                showCheckout('delivery');
            } else {
                showProfile();
            }

        } catch (error) {
            message.textContent = error.message;
            submit.disabled = false;
            submit.textContent = endpoint === 'login'
                ? 'Iniciar sesión'
                : 'Crear cuenta';
        }
    }

    function openAccount() {
        if (currentUser) {
            showProfile();
        } else {
            showAuth('login');
        }
    }

    function summaryHTML(includeShipping = false) {
        const items = cartDetails();
        const subtotal = cartSubtotal();
        const shipping = includeShipping ? 100 : 0;

        return `
            <div class="checkout-summary">
                <div class="checkout-summary-heading">
                    <div>
                        <span>LA MAGNÍFICA</span>
                        <h3>Resumen de tu compra</h3>
                    </div>
                    <i class="fa-solid fa-receipt"></i>
                </div>

                ${items.map(({ product, quantity }) => `
                    <div class="checkout-line">
                        <span>${quantity} × ${escapeHTML(product.name)}</span>
                        <strong>${money(product.price * quantity)}</strong>
                    </div>
                `).join('')}

                <div class="checkout-line">
                    <span>Subtotal</span>
                    <strong>${money(subtotal)}</strong>
                </div>

                <div class="checkout-line">
                    <span>Envío</span>
                    <strong>${money(shipping)}</strong>
                </div>

                <div class="checkout-total">
                    <span>Total</span>
                    <strong>${money(subtotal + shipping)}</strong>
                </div>
            </div>
        `;
    }
function validateLuhn(number) {
    let sum = 0;
    let alternate = false;

    for (let i = number.length - 1; i >= 0; i--) {
        let digit = Number(number[i]);

        if (alternate) {
            digit *= 2;

            if (digit > 9) {
                digit -= 9;
            }
        }

        sum += digit;
        alternate = !alternate;
    }

    return sum % 10 === 0;
}

function detectCardBrand(number) {
    if (/^4/.test(number)) return 'Visa';

    if (/^(5[1-5]|2(2[2-9]|[3-6][0-9]|7[01]|720))/.test(number)) {
        return 'Mastercard';
    }

    if (/^3[47]/.test(number)) return 'American Express';

    return 'Tarjeta';
}

function validateCard(form) {
    const name = form.elements.nombreTitular.value.trim();
    const number = form.elements.numeroTarjeta.value.replace(/\s/g, '');
    const expiry = form.elements.vencimiento.value.trim();
    const cvv = form.elements.cvv.value.trim();

    const errors = [];

    if (!/^[\p{L}][\p{L}\s'-]{1,59}$/u.test(name)) {
        errors.push('Escribe el nombre del titular correctamente.');
    }

    if (
        !/^\d{13,19}$/.test(number) ||
        !validateLuhn(number)
    ) {
        errors.push('El número de tarjeta no es válido.');
    }

    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        errors.push('Escribe una fecha válida en formato MM/AA.');
    } else {
        const [month, year] = expiry.split('/').map(Number);
        const fullYear = 2000 + year;
        const expiration = new Date(fullYear, month, 0, 23, 59, 59);

        if (expiration < new Date()) {
            errors.push('La tarjeta está vencida.');
        }
    }

    const expectedCVV = number.startsWith('34') ||
        number.startsWith('37') ? 4 : 3;

    if (!new RegExp(`^\\d{${expectedCVV}}$`).test(cvv)) {
        errors.push(`El código de seguridad debe tener ${expectedCVV} dígitos.`);
    }

    return {
        valid: errors.length === 0,
        errors,
        brand: detectCardBrand(number)
    };
}

    function showCheckout(stage = 'delivery') {
        if (!currentUser) {
            pendingCheckout = true;
            showAuth('login', 'Inicia sesión para continuar con tu pedido.');
            return;
        }

        if (!cartDetails().length) {
            showToast('Tu carrito está vacío');
            return;
        }

        checkoutBusy = false;

        checkoutContainer.innerHTML = `
            <div class="flow-overlay is-open">
                <section class="flow-card flow-card-wide">

                    <button type="button" class="flow-close" data-close-checkout>×</button>

                    <div class="flow-heading">
                        <i class="fa-solid fa-basket-shopping"></i>
                        <h2>Finalizar pedido</h2>
                        <p>Hola, ${escapeHTML(currentUser.nombre)}</p>
                    </div>

                    <div id="checkout-content"></div>

                </section>
            </div>
        `;

        renderCheckoutStage(stage);
    }

    function renderCheckoutStage(stage) {
        const content = $('checkout-content');

        if (!content) return;

        if (stage === 'delivery') {
            content.innerHTML = `
                <div class="flow-step"><span>01</span> Tu entrega <small>· Selección de modalidad</small></div>

                <h3 class="flow-subtitle">¿Cómo deseas recibir tu pedido?</h3>

                <div class="delivery-options">
                    <button type="button" class="delivery-option" data-delivery="tienda">
                        <i class="fa-solid fa-store"></i>
                        <strong>Recoger en tienda</strong>
                        <span>Sin costo de envío</span>
                    </button>

                    <button type="button" class="delivery-option" data-delivery="domicilio">
                        <i class="fa-solid fa-truck"></i>
                        <strong>Entrega a domicilio</strong>
                        <span>Envío de $100.00 MXN</span>
                    </button>
                </div>

                ${summaryHTML(false)}
            `;
        }

        if (stage === 'payment') {
            content.innerHTML = `
                <div class="flow-step"><span>02</span> Método de pago <small>· Recoger en tienda</small></div>

                <h3 class="flow-subtitle">Selecciona tu método de pago</h3>

                <div class="delivery-options">
                    <button type="button" class="delivery-option" data-payment="efectivo">
                        <i class="fa-solid fa-money-bill-wave"></i>
                        <strong>Efectivo</strong>
                        <span>Pagas al recoger tu pedido</span>
                    </button>

                    <button type="button" class="delivery-option" data-payment="tarjeta">
                        <i class="fa-solid fa-credit-card"></i>
                        <strong>Tarjeta</strong>
                        <span>Ingresa los datos de tu tarjeta</span>
                    </button>
                </div>

                ${summaryHTML(false)}

                <button type="button" class="flow-secondary" data-checkout-back="delivery">
                    Regresar
                </button>
            `;
        }

        if (stage === 'address') {
            const address = currentUser.direccion || {};

            content.innerHTML = `
                <div class="flow-step"><span>02</span> Dirección de entrega <small>· Datos de envío</small></div>

                <h3 class="flow-subtitle">¿Dónde entregamos tu pedido?</h3>

                <form id="address-form" class="flow-form flow-form-grid">

                    <div>
                        <label>Nombre del destinatario</label>
                        <input name="destinatario" required maxlength="100"
                               value="${escapeHTML(address.destinatario || currentUser.nombre)}">
                    </div>

                    <div>
                        <label>Teléfono de contacto</label>
                        <input name="telefono" type="tel" required maxlength="20"
                               value="${escapeHTML(address.telefono || currentUser.telefono || '')}">
                    </div>

                    <div class="form-full">
                        <label>Calle</label>
                        <input name="calle" required maxlength="120"
                               value="${escapeHTML(address.calle || '')}">
                    </div>

                    <div>
                        <label>Número exterior</label>
                        <input name="numeroExterior" required maxlength="20"
                               value="${escapeHTML(address.numeroExterior || '')}">
                    </div>

                    <div>
                        <label>Número interior (opcional)</label>
                        <input name="numeroInterior" maxlength="20"
                               value="${escapeHTML(address.numeroInterior || '')}">
                    </div>

                    <div>
                        <label>Colonia</label>
                        <input name="colonia" required maxlength="100"
                               value="${escapeHTML(address.colonia || '')}">
                    </div>

                    <div>
                        <label>Código postal</label>
                        <input name="codigoPostal" required maxlength="10"
                               value="${escapeHTML(address.codigoPostal || '')}">
                    </div>

                    <div>
                        <label>Municipio o alcaldía</label>
                        <input name="municipio" required maxlength="100"
                               value="${escapeHTML(address.municipio || '')}">
                    </div>

                    <div>
                        <label>Estado</label>
                        <input name="estado" required maxlength="100"
                               value="${escapeHTML(address.estado || '')}">
                    </div>

                    <div class="form-full">
                        <label>Referencias (opcional)</label>
                        <textarea name="referencias" rows="2" maxlength="300">${escapeHTML(address.referencias || '')}</textarea>
                    </div>

                    <div class="form-full">
                        ${summaryHTML(true)}
                    </div>

                    <div class="form-full flow-actions">
                        <button type="button" class="flow-secondary" data-checkout-back="delivery">
                            Regresar
                        </button>

                        <button type="submit" class="flow-primary">
                            Continuar al pago
                        </button>
                    </div>

                </form>
            `;
        }
    }

function renderCardForm() {
    const content = $('checkout-content');

    if (!content || !pendingOrderData) return;

    const includeShipping = pendingOrderData.tipoEntrega === 'domicilio';

    content.innerHTML = `
        <div class="flow-step"><span>03</span> Pago con tarjeta <small>· Demostración académica</small></div>

        <h3 class="flow-subtitle">Información de tu tarjeta</h3>

        <div class="card-preview">
            <div class="card-preview-top">
                <span>LA MAGNÍFICA</span>
                <i class="fa-solid fa-credit-card"></i>
            </div>

            <div class="card-preview-number" id="card-preview-number">
                •••• •••• •••• ••••
            </div>

            <div class="card-preview-bottom">
                <div>
                    <small>TITULAR</small>
                    <strong id="card-preview-name">NOMBRE DEL TITULAR</strong>
                </div>

                <div>
                    <small>VENCE</small>
                    <strong id="card-preview-expiry">MM/AA</strong>
                </div>
            </div>
        </div>

        <form id="card-form" class="flow-form">

            <label>Nombre del titular</label>
            <input
                type="text"
                name="nombreTitular"
                required
                maxlength="60"
                autocomplete="off"
                placeholder="Como aparece en la tarjeta"
            >

            <label>Número de tarjeta</label>
            <input
                type="text"
                name="numeroTarjeta"
                required
                inputmode="numeric"
                maxlength="23"
                autocomplete="off"
                placeholder="0000 0000 0000 0000"
            >
            <small id="card-brand" class="field-help">
                Visa, Mastercard o American Express
            </small>

            <div class="flow-form-grid">
                <div>
                    <label>Vencimiento</label>
                    <input
                        type="text"
                        name="vencimiento"
                        required
                        maxlength="5"
                        inputmode="numeric"
                        autocomplete="off"
                        placeholder="MM/AA"
                    >
                </div>

                <div>
                    <label>CVV</label>
                    <input
                        type="password"
                        name="cvv"
                        required
                        maxlength="4"
                        inputmode="numeric"
                        autocomplete="off"
                        placeholder="•••"
                    >
                </div>
            </div>

            <div id="card-errors" class="flow-message" role="alert"></div>

            <div class="card-demo-notice">
                <i class="fa-solid fa-shield-halved"></i>
                <span>
                    Formulario de demostración académica.
                    Utiliza exclusivamente datos ficticios.
                    No se realiza ningún cargo bancario.
                </span>
            </div>

            ${summaryHTML(includeShipping)}

            <div class="flow-actions">
                <button
                    type="button"
                    class="flow-secondary"
                    data-card-back
                >
                    Regresar
                </button>

                <button type="submit" class="flow-primary">
                    <i class="fa-solid fa-lock"></i>
                    Confirmar pago y pedido
                </button>
            </div>

        </form>
    `;
}
    
    async function submitOrder(data) {
        if (checkoutBusy) return;

        const button = checkoutContainer.querySelector(
    'button[data-payment], #address-form button[type="submit"], #card-form button[type="submit"]'
);
        checkoutBusy = true;

        if (button) {
            button.disabled = true;
            button.textContent = 'Registrando pedido...';
        }

        const items = cartDetails().map(({ product, quantity }) => ({
            productoId: product.id,
            cantidad: quantity
        }));

        try {
            const response = await fetch('/api/pedidos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    items,
                    ...data
                })
            });

            const result = await response.json();

            if (response.status === 401) {
                currentUser = null;
                updateAccountButton();
                checkoutContainer.innerHTML = '';
                pendingCheckout = true;
                showAuth('login', 'Tu sesión terminó. Inicia sesión para continuar.');
                return;
            }

            if (!response.ok) {
                throw new Error(result.mensaje || 'No se pudo registrar el pedido');
            }

            cart = {};
            saveCart();
            renderCart();

            checkoutContainer.innerHTML = '';

            showConfirmation(result.pedido);

        } catch (error) {
            showToast(error.message);

            if (button) {
                button.disabled = false;
                button.textContent = data.tipoEntrega === 'domicilio'
                    ? 'Confirmar pedido'
                    : 'Confirmar pago';
            }

        } finally {
            checkoutBusy = false;
        }
    }

    function showConfirmation(order) {
        const delivery = order.tipoEntrega === 'tienda'
            ? 'Recoger en tienda'
            : 'Entrega a domicilio';

        const statusClass = order.estado === 'Pendiente de pago'
            ? 'status-pending'
            : 'status-paid';

        confirmationContainer.innerHTML = `
            <div class="flow-overlay is-open">
                <section class="flow-card flow-card-wide">

                    <div class="confirmation-icon">
                        <i class="fa-solid fa-circle-check"></i>
                    </div>

                    <div class="flow-heading">
                        <h2>¡Pedido registrado!</h2>
                        <p>Gracias por comprar en La Magnífica.</p>
                    </div>

                    <div class="order-number">
                        <span>Número de orden</span>
                        <strong>${escapeHTML(order.numeroOrden)}</strong>
                    </div>

                    <div class="order-details">
                        <div><span>Cliente</span><strong>${escapeHTML(order.cliente.nombre)}</strong></div>
                        <div><span>Entrega</span><strong>${delivery}</strong></div>
                        <div><span>Método de pago</span><strong>${escapeHTML(order.metodoPago)}</strong></div>
                        <div><span>Estado</span><strong class="${statusClass}">${escapeHTML(order.estado)}</strong></div>
                    </div>

                    <div class="checkout-summary">
                        <h3>Productos</h3>

                        ${order.productos.map(item => `
                            <div class="checkout-line">
                                <span>${item.cantidad} × ${escapeHTML(item.nombre)}</span>
                                <strong>${money(item.subtotal)}</strong>
                            </div>
                        `).join('')}

                        <div class="checkout-line">
                            <span>Subtotal</span>
                            <strong>${money(order.subtotal)}</strong>
                        </div>

                        <div class="checkout-line">
                            <span>Envío</span>
                            <strong>${money(order.costoEnvio)}</strong>
                        </div>

                        <div class="checkout-total">
                            <span>Total</span>
                            <strong>${money(order.total)}</strong>
                        </div>
                    </div>

                    ${order.tipoEntrega === 'tienda' && order.estado === 'Pendiente de pago'
                        ? '<p class="flow-note">Recuerda pagar el importe al recoger tu pedido en tienda.</p>'
                        : ''
                    }

                    <button type="button" class="flow-primary" data-finish>
                        Volver al catálogo
                    </button>

                </section>
            </div>
        `;
    }

    async function loadSession() {
        await checkSession();
    }

    document.addEventListener('error', event => {
        const image = event.target;

        if (
            image instanceof HTMLImageElement &&
            image.classList.contains('producto-imagen') &&
            !image.dataset.fallback
        ) {
            image.dataset.fallback = 'true';
            image.src = DEFAULT_IMAGE;
        }
    }, true);

    document.addEventListener('click', async event => {
        const addLink = event.target.closest('a[href^="#carrito-"]');

        if (addLink) {
            event.preventDefault();

            const id = addLink.getAttribute('href').replace('#carrito-', '');

            addProduct(id);
            closeDrawer();

            if (location.hash.startsWith('#modal-')) {
                history.replaceState(null, '', location.pathname + location.search);
            }

            return;
        }

        if (event.target.closest('#btn-carrito')) {
            drawer.classList.add('open');
            return;
        }

        if (event.target.closest('#btn-cuenta')) {
            openAccount();
            return;
        }

        if (event.target.closest('[data-close-cart]')) {
            closeDrawer();
            return;
        }

        if (event.target.closest('[data-close-auth]')) {
            pendingCheckout = false;
            authContainer.innerHTML = '';
            return;
        }

        if (event.target.closest('[data-close-checkout]')) {
            checkoutContainer.innerHTML = '';
            return;
        }

        const authMode = event.target.closest('[data-auth-mode]');

        if (authMode) {
            showAuth(authMode.dataset.authMode);
            return;
        }

        if (event.target.closest('[data-logout]')) {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'same-origin'
            });

            currentUser = null;
            updateAccountButton();
            authContainer.innerHTML = '';
            showToast('Sesión cerrada correctamente');
            return;
        }

        const delivery = event.target.closest('[data-delivery]');

        if (delivery) {
            renderCheckoutStage(
                delivery.dataset.delivery === 'tienda'
                    ? 'payment'
                    : 'address'
            );
            return;
        }

       const payment = event.target.closest('[data-payment]');

if (payment) {
    if (payment.dataset.payment === 'efectivo') {
        pendingOrderData = null;

        await submitOrder({
            tipoEntrega: 'tienda',
            metodoPago: 'efectivo'
        });
    } else {
        pendingOrderData = {
            tipoEntrega: 'tienda',
            metodoPago: 'tarjeta'
        };

        renderCheckoutStage('card');
        renderCardForm();
    }

    return;
}
if (event.target.closest('[data-card-back]')) {
    renderCheckoutStage(
        pendingOrderData?.tipoEntrega === 'domicilio'
            ? 'address'
            : 'payment'
    );

    return;
}
        const back = event.target.closest('[data-checkout-back]');

        if (back) {
            renderCheckoutStage(back.dataset.checkoutBack);
            return;
        }

        if (event.target.closest('#cart-checkout')) {
            closeDrawer();

            if (!cartDetails().length) {
                showToast('Tu carrito está vacío');
                return;
            }

            if (!currentUser) {
                pendingCheckout = true;
                showAuth('login', 'Inicia sesión para poder realizar tu pedido.');
            } else {
                showCheckout('delivery');
            }

            return;
        }

        const action = event.target.closest('[data-act]');

        if (action) {
            const id = action.dataset.id;

            if (action.dataset.act === 'inc') {
                cart[id] = (Number(cart[id]) || 0) + 1;
            }

            if (action.dataset.act === 'dec') {
                cart[id] = (Number(cart[id]) || 0) - 1;

                if (cart[id] <= 0) delete cart[id];
            }

            if (action.dataset.act === 'del') {
                delete cart[id];
            }

            renderCart();
            return;
        }

        if (event.target.closest('#cart-clear')) {
            cart = {};
            renderCart();
            return;
        }

        if (event.target.closest('[data-finish]')) {
            confirmationContainer.innerHTML = '';
            document.getElementById('productos')?.scrollIntoView({
                behavior: 'smooth'
            });
            return;
        }
        const orderViewButton = event.target.closest('[data-order-view]');
        if (orderViewButton) {
            ordersView = orderViewButton.dataset.orderView === 'history' ? 'history' : 'active';
            renderMyOrders(cachedOrders);
            return;
        }

        const archiveButton = event.target.closest('[data-archive-order]');
        if (archiveButton) {
            await archiveOrder(archiveButton.dataset.archiveOrder, archiveButton);
            return;
        }

        if (event.target.closest('[data-refresh-orders]')) {
            await loadMyOrders();
            return;
        }

        const categoryLink = event.target.closest('.barra-categorias a');

        if (categoryLink) {
            event.preventDefault();

            const value = normalize(categoryLink.dataset.categoria || '');

            const category = categories.find(item =>
                item.key === value ||
                normalize(item.name) === value
            );

            state.category = category ? category.key : '';

            applyFilters();

            const target = category
                ? $(category.id)
                : $('productos');

            target?.scrollIntoView({ behavior: 'smooth' });
        }
    });

    document.addEventListener('submit', async event => {
        if (event.target.id === 'login-form') {
            event.preventDefault();
            await authenticate(event.target, 'login');
            return;
        }

        if (event.target.id === 'register-form') {
            event.preventDefault();
            await authenticate(event.target, 'register');
            return;
        }

        if (event.target.id === 'address-form') {
    event.preventDefault();

    const form = event.target;
    const address = Object.fromEntries(new FormData(form).entries());

    pendingOrderData = {
        tipoEntrega: 'domicilio',
        metodoPago: 'tarjeta',
        direccion: address
    };

    renderCheckoutStage('card');
    renderCardForm();

    return;
}
if (event.target.id === 'card-form') {
    event.preventDefault();

    const form = event.target;
    const result = validateCard(form);
    const errors = $('card-errors');

    if (!result.valid) {
        errors.textContent = result.errors.join(' ');
        return;
    }

    if (!pendingOrderData) {
        errors.textContent = 'No se encontró la información del pedido.';
        return;
    }

    errors.textContent = '';

    await submitOrder({
        ...pendingOrderData,
        metodoPago: 'tarjeta',
        pagoValidado: true
    });

    return;
}
    });

document.addEventListener('input', event => {
    if (
        event.target.id === 'register-password' ||
        event.target.id === 'register-confirm-password'
    ) {
        validatePasswordFields();
    }
    if (event.target.name === 'numeroTarjeta') {
    const input = event.target;
    const digits = input.value.replace(/\D/g, '').slice(0, 19);

    input.value = digits.replace(/(.{4})/g, '$1 ').trim();

    const brand = $('card-brand');
    if (brand) {
        brand.textContent = digits
            ? detectCardBrand(digits)
            : 'Visa, Mastercard o American Express';
    }

    const preview = $('card-preview-number');
    if (preview) {
        preview.textContent = input.value || '•••• •••• •••• ••••';
    }
}

if (event.target.name === 'vencimiento') {
    const input = event.target;
    const digits = input.value.replace(/\D/g, '').slice(0, 4);

    input.value = digits.length > 2
        ? digits.slice(0, 2) + '/' + digits.slice(2)
        : digits;

    const preview = $('card-preview-expiry');
    if (preview) {
        preview.textContent = input.value || 'MM/AA';
    }
}

if (event.target.name === 'nombreTitular') {
    const preview = $('card-preview-name');

    if (preview) {
        preview.textContent = event.target.value.trim().toUpperCase()
            || 'NOMBRE DEL TITULAR';
    }
}

if (event.target.name === 'cvv') {
    event.target.value = event.target.value.replace(/\D/g, '').slice(0, 4);
}
});

    $('form-busqueda').addEventListener('submit', event => {
        event.preventDefault();
        applyFilters();
    });

    $('buscador-productos').addEventListener('input', applyFilters);

    async function initialize() {
        renderCart();
        await Promise.all([
            loadProducts(),
            loadSession()
        ]);
    }
    

    initialize();
})();
