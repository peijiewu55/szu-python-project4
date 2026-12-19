'use strict';
const $ = selector => document.querySelector(selector);
const {gallery, result: initial} = JSON.parse($('#state').textContent);
const album = $('#album'), viewer = $('#viewer'), form = $('#search');
// Only the opening spread uses this arrangement. Every index still points into
// the original gallery, so the first card (index 7) is always labeled 08.
const order = [7, 6, 1, 3, 4, 0, 2, 8, 9, 5].filter(i => i < gallery.length);
for (let i = 10; i < gallery.length; i++) order.push(i);
const titles = ['At Home', 'Island Pops', 'Mary Lincoln', 'Bleecker St.', 'Birds in Flight',
                'The Athletic', 'Tucker 48', 'Chengdu', 'Michelangelo', 'Auvers'];
const mounts = ['classic', 'corners', 'paperclip', 'ruled', 'classic', 'darkroom', 'corners', 'paperclip', 'ruled', 'classic'];
const title = i => titles[i] || 'Photo ' + serial(i);
const serial = i => String(i + 1).padStart(2, '0');
let result = initial, bookmarks = false, shown = [], current, z = 2, drag, timer, previewUrl;
const key = 'shiying.pressed.v1';
// Store image paths so that reranking the results never moves a bookmark.
const saved = new Set();
try {
  for (const image of JSON.parse(localStorage.getItem(key) || '[]')) saved.add(image);
} catch { /* Private browsing still supports session-only bookmarks. */ }
const marked = i => saved.has(gallery[i].image);

function notify(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  timer = setTimeout(() => $('#toast').classList.remove('visible'), 2050);
}

function refreshMarks() {
  const count = gallery.filter((_, i) => marked(i)).length;
  $('#count').textContent = count || '';
  for (const slot of album.querySelectorAll('.slot')) {
    const i = Number(slot.dataset.id), button = slot.querySelector('.save');
    button.setAttribute('aria-pressed', marked(i));
    button.title = marked(i) ? '取下叶子书签' : '夹入叶子书签';
    button.setAttribute('aria-label', button.title + ' · ' + title(i));
  }
  if (current !== undefined) {
    $('#keep span').textContent = marked(current) ? '取下书签' : '夹入书签';
    $('#keep').setAttribute('aria-pressed', marked(current));
  }
}

function toggle(i) {
  const path = gallery[i].image;
  if (saved.has(path)) saved.delete(path);
  else saved.add(path);
  let message = marked(i) ? '已夹入银杏叶书签' : '已取下书签';
  try { localStorage.setItem(key, JSON.stringify([...saved])); }
  catch { message += '（仅本页有效）'; }
  if (bookmarks && !viewer.open) render();
  else refreshMarks();
  if (!viewer.open) notify(message);
}

