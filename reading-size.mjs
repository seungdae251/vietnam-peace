const sizes = ['100', '115', '130', '150', '200'];
const key = 'vietnam-peace-text-size';

export function applyReadingSize(value, root) {
  const size = sizes.includes(value) ? value : '100';
  root.style.fontSize = size + '%';
  return size;
}

const select = document.querySelector('#reading-size');
if (select) {
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  select.value = applyReadingSize(saved, document.documentElement);
  select.addEventListener('change', () => {
    const size = applyReadingSize(select.value, document.documentElement);
    try { localStorage.setItem(key, size); } catch {}
  });
}
