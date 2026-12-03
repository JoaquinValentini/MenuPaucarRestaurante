/* main.js – Menú Lo de Paucar (Daina)
   - Procesa placeholders [data-products]
   - Carga manifest data/categories.json con soporte de subcategorías
   - Renderiza tarjetas usando <template id="product-card-template">
   - Robustez: no-cache, placeholder de imagen, precios en ARS
*/
const DATA_ROOT = '';
const GRID_PATH = 'Componentes/productGrid.html';/*Declaro una constante y la lleno
                                                 con el texto 'Componentes/productGrid.html'*/
const CARD_TEMPLATE_PATH = 'Componentes/productCard.html';
const CATEGORIES_MANIFEST = 'data/categories.json';
const PLACEHOLDER = 'imagenes/placeholder.svg';

// Activa/desactiva logs de depuración
const DEBUG = true;

/* ---------- Utils ---------- */

function log(...args) {
  if (DEBUG) console.log(...args);
}

function detectLenguaje() {
  let nav;
  if (typeof navigator !== 'undefined') {
    nav = navigator;
  }
  else {
    nav = {};
  }
  const cand = new URLSearchParams(location.search).get('lang') || (nav.languages && nav.languages[0]) || nav.language || 'es';
  const base = String(cand).toLowerCase().split('-')[0];

  // Agregá 'pt' a la lista
  const soportados = ['es', 'en', 'pt'];

  if (soportados.includes(base)) {
    return base;
  }
  else {
    return 'en';
  }
}

