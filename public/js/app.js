/**
 * app.js
 * -----------------------------------------------------------------------
 * Frontend logic for the Supermarket Assistant Chatbot.
 *
 * Responsibilities:
 *   - Send the customer's typed message to POST /api/query.
 *   - Render the conversation as chat bubbles.
 *   - Render/refresh the printable "Shelf List" panel with the matched
 *     items, and enable the Print button once there is something to print.
 *   - Power the "Browse products" reference modal via GET /api/products.
 * -----------------------------------------------------------------------
 */

const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const chatWindow = document.getElementById('chatWindow');
const quickChips = document.getElementById('quickChips');

const printBtn = document.getElementById('printBtn');
const clearBtn = document.getElementById('clearBtn');
const itemCount = document.getElementById('itemCount');
const emptyState = document.getElementById('emptyState');
const shelfTable = document.getElementById('shelfTable');
const shelfTableBody = document.getElementById('shelfTableBody');
const notFoundArea = document.getElementById('notFoundArea');
const printHeading = document.getElementById('printHeading');
const printDate = document.getElementById('printDate');

const browseBtn = document.getElementById('browseBtn');
const closeBrowseBtn = document.getElementById('closeBrowseBtn');
const browseModal = document.getElementById('browseModal');
const browseTableBody = document.getElementById('browseTableBody');

// Small icon per product category, purely decorative, to make the shelf
// list and browse panel easier to scan at a glance.
const CATEGORY_ICONS = {
  'Fruits & Vegetables': '🍎',
  'Dairy': '🥛',
  'Household': '🧴',
  'Bakery': '🍞',
  'Grains & Staples': '🌾',
  'Meat & Poultry': '🍗',
  'Personal Care': '🧼',
  'Beverages': '🥤'
};
function categoryIcon(category) {
  return CATEGORY_ICONS[category] || '🛒';
}

// Running, de-duplicated shelf list shown in the print panel. Keyed by
// product name so repeated requests for the same item don't duplicate rows.
let shelfList = new Map();

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  sendMessage(text);
  chatInput.value = '';
});

quickChips.addEventListener('click', (e) => {
  if (e.target.classList.contains('chip')) {
    sendMessage(e.target.textContent);
  }
});

printBtn.addEventListener('click', () => window.print());

clearBtn.addEventListener('click', () => {
  shelfList = new Map();
  emptyState.classList.remove('hidden');
  shelfTable.classList.add('hidden');
  printHeading.classList.add('hidden');
  notFoundArea.classList.add('hidden');
  printBtn.disabled = true;
  clearBtn.classList.add('hidden');
  itemCount.classList.add('hidden');
});

browseBtn.addEventListener('click', openBrowseModal);
closeBrowseBtn.addEventListener('click', () => browseModal.classList.add('hidden'));
browseModal.addEventListener('click', (e) => {
  if (e.target === browseModal) browseModal.classList.add('hidden');
});

/**
 * Sends the customer's message to the backend NLP endpoint, then renders
 * both the chat response and the printable shelf list.
 * @param {string} text
 */
async function sendMessage(text) {
  addMessage('user', escapeHtml(text));

  const typingEl = addMessage('bot', '<em>Thinking...</em>');

  try {
    const res = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text })
    });
    const data = await res.json();

    if (!res.ok) {
      typingEl.querySelector('.bubble').innerHTML = escapeHtml(data.error || 'Something went wrong.');
      return;
    }

    renderBotReply(typingEl, data);
    updateShelfList(data.found);
  } catch (err) {
    typingEl.querySelector('.bubble').innerHTML = 'Sorry, I could not reach the server. Please try again.';
  }
}

/**
 * Fills in the bot's chat bubble with the matched shelf results.
 */
function renderBotReply(messageEl, data) {
  const bubble = messageEl.querySelector('.bubble');

  if (data.found.length === 0 && data.notFound.length === 0) {
    bubble.innerHTML = "I couldn't identify any products in that message. Try naming items directly, e.g. \"milk and bread\".";
    return;
  }

  let html = '';
  if (data.found.length > 0) {
    html += data.found
      .map(
        (item) =>
          `<div class="shelf-line"><span>${categoryIcon(item.category)} ${escapeHtml(item.name)}</span><span class="shelf-tag">${escapeHtml(item.shelf)}</span></div>`
      )
      .join('');
  }
  if (data.notFound.length > 0) {
    html += `<div class="miss-line">Sorry, I couldn't find the product "${data.notFound.map(escapeHtml).join(', ')}" in the product list.</div>`;
  }

  bubble.innerHTML = html;
}

/**
 * Adds a chat bubble to the conversation window and returns its element.
 */
function addMessage(role, html) {
  const wrap = document.createElement('div');
  wrap.className = `message ${role}`;
  wrap.innerHTML = `
    <div class="avatar">${role === 'bot' ? '🤖' : '🧑'}</div>
    <div class="bubble">${html}</div>
  `;
  chatWindow.appendChild(wrap);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return wrap;
}

/**
 * Merges newly found items into the running shelf list and re-renders
 * the printable summary panel.
 */
function updateShelfList(found) {
  for (const item of found) {
    shelfList.set(item.name, item);
  }

  if (shelfList.size === 0) return;

  emptyState.classList.add('hidden');
  shelfTable.classList.remove('hidden');
  printHeading.classList.remove('hidden');
  clearBtn.classList.remove('hidden');
  itemCount.classList.remove('hidden');
  printBtn.disabled = false;
  printDate.textContent = `Generated ${new Date().toLocaleString()}`;

  const rows = Array.from(shelfList.values());
  itemCount.textContent = rows.length;
  shelfTableBody.innerHTML = rows
    .map(
      (item, i) => `
      <tr>
        <td>${i + 1}</td>
        <td class="item-cell">${categoryIcon(item.category)} ${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.category)}</td>
        <td>${escapeHtml(item.aisle)}</td>
        <td class="shelf-cell"><span class="shelf-pill">${escapeHtml(item.shelf)}</span></td>
      </tr>`
    )
    .join('');
}

/**
 * Loads the full product catalogue and renders it in the "Browse
 * products" modal.
 */
async function openBrowseModal() {
  browseModal.classList.remove('hidden');
  if (browseTableBody.dataset.loaded) return;

  const res = await fetch('/api/products');
  const products = await res.json();

  browseTableBody.innerHTML = products
    .map(
      (p) => `
      <tr>
        <td class="item-cell">${categoryIcon(p.category)} ${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.category)}</td>
        <td>${escapeHtml(p.aisle)}</td>
        <td class="shelf-cell"><span class="shelf-pill">${escapeHtml(p.shelf)}</span></td>
      </tr>`
    )
    .join('');

  browseTableBody.dataset.loaded = 'true';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
