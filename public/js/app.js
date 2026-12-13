import { isProductAvailable, sortCatalogByPosition } from "./products.js";
import { filterCatalog, debounce } from "./search.js";
import {
  loadCart,
  saveCart,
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
const CATEGORY_TAGS = {
  sembako: ["sembako", "dapur", "protein", "telur", "minyak"],
  makanan: ["makanan", "mie-instan", "mie"],
  minuman: ["minuman", "air", "botol", "kopi", "teh", "susu"],
  rokok: ["rokok", "tembakau"],
  kesehatan: ["kesehatan", "obat-herbal", "obat-batuk"]
};

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(amount);

function getDeliveryDetails() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date());

  const hour = Number(parts.find((part) => part.type === "hour").value);
  const minute = Number(parts.find((part) => part.type === "minute").value);
  const minutesNow = hour * 60 + minute;
  // Tarif jam sibuk berlaku pukul 17.00 sampai 20.00 WIB (termasuk 20.00).
  const isPeak = minutesNow >= 17 * 60 && minutesNow <= 20 * 60;

  return {
    fee: isPeak ? 10000 : 7000,
    eta: isPeak ? "60–90 menit" : "30–60 menit",
    isPeak
  };
}

const REMOVED_PRODUCT_IDS = new Set(["product-003", "product-004"]);
const storedCart = loadCart();
let cartState = storedCart.filter((item) => !REMOVED_PRODUCT_IDS.has(item.id));
if (cartState.length !== storedCart.length) {
  cartState = saveCart(cartState);
}
let activeList = [];
let renderedCount = 0;
let observer = null;
let activeCategory = "semua";
let toastTimeout = null;
let lastCartTrigger = null;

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

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

function setCartOpen(open, trigger) {
  const panel = document.getElementById("cart-panel");
  const backdrop = document.getElementById("cart-backdrop");
  const topToggle = document.getElementById("cart-toggle");
  const bottomToggle = document.getElementById("bottom-cart-toggle");

  if (!panel || !backdrop) return;

  if (open) {
    if (trigger) lastCartTrigger = trigger;
    panel.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add("cart-open");
    topToggle.setAttribute("aria-expanded", "true");
    bottomToggle.setAttribute("aria-expanded", "true");
    window.requestAnimationFrame(() => panel.focus());
    return;
  }

  panel.hidden = true;
  backdrop.hidden = true;
  document.body.classList.remove("cart-open");
  topToggle.setAttribute("aria-expanded", "false");
  bottomToggle.setAttribute("aria-expanded", "false");

  if (lastCartTrigger && typeof lastCartTrigger.focus === "function") {
    lastCartTrigger.focus();
  }
}

