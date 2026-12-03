
(() => {
    const KEY = 'magnifica_cart';
    const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=80';

    const categories = [
        { id: 'salados', name: 'Panes Salados', key: 'panes salados' },
        { id: 'dulces', name: 'Pan Dulce Tradicional', key: 'pan dulce tradicional' },
        { id: 'reposteria', name: 'Galletas y Repostería', key: 'galletas y reposteria' },
        { id: 'pasteles', name: 'Pasteles', key: 'pasteles' }
    ];

    const money = n => '$' + Number(n || 0).toLocaleString('es-MX', {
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

    const catalogContainer = document.getElementById('catalogo-productos') ||
        document.getElementById('productos');

    const modalsContainer =
        document.getElementById('contenedor-modales-productos') ||
        document.body;

    if (!catalogContainer) {
        console.error('No se encontró el contenedor del catálogo.');
        return;
    }

    let products = [];
    const catalog = new Map();
    let cart = {};

    try {
        cart = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (error) {
        cart = {};
    }

    const drawer = document.createElement('div');
    drawer.id = 'cart-drawer';

    drawer.innerHTML = `
        <div class="cart-backdrop" data-close></div>

        <aside class="cart-panel">
            <div class="cart-head">
                <h3>🛒 Tu pedido</h3>
                <button data-close aria-label="Cerrar">✕</button>
            </div>

            <div class="cart-items"></div>

            <div class="cart-foot">
                <div class="cart-total">
                    <span>Total</span>
                    <strong id="cart-total">$0.00 MXN</strong>
                </div>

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

    const showToast = message => {
        toast.textContent = message;
        toast.classList.add('show');

        clearTimeout(toastTimer);

        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 1800);
    };

    const itemsBox = drawer.querySelector('.cart-items');
    const totalEl = drawer.querySelector('#cart-total');
    const badge = document.getElementById('cart-count');

    const saveCart = () => {
        try {
            localStorage.setItem(KEY, JSON.stringify(cart));
        } catch (error) {
            console.error('No se pudo guardar el carrito:', error);
        }
    };

    function renderCart() {
        const ids = Object.keys(cart).filter(id =>
            catalog.has(id) && Number(cart[id]) > 0
        );

        let total = 0;
        let count = 0;

        itemsBox.innerHTML = ids.length
            ? ids.map(id => {
                const product = catalog.get(id);
                const quantity = Number(cart[id]);
                const subtotal = product.price * quantity;

                total += subtotal;
                count += quantity;

                return `
                    <div class="cart-item">
                        <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}">

                        <div class="cart-info">
                            <b>${escapeHTML(product.name)}</b>
                            <small>${money(product.price)} c/u</small>

                            <div class="cart-qty">
                                <button data-act="dec" data-id="${escapeHTML(id)}">−</button>
                                <span>${quantity}</span>
                                <button data-act="inc" data-id="${escapeHTML(id)}">+</button>
                                <button data-act="del" data-id="${escapeHTML(id)}" class="cart-del" aria-label="Quitar">🗑</button>
                            </div>
                        </div>

                        <div class="cart-sub">${money(subtotal)}</div>
                    </div>
                `;
            }).join('')
            : '<p class="cart-empty">Tu carrito está vacío.</p>';

        totalEl.textContent = money(total);

        if (badge) badge.textContent = count;

        drawer.classList.toggle('has-items', ids.length > 0);

        saveCart();
    }

    function addProduct(id) {
        const product = catalog.get(id);

        if (!product) return;

        cart[id] = (Number(cart[id]) || 0) + 1;

        renderCart();
        showToast(`✔ ${product.name} añadido (${cart[id]})`);
    }

    function closeModal() {
        if (window.location.hash.startsWith('#modal-')) {
            window.location.hash = 'productos';
        }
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

                        <p class="modal-desc">
                            ${escapeHTML(product.description)}
                        </p>

                        <a
                            href="#carrito-${escapeHTML(product.id)}"
                            class="btn-comprar"
                            style="width:100%; text-align:center; display:block; padding:10px;"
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
        const groups = categories.map(category => {
            const groupProducts = products.filter(product =>
                product.categoryKey === category.key
            );

            return {
                ...category,
                products: groupProducts
            };
        }).filter(group => group.products.length > 0);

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

        modalsContainer.innerHTML = products
            .map(createModal)
            .join('');

        const emptyMessage = document.getElementById('catalogo-vacio');

        if (emptyMessage) emptyMessage.hidden = products.length > 0;

        const loading = catalogContainer.querySelector('.catalogo-cargando');

        if (loading) loading.remove();

        applyFilters();
    }

    function applyFilters() {
        const input = document.querySelector('.search-box input');
        const query = normalize(input?.value || '');

        const sections = catalogContainer.querySelectorAll('.categoria-seccion');

        let visibleProducts = 0;

        sections.forEach(section => {
            let visibleInSection = 0;

            section.querySelectorAll('article').forEach(article => {
                const matchesSearch = normalize(article.textContent).includes(query);
                const matchesCategory =
                    !state.category || section.dataset.categorySection === state.category;

                const visible = matchesSearch && matchesCategory;

                article.style.display = visible ? '' : 'none';

                if (visible) {
                    visibleInSection++;
                    visibleProducts++;
                }
            });

            section.style.display = visibleInSection > 0 ? '' : 'none';
        });

        const emptyMessage = document.getElementById('catalogo-vacio');

        if (emptyMessage) {
            emptyMessage.hidden = visibleProducts > 0;
        }
    }

    const state = {
        category: ''
    };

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
                throw new Error('La API no devolvió una lista de productos.');
            }

            products = data.map(item => {
                const categoryKey = normalize(item.categoria);

                const id = String(item._id || item.id || '');

                if (!id) return null;

                return {
                    id,
                    name: String(item.nombre || 'Producto'),
                    category: String(item.categoria || ''),
                    categoryKey,
                    description: String(item.descripcion || ''),
                    price: Number(item.precio || 0),
                    image: imageURL(item.imagen),
                    tag: String(item.etiqueta || '')
                };
            }).filter(Boolean);

            catalog.clear();

            products.forEach(product => {
                catalog.set(product.id, product);
            });

            Object.keys(cart).forEach(id => {
                if (!catalog.has(id) || Number(cart[id]) <= 0) {
                    delete cart[id];
                }
            });

            renderCatalog();
            renderCart();

            console.log(`${products.length} productos cargados desde MongoDB.`);
        } catch (error) {
            console.error('Error al cargar productos:', error);

            catalogContainer.innerHTML = `
                <div style="padding:30px;text-align:center;">
                    <i class="fa-solid fa-triangle-exclamation"
                       style="font-size:35px;color:#c10000;"></i>

                    <h3>No se pudieron cargar los productos</h3>

                    <p>Comprueba la conexión con el servidor.</p>

                    <button onclick="location.reload()" class="btn-comprar">
                        Intentar nuevamente
                    </button>
                </div>
            `;
        }
    }

    document.addEventListener('error', event => {
        const img = event.target;

        if (
            img instanceof HTMLImageElement &&
            img.classList.contains('producto-imagen') &&
            !img.dataset.fallback
        ) {
            img.dataset.fallback = 'true';
            img.src = DEFAULT_IMAGE;
        }
    }, true);

    document.addEventListener('click', event => {
        const addLink = event.target.closest('a[href^="#carrito-"]');

        if (addLink) {
            event.preventDefault();

            const id = addLink.getAttribute('href').replace('#carrito-', '');

            addProduct(id);
            closeModal();
            return;
        }

        const cartButton = event.target.closest(
            '#btn-carrito, .cart-btn:not(#btn-cuenta)'
        );

        if (cartButton) {
            event.preventDefault();
            drawer.classList.add('open');
            return;
        }

        if (event.target.closest('[data-close]')) {
            drawer.classList.remove('open');
            return;
        }

        const actionButton = event.target.closest('[data-act]');

        if (actionButton) {
            const id = actionButton.dataset.id;
            const action = actionButton.dataset.act;

            if (action === 'inc') {
                cart[id] = (Number(cart[id]) || 0) + 1;
            }

            if (action === 'dec') {
                cart[id] = (Number(cart[id]) || 0) - 1;

                if (cart[id] <= 0) {
                    delete cart[id];
                }
            }

            if (action === 'del') {
                delete cart[id];
            }

            renderCart();
        }
    });

    drawer.querySelector('#cart-clear').addEventListener('click', () => {
        cart = {};
        renderCart();
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            drawer.classList.remove('open');
            closeModal();
        }
    });

    const searchInput = document.querySelector('.search-box input');

    if (searchInput) {
        searchInput.addEventListener('input', applyFilters);
    }

    const categoryNav = document.querySelector('.barra-categorias');

    if (categoryNav) {
        categoryNav.addEventListener('click', event => {
            const link = event.target.closest('a');

            if (!link) return;

            const value = normalize(link.dataset.categoria || '');
            const target = (link.getAttribute('href') || '').replace('#', '');

            if (
                value === 'todos' ||
                (!value && (!target || target === ''))
            ) {
                state.category = '';
            } else {
                const category = categories.find(item =>
                    item.id === target ||
                    item.key === value ||
                    normalize(item.name) === value
                );

                if (category) {
                    state.category = category.key;
                } else if (target === 'productos') {
                    state.category = '';
                }
            }

            applyFilters();

            const section = categories.find(item =>
                item.key === state.category
            );

            if (section) {
                document.getElementById(section.id)?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            } else {
                document.getElementById('productos')?.scrollIntoView({
                    behavior: 'smooth'
                });
            }

            event.preventDefault();
        });
    }

    const searchForm = document.getElementById('form-busqueda');

    if (searchForm) {
        searchForm.addEventListener('submit', event => {
            event.preventDefault();
            applyFilters();
        });
    }

    loadProducts();
})();