// Redirige SOLO archivos bajo "data/" respetando DATA_ROOT
function localizePath(path) {
  if (!/^data\//.test(path)) return path;      // sólo localizamos JSON bajo data/
  if (!/data\/(ui|categories)\.json$/.test(path)) return `${DATA_ROOT}${path}`;
  const lang = detectLenguaje();
  if (lang === 'es') return `${DATA_ROOT}${path}`;
  return path.replace(/^data\//, `${DATA_ROOT}i18n/${lang}/data/`);
}

async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} – ${url}`);
  const data = await res.json();
  return data.products ? data.products : data;
}

function formatARS(value) {
  // Si viene string con símbolo, intenta limpiarlo
  if (typeof value === 'string') {
    // quita todo excepto dígitos y separador decimal
    const num = Number(
      value.replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.')
    );
    if (!Number.isNaN(num)) return `$ ${num.toLocaleString('es-AR')}`;
    return value; // si no pudo, muestra tal cual
  }
  if (typeof value === 'number') {
    return `$ ${Number(value).toLocaleString('es-AR')}`;
  }
  return '';
}

// --- UI I18N: aplica traducciones del index según idioma ---
async function applyUITranslations() {
  // 'data/ui.json' será redirigido a 'i18n/en|pt/data/ui.json' si el navegador está en EN/PT
  const uiPath = localizePath('data/ui.json');
  try {
    const ui = await fetchJSON(uiPath);
    // Reemplazar contenido de elementos marcados con data-i18n="clave"
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key && ui[key]) el.textContent = ui[key];
    });
    // Reflejar idioma en <html lang="...">
    document.documentElement.setAttribute('lang', detectLenguaje());
  } catch (err) {
    console.warn('UI i18n no disponible; se mantiene español', err);
  }
}

/* ---------- Plantilla de tarjeta ---------- */

async function ensureCardTemplate() {
  if (document.getElementById('product-card-template')) return;

  try {
    const res = await fetch(CARD_TEMPLATE_PATH, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const html = await res.text();
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const tpl = tmp.querySelector('template');
    if (tpl) {
      document.body.appendChild(tpl);
      log('[TPL] Cargada desde', CARD_TEMPLATE_PATH);
      return;
    }
    throw new Error('No se encontró <template> en ' + CARD_TEMPLATE_PATH);
  } catch (err) {
    console.warn('No se pudo cargar plantilla, se usa fallback mínimo:', err);
    // Fallback: plantilla mínima compatible con los selectores usados
    const fallback = document.createElement('template');
    fallback.id = 'product-card-template';
    fallback.innerHTML = `
      <article class="product-card">
        <img class="product-img" alt="Producto" loading="lazy" />
        <div class="product-body">
          <h4 class="product-title"></h4>
          <p class="product-desc"></p>
          <p class="product-note"></p>
          <p class="product-price"></p>
        </div>
      </article>
    `;
    document.body.appendChild(fallback);
  }
}

/* ---------- Render de tarjetas ---------- */

function renderProductsIntoGrid(grid, products) {
  const tpl = document.getElementById('product-card-template');
  if (!tpl) return;

  products.filter(prod => prod.available !== false).forEach(source => {
    const text = source[detectLenguaje()] || {};
    const prod = {...source};
    for (const key of ['title', 'desc', 'note']) {
      if (text[key]) prod[key] = text[key];
    }
    const clone = tpl.content.cloneNode(true);

    const img = clone.querySelector('.product-img');
    const titleEl = clone.querySelector('.product-title');
    const descEl = clone.querySelector('.product-desc');
    const noteEl = clone.querySelector('.product-note');
    const priceEl = clone.querySelector('.product-price');

    // Imagen con placeholder y encoding de espacios
    const imgSrc = prod.img ? encodeURI(prod.img) : PLACEHOLDER;
    if (img) {
      img.src = imgSrc;
      img.alt = prod.title || 'Producto';
      img.addEventListener('error', () => { img.src = PLACEHOLDER; }, {once:true});
    }

    if (titleEl) titleEl.textContent = prod.title || '';
    if (descEl) descEl.textContent = prod.desc || '';
    if (noteEl) noteEl.textContent = prod.note || '';

    if (priceEl) {
      const hasPrice = prod.price !== undefined && prod.price !== null && prod.price !== '';
      priceEl.textContent = hasPrice ? formatARS(prod.price) : '';
    }

    grid.appendChild(clone);
  });
}

/* ---------- Construcción de secciones ---------- */

function createSectionWithSeparator(titleText) {
  // Estructura que respeta tu CSS (section-separator + separator-title)
  const section = document.createElement('section');
  section.className = 'category-section';

  const sep = document.createElement('div');
  sep.className = 'section-separator';

  const h = document.createElement('h2');
  h.className = 'separator-title';
  h.textContent = titleText || '';

  sep.appendChild(h);
  section.appendChild(sep);

  const grid = document.createElement('div');
  grid.className = 'product-grid';
  section.appendChild(grid);

  return { section, grid };
}

function renderError(container) {
  container.innerHTML = `
😞
<h3>Lamentamos las molestias</h3>
<p>La página está temporalmente caída.</p>
<p>🔄 Reintentar &nbsp; ✉️ Contactar</p>
<p class="muted">Error técnico: No se pudo cargar el menú.</p>
`;
}

/* ---------- Carga desde el manifest (categorías + subcategorías) ---------- */

async function loadManifest() {
  log('>>> Cargando manifest:', CATEGORIES_MANIFEST);
  try {
    const manifest = await fetchJSON(localizePath(CATEGORIES_MANIFEST));
    return manifest.categories || manifest || [];
  } catch (err) {
    console.warn('No se pudo leer el manifest', err);
    return null;
  }
}

// Map of data file -> manifest entry, used to hide deleted and rename edited categories.
function manifestEntries(categories) {
  const map = new Map();
  for (const cat of categories) {
    if (cat.file) map.set(cat.file, cat);
    for (const sub of cat.subcategories || []) if (sub.file) map.set(sub.file, sub);
  }
  return map;
}

function createSubcategorySection(titleText) {
  const section = document.createElement('section');
  section.className = 'subcat';
  const sep = document.createElement('div');
  sep.className = 'section-separator';
  const h = document.createElement('h2');
  h.className = 'separator-title';
  h.textContent = titleText || '';
  sep.appendChild(h);
  section.appendChild(sep);
  const grid = document.createElement('div');
  grid.className = 'product-grid';
  section.appendChild(grid);
  return { section, grid };
}

// Banner and phone number edited from the admin panel (data/site.json).
async function applySiteInfo() {
  try {
    const site = await fetchJSON(`${DATA_ROOT}data/site.json`);
    if (site.banner) {
      document.querySelectorAll('[data-site="banner"]').forEach(img => { img.src = encodeURI(site.banner); });
    }
    const digits = String(site.phone || '').replace(/\D/g, '');
    if (!digits) return;
    document.querySelectorAll('[data-site="phone-link"]').forEach(a => {
      a.textContent = site.phone;
      a.href = `tel:+${digits}`;
    });
    document.querySelectorAll('[data-site="whatsapp"]').forEach(a => { a.href = `https://wa.me/c/${digits}`; });
  } catch (err) {
    console.warn('Datos del restaurante no disponibles; se mantienen los del HTML', err);
  }
}

