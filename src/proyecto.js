// ============================================================
//  products.js  —  Vista de productos para compradores
//  Dependencias: TailwindCSS (CDN), json-server en puerto 3000
//  Ejecutar: json-server --watch db.json --port 3000
// ============================================================
import './style.css'

const API_BASE = "http://localhost:3000";

// ── Estado global ────────────────────────────────────────────
const state = {
  products: [],
  cart: [],
  filters: { category: "all", search: "", sort: "default" },
  currentUser: JSON.parse(sessionStorage.getItem("currentUser")) || null,
  cartOpen: false,
  detailProduct: null,
};

// ── Helpers de formato ───────────────────────────────────────
const formatCOP = (n) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

const discount = (orig, curr) => Math.round(((orig - curr) / orig) * 100);

const stars = (rating) => {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5 ? 1 : 0;
  return "★".repeat(full) + (half ? "½" : "") + "☆".repeat(5 - full - half);
};

// ── API ──────────────────────────────────────────────────────
async function fetchProducts() {
  const res = await fetch(`${API_BASE}/products?status=available`);
  if (!res.ok) throw new Error("No se pudo conectar al servidor");
  return res.json();
}

async function postToCart(userId, product, qty = 1) {
  // Busca si ya existe en el carrito del usuario
  const existing = await fetch(`${API_BASE}/carts?userId=${userId}&productId=${product.id}`).then((r) => r.json());
  if (existing.length > 0) {
    const item = existing[0];
    return fetch(`${API_BASE}/carts/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qty: item.qty + qty }),
    }).then((r) => r.json());
  }
  return fetch(`${API_BASE}/carts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId,
      productId: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      qty,
    }),
  }).then((r) => r.json());
}

// ── Cargar y renderizar ──────────────────────────────────────
async function loadProducts() {
  showSkeleton();
  try {
    state.products = await fetchProducts();
    renderProducts();
    renderCategories();
  } catch (e) {
    showError(e.message);
  }
}

function getFiltered() {
  let list = [...state.products];
  if (state.filters.category !== "all")
    list = list.filter((p) => p.category === state.filters.category);
  if (state.filters.search.trim())
    list = list.filter((p) =>
      p.name.toLowerCase().includes(state.filters.search.toLowerCase()) ||
      p.sellerName.toLowerCase().includes(state.filters.search.toLowerCase())
    );
  if (state.filters.sort === "price-asc") list.sort((a, b) => a.price - b.price);
  if (state.filters.sort === "price-desc") list.sort((a, b) => b.price - a.price);
  if (state.filters.sort === "rating") list.sort((a, b) => b.rating - a.rating);
  if (state.filters.sort === "discount")
    list.sort((a, b) => discount(b.originalPrice, b.price) - discount(a.originalPrice, a.price));
  return list;
}

function renderProducts() {
  const grid = document.getElementById("product-grid");
  const empty = document.getElementById("empty-state");
  const count = document.getElementById("result-count");
  const filtered = getFiltered();

  count.textContent = `${filtered.length} producto${filtered.length !== 1 ? "s" : ""}`;

  if (!filtered.length) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  grid.innerHTML = filtered.map((p) => cardHTML(p)).join("");

  // Eventos en tarjetas
  grid.querySelectorAll("[data-add-cart]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAddToCart(parseInt(btn.dataset.addCart));
    });
  });
  grid.querySelectorAll("[data-open-detail]").forEach((card) => {
    card.addEventListener("click", () => openDetail(parseInt(card.dataset.openDetail)));
  });
}

