import { isProductAvailable, sortCatalogByPosition } from "./products.js";
import { filterCatalog, debounce } from "./search.js";
import {
  loadCart,
  addToCart,
  decrementCartItem,
  removeCartItem,
  getCartSummary
} from "./cart.js";
import {
  STORE_CONFIG,
  validateCheckoutInput,
  buildWhatsAppMessage,
  buildWhatsAppUrl
} from "./checkout.js";

const BATCH_SIZE = 24;

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(amount);

let cartState = loadCart();
let activeList = [];
let renderedCount = 0;
let observer = null;

function renderPaymentInfo() {
  const list = document.getElementById("payment-list");
  if (!list) return;
  list.innerHTML = "";
  STORE_CONFIG.paymentInfo.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  });
}

function renderCart() {
  const countEl = document.getElementById("cart-count");
  const listEl = document.getElementById("cart-items");
  const emptyEl = document.getElementById("cart-empty");
  const totalEl = document.getElementById("cart-total");
  const checkoutSection = document.getElementById("checkout-section");

  const { lines, totalCount, totalAmount } = getCartSummary(cartState);
  countEl.textContent = String(totalCount);
  totalEl.textContent = formatRupiah(totalAmount);

  listEl.innerHTML = "";
  if (!lines.length) {
    emptyEl.hidden = false;
    checkoutSection.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  checkoutSection.hidden = false;

  const frag = document.createDocumentFragment();
  lines.forEach((line) => {
    const li = document.createElement("li");
    li.className = "cart-row";

    const info = document.createElement("div");
    info.className = "cart-item-info";

    const name = document.createElement("span");
    name.className = "cart-item-name";
    name.textContent = line.name;

    const meta = document.createElement("span");
    meta.className = "cart-item-meta";
    meta.textContent = `${formatRupiah(line.price)} x ${line.qty} = ${formatRupiah(line.subtotal)}`;

    info.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "cart-actions";

    const decBtn = document.createElement("button");
    decBtn.type = "button";
    decBtn.className = "qty-btn";
    decBtn.textContent = "-";
    decBtn.setAttribute("aria-label", `Kurangi ${line.name}`);
    decBtn.addEventListener("click", () => {
      cartState = decrementCartItem(cartState, line.id);
      renderCart();
    });

    const incBtn = document.createElement("button");
    incBtn.type = "button";
    incBtn.className = "qty-btn";
    incBtn.textContent = "+";
    incBtn.setAttribute("aria-label", `Tambah ${line.name}`);
    incBtn.addEventListener("click", () => {
      cartState = addToCart(cartState, {
        id: line.id,
        name: line.name,
        price: line.price,
        active: true
      });
      renderCart();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "remove-btn";
    delBtn.textContent = "Hapus";
    delBtn.addEventListener("click", () => {
      cartState = removeCartItem(cartState, line.id);
      renderCart();
    });

    actions.append(decBtn, incBtn, delBtn);
    li.append(info, actions);
    frag.appendChild(li);
  });

  listEl.appendChild(frag);
}

function handleCheckoutSubmit(e) {
  e.preventDefault();
  const errorsEl = document.getElementById("checkout-errors");
  errorsEl.innerHTML = "";
  errorsEl.hidden = true;

  const summary = getCartSummary(cartState);
  if (!summary.lines.length) {
    errorsEl.innerHTML = "<li>Keranjang belanja masih kosong.</li>";
    errorsEl.hidden = false;
    return;
  }

  const form = e.currentTarget;
  const validation = validateCheckoutInput({
    customerName: form.customerName.value,
    customerPhone: form.customerPhone.value,
    address: form.address.value,
    landmark: form.landmark.value
  });

  if (!validation.valid) {
    validation.errors.forEach((msg) => {
      const li = document.createElement("li");
      li.textContent = msg;
      errorsEl.appendChild(li);
    });
    errorsEl.hidden = false;
    return;
  }

  const message = buildWhatsAppMessage({
    customer: validation.data,
    summary,
    note: form.note.value
  });

  const waUrl = buildWhatsAppUrl(message);
  window.open(waUrl, "_blank", "noopener,noreferrer");
}

function createProductCard(product, isAboveFold) {
  const avail = isProductAvailable(product);
  const card = document.createElement("article");
  card.className = "card";

  const img = document.createElement("img");
  img.src = product.image || "";
  img.alt = product.name || "Produk";
  img.width = 300;
  img.height = 150;
  // Item awal langsung dimuat; item berikutnya lazy agar hemat bandwidth
  img.loading = isAboveFold ? "eager" : "lazy";
  img.decoding = "async";
  img.addEventListener(
    "error",
    () => {
      img.style.background = "#e4e4e7";
    },
    { once: true }
  );

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("h2");
  title.className = "card-title";
  title.textContent = product.name;

  const price = document.createElement("div");
  price.className = "card-price";
  price.textContent = formatRupiah(product.price || 0);

  const tags = document.createElement("div");
  tags.className = "card-tags";
  tags.textContent = Array.isArray(product.tags) ? product.tags.join(", ") : "";

  const hours = document.createElement("div");
  hours.className = "card-hours";
  hours.textContent = avail.reason;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn";
  btn.disabled = !avail.available;
  btn.textContent = avail.available ? "Tambah ke Keranjang" : "Tidak Tersedia";
  btn.addEventListener("click", () => {
    document.dispatchEvent(
      new CustomEvent("warung:add-to-cart", { detail: product })
    );
  });

  body.append(title, price, tags, hours, btn);
  card.append(img, body);
  return card;
}

function renderNextBatch(container, sentinel) {
  if (renderedCount >= activeList.length) {
    sentinel.hidden = true;
    return;
  }

  const nextItems = activeList.slice(renderedCount, renderedCount + BATCH_SIZE);
  const frag = document.createDocumentFragment();

  nextItems.forEach((item, idx) => {
    const absIndex = renderedCount + idx;
    frag.appendChild(createProductCard(item, absIndex < 6));
  });

  container.appendChild(frag);
  renderedCount += nextItems.length;
  sentinel.hidden = renderedCount >= activeList.length;
}

function setupObserver(grid, sentinel) {
  if (observer) observer.disconnect();
  if (!("IntersectionObserver" in window)) {
    while (renderedCount < activeList.length) {
      renderNextBatch(grid, sentinel);
    }
    return;
  }

  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        renderNextBatch(grid, sentinel);
      }
    },
    { rootMargin: "200px" }
  );
  observer.observe(sentinel);
}

