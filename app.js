const grid = document.getElementById('grid');
const empty = document.getElementById('empty');
const search = document.getElementById('search');
let apps = [];

function render() {
  const q = search.value.trim().toLowerCase();
  const shown = apps.filter(a => (a.name + ' ' + a.summary).toLowerCase().includes(q));
  grid.replaceChildren(...shown.map(card));
  empty.hidden = shown.length > 0;
}

function card(a) {
  const el = document.createElement('a');
  el.className = 'card';
  el.href = a.url;
  el.target = '_blank';
  el.rel = 'noopener';

  const icon = document.createElement('div');
  icon.className = 'icon';
  if (/^(https?:|\/|\.)/.test(a.icon)) {
    const img = document.createElement('img');
    img.src = a.icon; img.alt = ''; img.width = img.height = 32;
    icon.append(img);
  } else {
    icon.textContent = a.icon;
  }

  const h = document.createElement('h2');
  h.textContent = a.name;
  const p = document.createElement('p');
  p.textContent = a.summary;
  el.append(icon, h, p);
  return el;
}

document.getElementById('theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('regno-theme', next);
});
search.addEventListener('input', render);

fetch('apps.json')
  .then(r => r.json())
  .then(data => { apps = data; render(); })
  .catch(() => { empty.textContent = 'Could not load apps.json'; empty.hidden = false; });