function cardHTML(p) {
  const disc = discount(p.originalPrice, p.price);
  const inCart = state.cart.some((c) => c.productId === p.id);
  return `
  <article
    data-open-detail="${p.id}"
    class="group relative bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-100
           hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col"
  >
    ${p.badge ? `<span class="absolute top-3 left-3 z-10 bg-rose-500 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">${p.badge}</span>` : ""}
    <span class="absolute top-3 right-3 z-10 bg-emerald-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">-${disc}%</span>

    <div class="relative overflow-hidden bg-slate-50 h-52">
      <img src="${p.image}" alt="${p.name}"
           class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
    </div>

    <div class="p-4 flex flex-col flex-1 gap-2">
      <span class="text-[11px] font-semibold text-indigo-500 uppercase tracking-wider">${p.category}</span>
      <h3 class="font-bold text-slate-800 text-sm leading-tight line-clamp-2">${p.name}</h3>

      <div class="flex items-center gap-1">
        <span class="text-amber-400 text-xs">${stars(p.rating)}</span>
        <span class="text-xs text-slate-400">${p.rating} (${p.reviews})</span>
      </div>

      <div class="flex items-baseline gap-2 mt-auto">
        <span class="text-lg font-black text-slate-900">${formatCOP(p.price)}</span>
        <span class="text-xs text-slate-400 line-through">${formatCOP(p.originalPrice)}</span>
      </div>

      <p class="text-[11px] text-slate-400">Vendido por <span class="text-slate-600 font-medium">${p.sellerName}</span></p>

      <button
        data-add-cart="${p.id}"
        class="mt-1 w-full py-2 rounded-xl text-sm font-bold transition-all duration-200
               ${inCart
      ? "bg-emerald-100 text-emerald-700 border-2 border-emerald-400"
      : "bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95"}"
      >
        ${inCart ? "✓ En el carrito" : "Agregar al carrito"}
      </button>
    </div>
  </article>`;
}

// ── Categorías dinámicas ─────────────────────────────────────
function renderCategories() {
  const cats = ["all", ...new Set(state.products.map((p) => p.category))];
  const container = document.getElementById("category-pills");
  container.innerHTML = cats
    .map(
      (c) => `
    <button
      data-cat="${c}"
      class="category-pill px-4 py-1.5 rounded-full text-sm font-semibold transition-all duration-200
             ${state.filters.category === c
          ? "bg-indigo-600 text-white shadow-md"
          : "bg-white text-slate-600 border border-slate-200 hover:border-indigo-400 hover:text-indigo-600"}"
    >
      ${c === "all" ? "Todos" : c}
    </button>`
    )
    .join("");

  container.querySelectorAll(".category-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.category = btn.dataset.cat;
      renderCategories();
      renderProducts();
    });
  });
}

// ── Carrito ──────────────────────────────────────────────────
function handleAddToCart(productId) {
  if (!state.currentUser) {
    showToast("⚠️ Debes iniciar sesión para comprar", "warning");
    setTimeout(() => (window.location.href = "/login"), 1500);
    return;
  }
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;

  const already = state.cart.find((c) => c.productId === productId);
  if (already) {
    already.qty++;
  } else {
    state.cart.push({ productId, name: product.name, price: product.price, image: product.image, qty: 1 });
  }

  updateCartBadge();
  renderCart();
  renderProducts();
  showToast(`🛒 "${product.name}" agregado`, "success");

  // Persiste en json-server si hay usuario logueado
  postToCart(state.currentUser.id, product).catch(console.warn);
}

function removeFromCart(productId) {
  state.cart = state.cart.filter((c) => c.productId !== productId);
  updateCartBadge();
  renderCart();
  renderProducts();
}

function updateCartBadge() {
  const total = state.cart.reduce((s, c) => s + c.qty, 0);
  const badge = document.getElementById("cart-badge");
  badge.textContent = total;
  badge.classList.toggle("hidden", total === 0);
}