function renderCart() {
  const countEl = document.getElementById("cart-count");
  const bottomCountEl = document.getElementById("bottom-cart-count");
  const summaryCountEl = document.getElementById("cart-summary-count");
  const listEl = document.getElementById("cart-items");
  const emptyEl = document.getElementById("cart-empty");
  const subtotalEl = document.getElementById("cart-subtotal");
  const shippingEl = document.getElementById("cart-shipping");
  const etaEl = document.getElementById("cart-eta");
  const totalEl = document.getElementById("cart-total");
  const checkoutSection = document.getElementById("checkout-section");
  const cartFooter = document.getElementById("cart-footer");

  const { lines, totalCount, totalAmount } = getCartSummary(cartState);
  const delivery = getDeliveryDetails();
  countEl.textContent = String(totalCount);
  bottomCountEl.textContent = String(totalCount);
  summaryCountEl.textContent = lines.length + " produk · " + totalCount + " item";
  subtotalEl.textContent = formatRupiah(totalAmount);
  shippingEl.textContent = formatRupiah(delivery.fee);
  etaEl.textContent = "Estimasi sejak konfirmasi: " + delivery.eta + (delivery.isPeak ? " · Tarif jam sibuk 17.00–20.00 WIB" : "");
  totalEl.textContent = formatRupiah(totalAmount + delivery.fee);

  listEl.innerHTML = "";
  if (!lines.length) {
    emptyEl.hidden = false;
    checkoutSection.hidden = true;
    cartFooter.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  checkoutSection.hidden = false;
  cartFooter.hidden = false;

  const frag = document.createDocumentFragment();
  lines.forEach((line) => {
    const li = document.createElement("li");
    li.className = "cart-row";

    const thumb = document.createElement("img");
    thumb.className = "cart-thumb";
    thumb.alt = "";
    if (line.image) {
      thumb.src = line.image;
    } else {
      thumb.hidden = true;
    }

    const info = document.createElement("div");
    info.className = "cart-item-info";

    const name = document.createElement("span");
    name.className = "cart-item-name";
    name.textContent = line.name;

    const meta = document.createElement("span");
    meta.className = "cart-item-meta";
    meta.textContent = formatRupiah(line.price) + " × " + line.qty + " = " + formatRupiah(line.subtotal);

    info.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "cart-actions";

    const decBtn = document.createElement("button");
    decBtn.type = "button";
    decBtn.className = "qty-btn";
    decBtn.textContent = "−";
    decBtn.setAttribute("aria-label", "Kurangi " + line.name);
    decBtn.addEventListener("click", () => {
      cartState = decrementCartItem(cartState, line.id);
      renderCart();
    });

    const incBtn = document.createElement("button");
    incBtn.type = "button";
    incBtn.className = "qty-btn";
    incBtn.textContent = "+";
    incBtn.setAttribute("aria-label", "Tambah " + line.name);
    incBtn.addEventListener("click", () => {
      cartState = addToCart(cartState, {
        id: line.id,
        name: line.name,
        price: line.price,
        image: line.image,
        active: true
      });
      renderCart();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "remove-btn";
    delBtn.textContent = "Hapus";
    delBtn.setAttribute("aria-label", "Hapus " + line.name + " dari keranjang");
    delBtn.addEventListener("click", () => {
      cartState = removeCartItem(cartState, line.id);
      renderCart();
      showToast("Produk dihapus dari keranjang.");
    });

    actions.append(decBtn, incBtn, delBtn);
    li.append(thumb, info, actions);
    frag.appendChild(li);
  });

  listEl.appendChild(frag);
}

function handleCheckoutSubmit(e) {
  e.preventDefault();
  // Recalculate the displayed delivery charge at the exact time checkout is submitted.
  renderCart();
  const errorsEl = document.getElementById("checkout-errors");
  errorsEl.innerHTML = "";
  errorsEl.hidden = true;

  const summary = getCartSummary(cartState);
  if (!summary.lines.length) {
    errorsEl.textContent = "Keranjang belanja masih kosong.";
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
    const firstInvalid = form.querySelector(":invalid");
    if (firstInvalid) firstInvalid.focus();
    return;
  }

  const delivery = getDeliveryDetails();
  const message = buildWhatsAppMessage({
    customer: validation.data,
    summary,
    note: form.note.value,
    delivery
  });

  const waUrl = buildWhatsAppUrl(message);
  window.open(waUrl, "_blank", "noopener,noreferrer");
}

function getProductCategory(product) {
  const tags = Array.isArray(product.tags) ? product.tags.map((tag) => String(tag).toLowerCase()) : [];
  if (tags.some((tag) => CATEGORY_TAGS.makanan.includes(tag))) return "Makanan";
  if (tags.some((tag) => CATEGORY_TAGS.minuman.includes(tag))) return "Minuman";
  if (tags.some((tag) => CATEGORY_TAGS.sembako.includes(tag))) return "Sembako";
  if (tags.some((tag) => CATEGORY_TAGS.rokok.includes(tag))) return "Rokok";
  if (tags.some((tag) => CATEGORY_TAGS.kesehatan.includes(tag))) return "Kesehatan";
  return "Pilihan warung";
}

function categoryMatches(product, category) {
  if (category === "semua") return true;
  const tags = Array.isArray(product.tags) ? product.tags.map((tag) => String(tag).toLowerCase()) : [];
  const acceptedTags = CATEGORY_TAGS[category] || [];
  return tags.some((tag) => acceptedTags.includes(tag));
}

function createProductCard(product, isAboveFold) {
  const availability = isProductAvailable(product);
  const card = document.createElement("article");
  card.className = "card";

  const media = document.createElement("div");
  media.className = "card-media";

  const img = document.createElement("img");
  img.src = product.image || "";
  img.alt = product.name || "Produk";
  img.width = 300;
  img.height = 260;
  img.loading = isAboveFold ? "eager" : "lazy";
  img.decoding = "async";
  if (isAboveFold) img.fetchPriority = "high";
  img.addEventListener("error", () => {
    img.style.visibility = "hidden";
  }, { once: true });

  const label = document.createElement("span");
  label.className = "card-label" + (availability.available ? "" : " is-unavailable");
  label.textContent = availability.available ? getProductCategory(product) : "Belum tersedia";

  media.append(img, label);

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = product.name;

  const price = document.createElement("div");
  price.className = "card-price";
  price.textContent = formatRupiah(product.price || 0);

  const tags = document.createElement("div");
  tags.className = "card-tags";
  tags.textContent = Array.isArray(product.tags)
    ? product.tags.filter((tag) => !["makanan", "minuman", "sembako", "rokok", "kesehatan"].includes(String(tag).toLowerCase())).join(" • ")
    : "";

  const hours = document.createElement("div");
  hours.className = "card-hours";
  hours.textContent = availability.reason;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn";
  btn.disabled = !availability.available;
  btn.textContent = availability.available ? "+ Tambah" : "Tidak tersedia";
  btn.setAttribute("aria-label", (availability.available ? "Tambah " : "Tidak tersedia: ") + product.name + (availability.available ? " ke keranjang" : ""));
  btn.addEventListener("click", () => {
    document.dispatchEvent(new CustomEvent("warung:add-to-cart", { detail: product }));
  });

  body.append(title, price, tags, hours, btn);
  card.append(media, body);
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
  if (renderedCount >= activeList.length) {
    sentinel.hidden = true;
    return;
  }

  sentinel.hidden = false;
  if (!("IntersectionObserver" in window)) {
    while (renderedCount < activeList.length) renderNextBatch(grid, sentinel);
    return;
  }

  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) renderNextBatch(grid, sentinel);
  }, { rootMargin: "240px" });
  observer.observe(sentinel);
}