// Anchor each keepsake to a row. Manual offsets live on the element, separate
// from these coordinates, so resizing a photo doesn't undo a user's placement.
const souvenirs = {
  maple:'红枫叶', envelope:'航空信封', butterfly:'蓝蝶', ticket:'旧车票',
  key:'黄铜钥匙', crane:'白鹤邮票', blossom:'勿忘我', film:'胶卷', compass:'指南针'
};
const ornaments = {...souvenirs, fern:'蕨叶', stamp:'山水邮票', flowers:'小黄花'};
function decorate() {
  const slots = album.querySelectorAll('.slot');
  const unused = new Map([...album.querySelectorAll('.trim')].map(el => [el.dataset.anchor, el]));
  const width = album.clientWidth;
  if (!width) return;
  function place(index, name, left, y, size, tilt) {
    const target = slots[index];
    if (!target) return;
    const anchor = index + '-' + name;
    let art = unused.get(anchor);
    if (!art) {
      art = document.createElement('span');
      art.dataset.anchor = anchor;
      art.className = 'art trim ' + name + (name in souvenirs ? ' souvenir' : '');
      art.tabIndex = 0;
      art.role = 'img';
      art.title = ornaments[name] + ' · 拖动或用方向键移动';
      art.setAttribute('aria-label', art.title);
      draggable(art, art);
      art.onkeydown = nudge;
      album.append(art);
    }
    unused.delete(anchor);
    art.style.left = left + '%';
    art.style.top = (target.offsetTop + width*y/100) + 'px';
    art.style.width = size + '%';
    art.style.setProperty('--angle', tilt + 'deg');
  }
  if (innerWidth <= 560) {
    place(0,'fern',83,43,18,-14);
    place(1,'stamp',-2,13,15,-10);
    place(2,'flowers',76,16,22,12);
    place(3,'butterfly',-3,5,20,-23);
    place(4,'maple',80,27,20,18);
    place(5,'key',-2,8,19,-22);
    place(6,'crane',84,16,15,12);
    place(7,'ticket',-3,8,26,-18);
    place(8,'blossom',76,8,22,12);
    place(9,'film',-1,21,17,-14);
  } else if (innerWidth < 1000) {
    place(2,'fern',37,-9,16,-10);
    place(2,'stamp',39.5,15,10,-8);
    place(4,'flowers',44,20,12,20);
    place(0,'butterfly',-4,18,10,-25);
    place(3,'crane',93,6,9,15);
    place(5,'maple',92,-4,11,22);
    place(6,'ticket',-3,-2,16,-18);
    place(7,'key',92,20,11,-12);
    place(8,'blossom',37,-7,15,-18);
    place(8,'compass',40,14,10,9);
  } else {
    place(3,'fern',41,-6,14,-12);
    place(3,'stamp',44,15,9,-8);
    place(2,'flowers',68,18,9,15);
    place(8,'flowers',41,0,13,-15);
    place(8,'crane',44,21,8,8);
    // Scatter out into the real margins on wide monitors. At narrower desktop
    // widths let the objects just overlap the paper instead of cropping them.
    const margin = album.getBoundingClientRect().left * 100 / width;
    function edge(index, name, right, y, size, tilt, distance) {
      const gap = Math.max(-size * .49, Math.min(margin - size - 1, margin*distance - size/2));
      place(index, name, right ? 100 + gap : -gap - size, y, size, tilt);
    }
    edge(0,'ticket',false,6,13,-19,.53);
    edge(0,'maple',false,20,11,21,.27);
    edge(2,'butterfly',true,4,11,17,.36);
    edge(3,'compass',false,13,9,-23,.60);
    edge(4,'envelope',true,3,13,13,.52);
    edge(5,'blossom',false,5,11,-28,.27);
    edge(7,'key',true,9,10,16,.36);
    edge(8,'film',false,11,11,-9,.49);
    edge(9,'stamp',true,6,8,12,.58);
  }
  unused.forEach(el => el.remove());
}

function printCard(i, position) {
  const card = $('#print').content.firstElementChild.cloneNode(true);
  const kind = mounts[position % mounts.length];
  card.dataset.id = i;
  card.classList.add(kind);
  const holder = card.querySelector('.print');
  const face = card.querySelector('.open');
  const photo = card.querySelector('img');
  photo.src = '/' + gallery[i].image;
  photo.alt = title(i);
  face.setAttribute('aria-label', '查看照片 · ' + title(i));
  face.title = '点开看原图 · 拖动摆放';
  card.querySelector('.caption').textContent = title(i);
  // Only the album thumbnails are cropped. The reader shows the entire source.
  const ratio = i === 6 ? 1.76 : kind === 'paperclip' ? 1 : kind === 'ruled' ? 1.22 : 1.42;
  card.style.setProperty('--ratio', ratio);
  photo.style.transform = i === 6 ? 'scale(1.04)' : 'scale(1.25)';
  photo.style.transformOrigin = i === 6 ? '50% 70%' : '50% 54%';
  if (kind === 'classic' || kind === 'ruled') {
    card.querySelector('.fastener').classList.add('art', kind === 'ruled' ? 'check' : 'tape');
  }
  if (result && !bookmarks) {
    const tag = document.createElement('span');
    tag.className = 'score';
    tag.textContent = '№ ' + serial(i) + ' · ' + result.scores[i].toFixed(4);
    holder.append(tag);
    if (!position) {
      const best = document.createElement('span');
      best.className = 'winner';
      best.textContent = 'BEST MATCH';
      holder.append(best);
    }
  }
  card.querySelector('.save').onclick = () => toggle(i);
  face.onclick = e => {
    if (e.detail && face.dataset.dragged) return;
    showPhoto(i);
  };
  draggable(face, card);
  return card;
}

