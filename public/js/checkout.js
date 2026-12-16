// Konfigurasi terpusat toko: gunakan format internasional tanpa '+', spasi, atau tanda hubung
export const STORE_CONFIG = {
  storeName: "Warung Kemang",
  whatsappNumber: "6285714793092",
  deliveryArea: "Kelurahan Bangka, Kec. Mampang Prapatan, Jakarta Selatan",
  paymentInfo: [
    "Transfer BCA: 2860302376 a.n. Muhamad Ihsanul Amal",
    "QRIS: Tersedia & dikonfirmasi manual via WhatsApp setelah cek alamat"
  ]
};

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(amount);

export function normalizePhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return "62" + digits.slice(1);
  }
  return digits;
}

export function validateCheckoutInput({ customerName, customerPhone, address, landmark }) {
  const errors = [];
  const name = String(customerName || "").trim();
  const phone = normalizePhone(customerPhone);
  const addr = String(address || "").trim();
  const mark = String(landmark || "").trim();

  if (name.length < 2) {
    errors.push("Nama penerima wajib diisi.");
  }
  if (phone.length < 9 || phone.length > 15) {
    errors.push("Nomor WhatsApp penerima tidak valid.");
  }
  if (addr.length < 10) {
    errors.push("Alamat lengkap wajib diisi (pastikan berada di Kelurahan Bangka).");
  }
  if (mark.length < 3) {
    errors.push("Detail lokasi atau patokan wajib diisi agar mudah diantar.");
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { name, phone, address: addr, landmark: mark }
  };
}

export function buildWhatsAppMessage({ customer, summary, note, delivery = { fee: 7000, eta: "30–60 menit" } }) {
  const lines = [
    "PESANAN BARU",
    "",
    `Nama penerima: ${customer.name}`,
    `WhatsApp: ${customer.phone}`,
    `Alamat: ${customer.address}`,
    `Patokan: ${customer.landmark}`,
    "",
    "DAFTAR PESANAN:",
    ""
  ];

  summary.lines.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. ${item.name} x ${item.qty} = ${formatRupiah(item.subtotal)}`
    );
  });

  lines.push("");
  lines.push(`Subtotal produk: ${formatRupiah(summary.totalAmount)}`);
  lines.push(`Ongkos kirim: ${formatRupiah(delivery.fee)}`);
  lines.push(`Estimasi pengantaran: ${delivery.eta} sejak pesanan dikonfirmasi`);
  lines.push(`Total pembayaran: ${formatRupiah(summary.totalAmount + delivery.fee)}`);
  lines.push("");
  lines.push(`Catatan: ${String(note || "").trim() || "-"}`);

  return lines.join("\n");
}

export function buildWhatsAppUrl(message) {
  const waNum = String(STORE_CONFIG.whatsappNumber || "").replace(/\D/g, "");
  return `https://wa.me/${waNum}?text=${encodeURIComponent(message)}`;
}