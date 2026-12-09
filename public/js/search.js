export function filterCatalog(items, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return items;

  return items.filter((item) => {
    const nameMatch = (item.name || "").toLowerCase().includes(q);
    const tagMatch =
      Array.isArray(item.tags) &&
      item.tags.some((t) => String(t).toLowerCase().includes(q));
    return nameMatch || tagMatch;
  });
}

export function debounce(fn, delay = 150) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}