function render() {
  shown = bookmarks ? order.filter(marked) : result ? result.order : order;
  $('#heading').textContent = bookmarks ? '叶子书签' : result ? '检索结果' : '照片手札';
  $('#shelf').hidden = bookmarks;
  $('#return').hidden = !(result || bookmarks);
  $('#return span').textContent = bookmarks && result ? '返回结果' : '返回手札';
  $('#empty').hidden = shown.length > 0;
  $('#results').hidden = !result || bookmarks;
  if (!$('#results').hidden) {
    const first = shown[0], q = result.query;
    $('#best').textContent = (q ? '“' + q + '”' : '图搜文') + ' · 最佳匹配 ' +
      serial(first) + ' / ' + result.scores[first].toFixed(4);
    $('#match').textContent = gallery[first].caption;
    $('#graph').src = 'data:image/png;base64,' + result.chart;
    $('#preview').hidden = !previewUrl || Boolean(q);
    if (previewUrl && !q) $('#preview').src = previewUrl;
  }
  z = 2;
  $('#reset').hidden = true;
  album.replaceChildren(...shown.map(printCard));
  refreshMarks();
  decorate();
}

function draggable(handle, card) {
  handle.addEventListener('pointerdown', event => pickUp(event, card));
  handle.addEventListener('pointermove', move);
  handle.addEventListener('lostpointercapture', release);
}

function origin(card) {
  const box = card.getBoundingClientRect();
  const albumBox = album.getBoundingClientRect();
  const dx = parseFloat(card.style.getPropertyValue('--dx')) || 0;
  const dy = parseFloat(card.style.getPropertyValue('--dy')) || 0;
  // The horizontal canvas spans the whole page, including both notebook margins.
  const inset = Math.min(18, (document.documentElement.clientWidth - box.width) / 2);
  return {card, dx, dy, left:inset - box.left, right:document.documentElement.clientWidth - inset - box.right,
          top:albumBox.top - box.top, bottom:albumBox.bottom - box.bottom};
}
function shift(start, x, y) {
  const limit = (n, low, high) => Math.max(low, Math.min(high, n));
  const {card, dx, dy, left, right, top, bottom} = start;
  card.style.setProperty('--dx', dx + limit(x,left,right) + 'px');
  card.style.setProperty('--dy', dy + limit(y,top,bottom) + 'px');
  $('#reset').hidden = false;
}
function nudge(e) {
  const arrow = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if (!arrow) return;
  e.preventDefault();
  const step = e.shiftKey ? 32 : 8;
  e.currentTarget.style.zIndex = ++z;
  shift(origin(e.currentTarget), arrow[0]*step, arrow[1]*step);
}
function pickUp(e, card) {
  if (!e.isPrimary || e.button !== 0 || drag) return;
  const face = e.currentTarget;
  delete face.dataset.dragged;
  if (e.pointerType === 'touch' && face !== card && !e.target.closest('.caption')) return;
  drag = {...origin(card), face, pointer:e.pointerId, x:e.pageX, y:e.pageY};
  face.setPointerCapture(e.pointerId);
}
function move(e) {
  if (!drag || drag.pointer !== e.pointerId || drag.face !== e.currentTarget) return;
  const {card,face,x,y} = drag;
  if (!face.dataset.dragged && Math.hypot(e.pageX-x,e.pageY-y) < 5) return;
  if (!face.dataset.dragged) {
    face.dataset.dragged = 'yes';
    card.classList.add('moving');
    card.style.zIndex = ++z;
  }
  shift(drag, e.pageX-x, e.pageY-y);
}
function release(e) {
  if (!drag || drag.pointer !== e.pointerId) return;
  drag.card.classList.remove('moving');
  drag = null;
}
function reset() {
  for (const slot of album.querySelectorAll('.slot,.trim')) {
    slot.style.removeProperty('--dx');
    slot.style.removeProperty('--dy');
    slot.style.removeProperty('z-index');
  }
  $('#reset').hidden = true;
  z = 2;
}
$('#reset').onclick = () => {reset(); notify('照片和小物件已放回原位');};
let lastWidth = document.documentElement.clientWidth;
function layout() {
  const width = document.documentElement.clientWidth;
  if (Math.abs(lastWidth - width) > 28) {
    reset();
    lastWidth = width;
  }
  decorate();
}
new ResizeObserver(layout).observe(album);
window.addEventListener('resize',layout);