// Category cover images edited from the admin panel (manifest "img").
function applyCategoryImages(categories, layout) {
  if (!categories) return;
  for (const cat of categories) {
    if (!cat.img) continue;
    const files = cat.file ? [cat.file] : (cat.subcategories || []).map(sub => sub.file);
    const section = files.map(file => layout.top.get(file)).find(Boolean);
    if (!section) continue;
    let img = section.querySelector('.card-img');
    if (!img) {
      // Categories created from the panel have no cover in index.html yet.
      const figure = document.createElement('figure');
      figure.className = 'card-media';
      img = document.createElement('img');
      img.className = 'card-img';
      img.alt = `${cat.title || 'Categoría'} - imagen representativa`;
      figure.appendChild(img);
      section.prepend(figure);
    }
    img.src = encodeURI(cat.img);
  }
}

// Move sections, subcategories and nav tabs so they follow the manifest order set in the admin panel.
function applyManifestOrder(categories, layout) {
  if (!categories) return;
  const root = document.querySelector('main .container') || document.getElementById('grid-container');
  const tabList = document.querySelector('.nav-tabs');
  for (const cat of categories) {
    const subs = cat.subcategories || [];
    for (const sub of subs) {
      const el = layout.sub.get(sub.file);
      if (el && el.parentElement) el.parentElement.appendChild(el);
    }
    const files = cat.file ? [cat.file] : subs.map(sub => sub.file);
    const section = files.map(file => layout.top.get(file)).find(Boolean);
    if (!section || !root) continue;
    root.appendChild(section);
    if (tabList && section.id) {
      const tab = Array.from(tabList.querySelectorAll('.nav-tab'))
        .find(t => t.getAttribute('data-target') === section.id);
      const li = tab && tab.closest('li');
      if (li) tabList.appendChild(li);
    }
  }
}

async function loadFromManifest(container, renderedFiles, categories, layout) {
  if (!categories) {
    renderError(container);
    // Fallback legacy grid
    try {
      const r = await fetch(GRID_PATH, { cache: 'no-cache' });
      if (r.ok) container.innerHTML = await r.text();
    } catch (e) {
      console.error('Fallback failed', e);
    }
    return;
  }

  log('>>> categories:', categories.map(c => ({
    title: c.title,
    file: c.file,
    subcount: Array.isArray(c.subcategories) ? c.subcategories.length : 0
  })));

  for (const cat of categories) {
    // Si ya se renderizó ese JSON por placeholder, evitar duplicado
    if (cat.file && renderedFiles.has(cat.file)) {
      log('[SKIP CAT ya renderizada por placeholder]', cat.file);
      continue;
    }

    // 1) Categoría simple (un solo file)
    if (cat.file) {
      const { section, grid } = createSectionWithSeparator(cat.title || 'Categoría');
      layout.top.set(cat.file, section);
      try {
        const items = await fetchJSON(localizePath(cat.file));
        renderProductsIntoGrid(grid, items);
      } catch (err) {
        console.warn('No se pudo cargar productos de', cat.file, err);
        const warn = document.createElement('div');
        warn.className = 'notice';
        warn.textContent = 'No hay productos disponibles para esta categoría.';
        section.appendChild(warn);
      }
      container.appendChild(section);
      continue;
    }

    // 2) Categoría con subcategorías (caso "Platos")
    if (Array.isArray(cat.subcategories) && cat.subcategories.length) {
      // New subcategories join the group's existing slot in index.html when there is one.
      const anchor = cat.subcategories.find(sub => renderedFiles.has(sub.file));
      const anchorEl = anchor && Array.from(document.querySelectorAll('[data-products]'))
        .find(el => el.getAttribute('data-products') === anchor.file);
      const host = anchorEl ? anchorEl.parentElement : null;
      const parent = host || createSectionWithSeparator(cat.title || 'Categoría').section;
      let added = false;

      for (const sub of cat.subcategories) {
        // Evita duplicado si la subcat ya se pintó por placeholder
        if (sub.file && renderedFiles.has(sub.file)) {
          log('[SKIP SUB ya renderizada por placeholder]', sub.file);
          continue;
        }

        const { section, grid } = createSubcategorySection(sub.title || 'Subcategoría');
        parent.appendChild(section);
        layout.sub.set(sub.file, section);
        layout.top.set(sub.file, (host && host.closest('.category-section')) || parent);
        added = true;

        try {
          const items = await fetchJSON(localizePath(sub.file));
          renderProductsIntoGrid(grid, items);
        } catch (err) {
          console.warn(`No se pudo cargar ${sub.file}`, err);
          const warn = document.createElement('div');
          warn.className = 'notice';
          warn.textContent = `No hay productos disponibles para "${sub.title}".`;
          section.appendChild(warn);
        }
      }

      if (!host && added) container.appendChild(parent);
      continue;
    }

    // 3) Categoría sin datos
    const empty = document.createElement('section');
    empty.className = 'category-section';
    const sep2 = document.createElement('div');
    sep2.className = 'section-separator';
    const h2 = document.createElement('h2');
    h2.className = 'separator-title';
    h2.textContent = cat.title || 'Categoría';
    sep2.appendChild(h2);
    empty.appendChild(sep2);
    const muted = document.createElement('div');
    muted.className = 'notice';
    muted.textContent = 'Sin contenido.';
    empty.appendChild(muted);
    container.appendChild(muted);
  }
}

