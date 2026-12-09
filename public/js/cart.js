const STORAGE_KEY = "warungkemang_cart_v1";

function sanitizeItems(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        item.id.trim() !== "" &&
        typeof item.name === "string" &&
        Number.isFinite(Number(item.price)) &&
        Number(item.price) >= 0 &&
        Number.isInteger(Number(item.qty)) &&
        Number(item.qty) > 0
    )
    .map((item) => ({
      id: item.id,
      name: item.name,
      price: Number(item.price),
      qty: Number(item.qty),
      ...(typeof item.image === "string" && item.image ? { image: item.image } : {})
    }));
}

export function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sanitizeItems(parsed);
  } catch {
    // Jika data di LocalStorage rusak/tidak valid, reset dengan aman
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Abaikan error akses storage
    }
    return [];
  }
}

export function saveCart(items) {
  const clean = sanitizeItems(items);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Abaikan jika kuota storage penuh atau diblokir
  }
  return clean;
}

export function addToCart(items, product) {
  if (!product || !product.id || product.active === false) return items;
  const price = Number(product.price);
  if (!Number.isFinite(price) || price < 0) return items;

  const current = sanitizeItems(items);
  const idx = current.findIndex((i) => i.id === product.id);
  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      qty: current[idx].qty + 1,
      ...(typeof product.image === "string" && product.image ? { image: product.image } : {})
    };
  } else {
    current.push({
      id: product.id,
      name: product.name || "Produk",
      price,
      qty: 1,
      ...(typeof product.image === "string" && product.image ? { image: product.image } : {})
    });
  }
  return saveCart(current);
}

export function decrementCartItem(items, productId) {
  const current = sanitizeItems(items);
  const idx = current.findIndex((i) => i.id === productId);
  if (idx < 0) return current;

  if (current[idx].qty > 1) {
    current[idx] = { ...current[idx], qty: current[idx].qty - 1 };
  } else {
    current.splice(idx, 1);
  }
  return saveCart(current);
}

export function removeCartItem(items, productId) {
  const filtered = sanitizeItems(items).filter((i) => i.id !== productId);
  return saveCart(filtered);
}

export function getCartSummary(items) {
  const clean = sanitizeItems(items);
  let totalCount = 0;
  let totalAmount = 0;

  const lines = clean.map((item) => {
    const subtotal = item.price * item.qty;
    totalCount += item.qty;
    totalAmount += subtotal;
    return { ...item, subtotal };
  });

  return { lines, totalCount, totalAmount };
}