function turn(back) {
  viewer.classList.remove('zoom');
  $('.turn').classList.toggle('turned',back);
  $('.front').setAttribute('aria-hidden',back);
  $('.back').setAttribute('aria-hidden',!back);
  $('#flip span').textContent = back ? '翻到正面' : '翻到背面';
}
function showPhoto(i) {
  current = i;
  const row = gallery[i];
  $('#full').src = '/' + row.image;
  $('#full').alt = row.caption;
  $('#title').textContent = title(i);
  $('#number').textContent = '№ ' + serial(i) + (result && !bookmarks ? '   /   ' + result.scores[i].toFixed(4) : '');
  $('#story').textContent = row.headline;
  $('#caption').textContent = row.caption;
  $('#previous').disabled = $('#next').disabled = shown.length === 1;
  turn(false);
  refreshMarks();
  if (!viewer.open) viewer.showModal();
  $('.reader').scrollTop = 0;
}
function step(delta) {
  showPhoto(shown[(shown.indexOf(current) + delta + shown.length) % shown.length]);
}
$('#flip').onclick = () => turn(!$('.turn').classList.contains('turned'));
$('#keep').onclick = () => toggle(current);
$('#previous').onclick = () => step(-1);
$('#next').onclick = () => step(1);
$('#full').onclick = () => viewer.classList.toggle('zoom');
viewer.onkeydown = event => {
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
};
viewer.onclose = () => {
  if (bookmarks && shown.some(id => !marked(id))) render();
};
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
}
$('#random').onclick = () => {
  const pool = shown.length ? shown : order;
  if (!shown.length) { bookmarks = false; render(); }
  $('#random').classList.add('snap');
  setTimeout(() => {
    $('#random').classList.remove('snap');
    showPhoto(pool[Math.floor(Math.random()*pool.length)]);
  },250);
};
$('#help').onclick = () => $('#instructions').showModal();
$('#top').onclick = () => window.scrollTo({top:0,behavior:'smooth'});
$('#shelf').onclick = () => {bookmarks = true;render();};
$('#return').onclick = $('#browse').onclick = () => {
  if (bookmarks) bookmarks = false;
  else {
    result = null;
    form.reset();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  $('#status').hidden = true;
  render();
};

function statusMessage(text, busy = false) {
  const status = $('#status');
  status.hidden = !text;
  status.textContent = text;
  status.classList.toggle('loading',busy);
}
async function retrieve(file) {
  if (form.getAttribute('aria-busy') === 'true') return;
  const data = new FormData();
  if (file) {
    if (file.size > 8000000 || !file.size) return statusMessage('请选择一张 8 MB 以内的非空照片。');
    data.append('photo',file);
  } else {
    const query = form.elements.q.value.trim();
    if (!query) return statusMessage('请输入英文描述，例如 a panda。');
    data.append('q',query);
  }
  form.setAttribute('aria-busy','true');
  for (const b of form.querySelectorAll('button')) b.disabled = true;
  statusMessage('正在冲洗照片…',true);
  try {
    const response = await fetch('/search',{method:'POST',body:data});
    const payload = await response.json();
    if (!response.ok) return statusMessage(typeof payload.detail === 'string' ? payload.detail : '请检查文字或照片格式。');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = file ? URL.createObjectURL(file) : null;
    if (file) form.reset();
    bookmarks = false;
    result = payload;
    statusMessage('');
    render();
    window.scrollTo(0,0);
  } catch {
    statusMessage('未能完成检索，请检查本地服务后重试。');
  } finally {
    form.removeAttribute('aria-busy');
    for (const b of form.querySelectorAll('button')) b.disabled = false;
  }
}
form.onsubmit = event => {event.preventDefault();retrieve();};
$('#upload').onclick = () => $('#file').click();
$('#file').onchange = e => {
  const file = e.target.files[0];
  if (file) retrieve(file);
  e.target.value = '';
};
window.ondragover = e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  if (!$('dialog[open]')) $('#drop').hidden = false;
};
window.ondragleave = e => {if (!e.relatedTarget) $('#drop').hidden = true;};
window.ondrop = e => {
  e.preventDefault();
  $('#drop').hidden = true;
  if (!$('dialog[open]') && e.dataTransfer.files.length) retrieve(e.dataTransfer.files[0]);
};
if (initial) form.elements.q.value = initial.query;
render();