function resetAndRenderCatalog(items, grid, emptyEl, sentinel) {
  activeList = items;
  renderedCount = 0;
  grid.innerHTML = "";

  const countEl = document.getElementById("product-count");
  countEl.textContent = items.length + " produk";

  if (!activeList.length) {
    emptyEl.hidden = false;
    sentinel.hidden = true;
    if (observer) observer.disconnect();
    return;
  }

  emptyEl.hidden = true;
  renderNextBatch(grid, sentinel);
  setupObserver(grid, sentinel);
}

function applyCatalogFilters(catalog, grid, emptyEl, sentinel) {
  const searchInput = document.getElementById("search-input");
  const searched = filterCatalog(catalog, searchInput.value);
  const filtered = searched.filter((product) => categoryMatches(product, activeCategory));
  resetAndRenderCatalog(filtered, grid, emptyEl, sentinel);
}

function setupCategoryFilters(catalog, grid, emptyEl, sentinel) {
  const categoryList = document.getElementById("category-list");
  categoryList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;

    activeCategory = button.dataset.category || "semua";
    categoryList.querySelectorAll("[data-category]").forEach((item) => {
      const selected = item === button;
      item.classList.toggle("is-active", selected);
      item.setAttribute("aria-pressed", String(selected));
    });

    applyCatalogFilters(catalog, grid, emptyEl, sentinel);
  });
}

async function init() {
  const grid = document.getElementById("catalog-grid");
  const sentinel = document.getElementById("scroll-sentinel");
  const searchInput = document.getElementById("search-input");
  const emptyEl = document.getElementById("empty-state");
  const cartToggle = document.getElementById("cart-toggle");
  const bottomCartToggle = document.getElementById("bottom-cart-toggle");
  const cartClose = document.getElementById("cart-close");
  const cartBackdrop = document.getElementById("cart-backdrop");
  const checkoutForm = document.getElementById("checkout-form");

  renderPaymentInfo();
  renderCart();

  cartToggle.addEventListener("click", () => { renderCart(); setCartOpen(true, cartToggle); });
  bottomCartToggle.addEventListener("click", () => { renderCart(); setCartOpen(true, bottomCartToggle); });
  cartClose.addEventListener("click", () => setCartOpen(false));
  cartBackdrop.addEventListener("click", () => setCartOpen(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.getElementById("cart-panel").hidden) {
      setCartOpen(false);
    }
  });

  checkoutForm.addEventListener("submit", handleCheckoutSubmit);

  document.addEventListener("warung:add-to-cart", (event) => {
    cartState = addToCart(cartState, event.detail);
    renderCart();
    showToast("Ditambahkan ke keranjang.");
  });

  try {
    const response = await fetch("/catalog-index.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Gagal memuat katalog");

    const raw = await response.json();
    const catalog = sortCatalogByPosition(Array.isArray(raw) ? raw : []);

    setupCategoryFilters(catalog, grid, emptyEl, sentinel);
    applyCatalogFilters(catalog, grid, emptyEl, sentinel);

    const onSearch = debounce(() => {
      applyCatalogFilters(catalog, grid, emptyEl, sentinel);
    }, 150);

    searchInput.addEventListener("input", onSearch);
  } catch (error) {
    grid.innerHTML = '<p class="status-msg">Katalog gagal dimuat. Silakan muat ulang halaman.</p>';
    sentinel.hidden = true;
    document.getElementById("product-count").textContent = "Belum tersedia";
  }
}

document.addEventListener("DOMContentLoaded", init);