function resetAndRenderCatalog(items, grid, emptyEl, sentinel) {
  activeList = items;
  renderedCount = 0;
  grid.innerHTML = "";

  if (!activeList.length) {
    emptyEl.hidden = false;
    sentinel.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  renderNextBatch(grid, sentinel);
  setupObserver(grid, sentinel);
}

async function init() {
  const grid = document.getElementById("catalog-grid");
  const sentinel = document.getElementById("scroll-sentinel");
  const searchInput = document.getElementById("search-input");
  const emptyEl = document.getElementById("empty-state");
  const cartToggle = document.getElementById("cart-toggle");
  const cartPanel = document.getElementById("cart-panel");
  const checkoutForm = document.getElementById("checkout-form");

  renderPaymentInfo();
  renderCart();

  cartToggle.addEventListener("click", () => {
    const isOpen = !cartPanel.hidden;
    cartPanel.hidden = isOpen;
    cartToggle.setAttribute("aria-expanded", String(!isOpen));
  });

  checkoutForm.addEventListener("submit", handleCheckoutSubmit);

  document.addEventListener("warung:add-to-cart", (e) => {
    cartState = addToCart(cartState, e.detail);
    renderCart();
  });

  try {
    const res = await fetch("/catalog-index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Gagal memuat katalog");
    const raw = await res.json();
    const catalog = sortCatalogByPosition(Array.isArray(raw) ? raw : []);
    resetAndRenderCatalog(catalog, grid, emptyEl, sentinel);

    const onSearch = debounce(() => {
      const filtered = filterCatalog(catalog, searchInput.value);
      resetAndRenderCatalog(filtered, grid, emptyEl, sentinel);
    }, 150);

    searchInput.addEventListener("input", onSearch);
  } catch (err) {
    grid.innerHTML = `<p class="status-msg">Katalog gagal dimuat. Silakan muat ulang halaman.</p>`;
    sentinel.hidden = true;
  }
}

document.addEventListener("DOMContentLoaded", init);