function renderCart() {
  const panel = document.getElementById("cart-panel");
  const items = document.getElementById("cart-items");
  const footer = document.getElementById("cart-footer");

  if (!state.cart.length) {
    items.innerHTML = `
      <div class="flex flex-col items-center justify-center h-full gap-4 text-slate-400 py-16">
        <svg class="w-16 h-16 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218
                   c1.121-2.3 2.1-4.684 2.93-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75
                   0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"/>
        </svg>
        <p class="font-medium">Tu carrito está vacío</p>
      </div>`;
    footer.innerHTML = "";
    return;
  }

  items.innerHTML = state.cart
    .map(
      (c) => `
    <div class="flex gap-3 py-3 border-b border-slate-100 last:border-0">
      <img src="${c.image}" class="w-14 h-14 rounded-lg object-cover flex-shrink-0" />
      <div class="flex-1 min-w-0">
        <p class="text-sm font-semibold text-slate-800 leading-tight truncate">${c.name}</p>
        <p class="text-indigo-600 font-bold text-sm mt-0.5">${formatCOP(c.price)}</p>
        <div class="flex items-center gap-2 mt-1">
          <button onclick="changeQty(${c.productId}, -1)" class="w-5 h-5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold hover:bg-rose-100 hover:text-rose-600 flex items-center justify-center">−</button>
          <span class="text-sm font-bold w-4 text-center">${c.qty}</span>
          <button onclick="changeQty(${c.productId}, 1)" class="w-5 h-5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold hover:bg-emerald-100 hover:text-emerald-600 flex items-center justify-center">+</button>
          <button onclick="removeFromCart(${c.productId})" class="ml-auto text-slate-300 hover:text-rose-500 transition-colors">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      </div>
    </div>`
    )
    .join("");

  const subtotal = state.cart.reduce((s, c) => s + c.price * c.qty, 0);
  footer.innerHTML = `
    <div class="border-t border-slate-200 pt-4 mt-4">
      <div class="flex justify-between text-sm text-slate-500 mb-1">
        <span>Subtotal</span><span>${formatCOP(subtotal)}</span>
      </div>
      <div class="flex justify-between text-sm text-slate-500 mb-3">
        <span>Envío</span><span class="text-emerald-600 font-semibold">Gratis</span>
      </div>
      <div class="flex justify-between font-black text-lg text-slate-900">
        <span>Total</span><span>${formatCOP(subtotal)}</span>
      </div>
      <button class="mt-4 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl transition-colors active:scale-95">
        Proceder al pago →
      </button>
    </div>`;
}

function changeQty(productId, delta) {
  const item = state.cart.find((c) => c.productId === productId);
  if (!item) return;
  item.qty = Math.max(1, item.qty + delta);
  updateCartBadge();
  renderCart();
}

// ── Modal detalle ────────────────────────────────────────────
function openDetail(productId) {
  const p = state.products.find((x) => x.id === productId);
  if (!p) return;
  state.detailProduct = p;
  const disc = discount(p.originalPrice, p.price);

  document.getElementById("detail-modal").classList.remove("hidden");
  document.getElementById("detail-modal").innerHTML = `
  <div class="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" id="detail-overlay">
    <div class="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl animate-fadeInUp">
      <div class="relative">
        <img src="${p.image}" class="w-full h-64 object-cover rounded-t-3xl" />
        <button id="close-detail" class="absolute top-4 right-4 bg-white/90 backdrop-blur-sm w-9 h-9 rounded-full flex items-center justify-center shadow-lg hover:bg-white transition-colors">
          <svg class="w-5 h-5 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
        <span class="absolute top-4 left-4 bg-rose-500 text-white text-xs font-bold px-3 py-1 rounded-full">-${disc}%</span>
      </div>
      <div class="p-6">
        <span class="text-xs font-bold text-indigo-500 uppercase tracking-wider">${p.category}</span>
        <h2 class="text-2xl font-black text-slate-900 mt-1">${p.name}</h2>
        <div class="flex items-center gap-2 mt-2">
          <span class="text-amber-400">${stars(p.rating)}</span>
          <span class="text-sm text-slate-500">${p.rating}/5 · ${p.reviews} reseñas</span>
        </div>
        <p class="mt-3 text-slate-600 leading-relaxed">${p.description}</p>
        <div class="mt-4 flex items-baseline gap-3">
          <span class="text-3xl font-black text-slate-900">${formatCOP(p.price)}</span>
          <span class="text-slate-400 line-through">${formatCOP(p.originalPrice)}</span>
        </div>
        <p class="text-sm text-slate-400 mt-1">Vendido por <span class="text-slate-700 font-semibold">${p.sellerName}</span></p>
        <div class="mt-2 inline-flex items-center gap-1 text-xs ${p.stock > 5 ? "text-emerald-600" : "text-orange-500"} font-semibold">
          <span class="w-2 h-2 rounded-full ${p.stock > 5 ? "bg-emerald-500" : "bg-orange-400"}"></span>
          ${p.stock > 5 ? `${p.stock} unidades disponibles` : `¡Solo quedan ${p.stock}!`}
        </div>
        <button id="detail-add-cart"
          class="mt-5 w-full py-3.5 rounded-2xl font-bold text-base transition-all duration-200
                 bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95 shadow-lg shadow-indigo-200">
          Agregar al carrito
        </button>
      </div>
    </div>
  </div>`;

  document.getElementById("close-detail").addEventListener("click", closeDetail);
  document.getElementById("detail-overlay").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeDetail();
  });
  document.getElementById("detail-add-cart").addEventListener("click", () => {
    handleAddToCart(p.id);
    closeDetail();
  });
}

