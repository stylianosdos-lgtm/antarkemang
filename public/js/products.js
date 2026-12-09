export function getJakartaMinutesNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date());

  const hour = Number(parts.find((p) => p.type === "hour").value);
  const minute = Number(parts.find((p) => p.type === "minute").value);
  return hour * 60 + minute;
}

export function parseMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function isProductAvailable(product, nowMinutes = getJakartaMinutesNow()) {
  if (!product || product.active === false) {
    return { available: false, reason: "Tidak aktif" };
  }

  const ah = product.activeHours;
  if (!ah || !ah.enabled) {
    return { available: true, reason: "" };
  }

  const start = parseMinutes(ah.start);
  const end = parseMinutes(ah.end);
  if (start === null || end === null) {
    return { available: true, reason: "" };
  }

  const label = `Tersedia pukul ${ah.start} - ${ah.end} WIB`;
  let inWindow = false;

  if (start <= end) {
    inWindow = nowMinutes >= start && nowMinutes <= end;
  } else {
    // Mendukung rentang waktu yang melewati tengah malam (misal 20:00 - 02:00)
    inWindow = nowMinutes >= start || nowMinutes <= end;
  }

  return {
    available: inWindow,
    reason: inWindow ? label : `${label} (Saat ini tutup)`
  };
}

export function sortCatalogByPosition(items) {
  return [...items].sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999));
}