/* ---------- Render principal ---------- */

async function renderAll() {
  if (location.protocol === 'file:') {
    const mainEl = document.querySelector('main') || document.body;
    mainEl.innerHTML = `
      <div style="max-width:720px;margin:48px auto;padding:24px;border:1px solid #e0c59c;background:#fff9f0;border-radius:16px;color:#3b2f24;font-family:Arial,sans-serif;line-height:1.5;">
        <h2 style="margin-top:0;">Menú no disponible al abrir el archivo directamente</h2>
        <p>Este proyecto carga los productos desde archivos JSON y necesita ejecutarse desde un servidor local.</p>
        <p><strong>Solución:</strong> abrí <code>INICIAR.cmd</code> o ejecutá en la carpeta del proyecto:</p>
        <pre style="background:#f4eee3;padding:12px;border-radius:10px;overflow:auto;">python server.py</pre>
        <p>Luego entrá a <a href="http://localhost:8000/" style="color:#b06a00;">http://localhost:8000/</a>.</p>
      </div>
    `;
    return;
  }

  // 0) Contenedor donde pintaremos (si no existe, se crea)
  let container = document.getElementById('grid-container');
  const mainEl = document.querySelector('main') || document.body;
  if (!container) {
    container = document.createElement('section');
    container.id = 'grid-container';
    container.setAttribute('aria-label', 'Lista de productos');
    mainEl.appendChild(container);
  }

  await ensureCardTemplate();
  await applyUITranslations();
  await applySiteInfo();
  // 1) Procesar placeholders explícitos (respetar orden del HTML)
  const placeholders = Array.from(document.querySelectorAll('[data-products]'));
  const renderedFiles = new Set();
  const categories = await loadManifest();
  const entries = categories ? manifestEntries(categories) : null;
  const isSpanish = detectLenguaje() === 'es';
  const layout = { top: new Map(), sub: new Map() }; // data file -> DOM section, used for ordering

  for (const el of placeholders) {
    const file = el.getAttribute('data-products');
    if (!file) continue;
    const entry = entries && entries.get(file);

    // Category deleted from the admin panel: hide its hardcoded slot.
    if (entries && !entry) {
      el.style.display = 'none';
      continue;
    }

    // Category renamed from the admin panel (Spanish titles live in the manifest).
    let title = el.getAttribute('data-title');
    if (entry && isSpanish) {
      if (title) title = entry.title;
      else {
        const heading = el.closest('.category-section')?.querySelector('.titulo-de-tarjeta');
        if (heading) heading.textContent = entry.title;
      }
    }
    const topSection = el.closest('.category-section');
    if (topSection) layout.top.set(file, topSection);
    if (el.classList.contains('subcat')) layout.sub.set(file, el);
    const localizedFile = localizePath(file);

    // Limpia el placeholder y agrega su separador si corresponde
    el.innerHTML = '';
    if (title) {
      if (title) {
        const sep = document.createElement('div');
        sep.className = 'section-separator';
        const h = document.createElement('h2');
        h.className = 'separator-title';
        h.textContent = title;
        sep.appendChild(h);
        el.appendChild(sep);
      }
    }
    // Crea su grid local
    const grid = document.createElement('div');
    grid.className = 'product-grid';
    el.appendChild(grid);

    // Carga y render
    try {
      log('[PLACEHOLDER]', { title, file });
      const r = await fetch(localizedFile, { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      const products = data.products || data;
      renderProductsIntoGrid(grid, products);
      renderedFiles.add(file);
    } catch (err) {
      console.warn('No se pudo cargar', file, err);
      const warn = document.createElement('div');
      warn.className = 'notice';
      warn.textContent = 'No hay productos disponibles para esta sección.';
      el.appendChild(warn);
    }
  }

  // Hide sections (and their nav tabs) whose slots were all deleted.
  document.querySelectorAll('.category-section').forEach(section => {
    const slots = Array.from(section.querySelectorAll('[data-products]'));
    if (!slots.length || !slots.every(slot => slot.style.display === 'none')) return;
    section.style.display = 'none';
    document.querySelectorAll('.nav-tab').forEach(tab => {
      if (tab.getAttribute('data-target') === section.id) (tab.closest('li') || tab).style.display = 'none';
    });
  });

  // 2) Además, cargar el manifest para el resto (incluye "Platos" con subcategorías)
  await loadFromManifest(container, renderedFiles, categories, layout);
  applyManifestOrder(categories, layout);
  applyCategoryImages(categories, layout);
}

document.addEventListener('DOMContentLoaded', renderAll);

document.addEventListener('DOMContentLoaded', () => {
  const nav = document.querySelector('.nav-tabs-container');
  const tabs = document.querySelectorAll('.nav-tab');
  const main = document.querySelector('main') || document.body;
  if (!nav) return;

  /* --- Sentinel: se inserta justo antes del nav --- */
  let sentinel = document.getElementById('nav-sentinel');
  if (!sentinel) {
    sentinel = document.createElement('div');
    sentinel.id = 'nav-sentinel';
    sentinel.style.position = 'relative';
    sentinel.style.width = '100%';
    sentinel.style.height = '1px';
    nav.parentNode.insertBefore(sentinel, nav);
  }

  /* --- Spacer: reserva de espacio justo después del nav --- */
  let spacer = document.getElementById('nav-spacer');
  if (!spacer) {
    spacer = document.createElement('div');
    spacer.id = 'nav-spacer';
    // Lo insertamos inmediatamente después del nav
    nav.parentNode.insertBefore(spacer, nav.nextSibling);
  }
  /* --- Medición robusta de altura del nav --- */
  const getNavHeight = () => Math.ceil(nav.offsetHeight || 0);
  const setNavHeightVar = () => {
    document.documentElement.style.setProperty('--nav-height', `${getNavHeight()}px`);
  };

  setNavHeightVar();

  const ro = new ResizeObserver(setNavHeightVar);
  ro.observe(nav);
  window.addEventListener('resize', setNavHeightVar, { passive: true });
  window.addEventListener('load', setNavHeightVar, { once: true });

  /* --- Sticky visual + Fallback Fixed controlado por IO --- */
  let fixedActive = false;

  const io = new IntersectionObserver((entries) => {
    const e = entries[0];

    const reached = !e.isIntersecting;

    // Estado visual (sombra, etc.)
    nav.classList.toggle('is-stuck', reached);

    if (reached) {
      // Modo fixed (overlay) sin mover el contenido
      nav.classList.add('fixed');
      fixedActive = true;

      // Reserva el espacio del nav para que el contenido NO suba
      spacer.style.height = `${getNavHeight()}px`;
    } else {
      nav.classList.remove('fixed');
      fixedActive = false;

      // Quita la reserva: el nav vuelve a ocupar su lugar naturalmente
      spacer.style.height = '0px';
    }

    setNavHeightVar();
  }, { root: null, threshold: 0 });

  io.observe(sentinel);

  /* --- Scroll de tabs: no tapa contenido --- */
  function scrollToId(id) {
    const target = document.getElementById(id);
    if (!target) return;

    // Altura real del header en este instante
    const h = getNavHeight();

    // Refuerzo: compensación inline para el destino
    target.style.scrollMarginTop = `${h}px`;

    // Scroll manual con offset exacto (evita pisado incluso si sticky cambia durante el scroll)
    const top = target.getBoundingClientRect().top + window.pageYOffset - h;

    window.scrollTo({
      top,
      behavior: 'smooth'
    });
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const id = tab.getAttribute('data-target');
      if (!id) return;
      scrollToId(id);
    });
  });

  /* --- Navegación por hash (#entradas, etc.) --- */
  function scrollToHashIfPresent() {
    const id = decodeURIComponent(location.hash.replace('#', ''));
    if (!id) return;
    scrollToId(id);
  }
  window.addEventListener('hashchange', scrollToHashIfPresent);
  // Si la página abre con un hash ya presente:
  scrollToHashIfPresent();

  /* --- (Opcional) Diagnóstico: detectar padres que rompan sticky --- */
  (function warnStickyBreakers(el) {
    let p = el.parentElement;
    while (p) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden)/.test(cs.overflow) || cs.transform !== 'none') {
        console.warn('[Sticky] Padre con overflow/transform detectado:', p);
        break;
      }
      p = p.parentElement;
    }
  })(nav);
});

//daina