function closeDetail() {
  document.getElementById("detail-modal").classList.add("hidden");
  document.getElementById("detail-modal").innerHTML = "";
}

// ── Toast ────────────────────────────────────────────────────
function showToast(msg, type = "success") {
  const colors = { success: "bg-emerald-600", warning: "bg-amber-500", error: "bg-rose-600" };
  const toast = document.createElement("div");
  toast.className = `fixed bottom-6 left-1/2 -translate-x-1/2 ${colors[type]} text-white text-sm font-semibold
                     px-5 py-3 rounded-2xl shadow-xl z-[100] transition-all duration-300 opacity-0 scale-90`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove("opacity-0", "scale-90");
    toast.classList.add("opacity-100", "scale-100");
  });
  setTimeout(() => {
    toast.classList.add("opacity-0", "scale-90");
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ── Skeletons & Error ────────────────────────────────────────
function showSkeleton() {
  const grid = document.getElementById("product-grid");
  grid.innerHTML = Array(8)
    .fill(0)
    .map(
      () => `
    <div class="bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm animate-pulse">
      <div class="h-52 bg-slate-200"></div>
      <div class="p-4 space-y-3">
        <div class="h-3 bg-slate-200 rounded w-1/3"></div>
        <div class="h-4 bg-slate-200 rounded w-3/4"></div>
        <div class="h-3 bg-slate-200 rounded w-1/2"></div>
        <div class="h-6 bg-slate-200 rounded w-2/5 mt-2"></div>
        <div class="h-9 bg-slate-200 rounded-xl"></div>
      </div>
    </div>`
    )
    .join("");
}

function showError(msg) {
  document.getElementById("product-grid").innerHTML = `
    <div class="col-span-full flex flex-col items-center gap-4 py-20 text-slate-400">
      <svg class="w-16 h-16 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0
                 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697
                 16.126zM12 15.75h.007v.008H12v-.008z"/>
      </svg>
      <p class="font-semibold text-lg">Error al cargar productos</p>
      <p class="text-sm">${msg}</p>
      <p class="text-xs bg-slate-100 px-4 py-2 rounded-lg">Asegúrate de que json-server esté corriendo:<br/><code class="font-mono text-indigo-600">json-server --watch db.json --port 3000</code></p>
      <button onclick="loadProducts()" class="bg-indigo-600 text-white px-6 py-2 rounded-xl font-semibold hover:bg-indigo-700">
        Reintentar
      </button>
    </div>`;
}

// ── Init ─────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  // Cargar productos
  loadProducts();

  // Búsqueda
  const searchInput = document.getElementById("search-input");
  let debounceTimer;
  searchInput.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      state.filters.search = searchInput.value;
      renderProducts();
    }, 300);
  });

  // Ordenar
  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    renderProducts();
  });

  // Carrito toggle
  document.getElementById("cart-btn").addEventListener("click", () => {
    state.cartOpen = !state.cartOpen;
    const panel = document.getElementById("cart-drawer");
    const overlay = document.getElementById("cart-overlay");
    panel.classList.toggle("-translate-x-full", !state.cartOpen);
    panel.classList.toggle("translate-x-0", state.cartOpen);
    overlay.classList.toggle("hidden", !state.cartOpen);
    if (state.cartOpen) renderCart();
  });

  document.getElementById("cart-overlay").addEventListener("click", () => {
    state.cartOpen = false;
    document.getElementById("cart-drawer").classList.add("-translate-x-full");
    document.getElementById("cart-drawer").classList.remove("translate-x-0");
    document.getElementById("cart-overlay").classList.add("hidden");
  });

  document.getElementById("close-cart").addEventListener("click", () => {
    state.cartOpen = false;
    document.getElementById("cart-drawer").classList.add("-translate-x-full");
    document.getElementById("cart-drawer").classList.remove("translate-x-0");
    document.getElementById("cart-overlay").classList.add("hidden");
  });

  // Mostrar nombre de usuario si está logueado
  if (state.currentUser) {
    document.getElementById("user-greeting").textContent = `Hola, ${state.currentUser.name.split(" ")[0]} 👋`;
    document.getElementById("user-greeting").classList.remove("hidden");
  }
});

// Exponer para botones inline en renderCart
window.removeFromCart = removeFromCart;
window.changeQty = changeQty;