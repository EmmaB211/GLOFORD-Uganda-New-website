(() => {
  const nav = document.querySelector('#nav');
  if (!nav) return;

  const content = document.querySelector('#content');
  const title = document.querySelector('#pageTitle');
  const eyebrow = document.querySelector('#eyebrow');
  const api = 'php/admin-messages.php';

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[char]);

  function showLogin(message = '') {
    content.innerHTML = `<section class="card inbox-login"><h2>Sign in to the messages inbox</h2>
      <p>Contact forms and suggestion-box messages are private and require the inbox password.</p>
      ${message ? `<p class="inbox-error" role="alert">${escapeHtml(message)}</p>` : ''}
      <form id="inboxLogin"><div class="field"><label for="inboxPassword">Inbox password</label>
      <input id="inboxPassword" name="password" type="password" autocomplete="current-password" required></div>
      <button class="primary" type="submit">Sign in</button></form></section>`;
    content.querySelector('#inboxLogin').addEventListener('submit', login);
  }

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options });
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error('The PHP inbox API is unavailable. Use PHP hosting to view and receive submissions.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(result?.message || `Inbox request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    if (!result?.ok) throw new Error(result?.message || 'Inbox request failed.');
    return result;
  }

  async function login(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const password = new FormData(event.currentTarget).get('password');
    button.disabled = true;
    try {
      await request(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', password })
      });
      await loadMessages();
    } catch (error) {
      showLogin(error.message);
    }
  }

  function messageCard(message) {
    const fields = message.fields || {};
    const category = message.type === 'suggestion' ? (fields.kind || 'Suggestion') : 'Contact message';
    const subject = fields.subject || fields.about || category;
    const body = fields.message || '(No message text)';
    const sender = message.anonymous ? 'Anonymous' : (message.name || 'Website visitor');
    const date = message.received_at ? new Date(message.received_at).toLocaleString() : 'Date unavailable';
    const email = !message.anonymous && message.email
      ? `<a href="mailto:${escapeHtml(message.email)}">${escapeHtml(message.email)}</a>` : '';
    const phone = !message.anonymous && fields.phone ? `<span>${escapeHtml(fields.phone)}</span>` : '';

    return `<article class="inbox-message">
      <header><div><span class="pill">${escapeHtml(category)}</span><h2>${escapeHtml(subject)}</h2>
      <p class="inbox-meta">${escapeHtml(sender)} ${email ? `· ${email}` : ''} ${phone ? `· ${phone}` : ''}</p>
      <small>${escapeHtml(date)} · Ref ${escapeHtml(message.reference || '')}</small></div>
      <button class="delete-btn" type="button" data-message-delete="${escapeHtml(message.id)}">Delete</button></header>
      ${fields.about && message.type === 'suggestion' ? `<p><b>Area:</b> ${escapeHtml(fields.about)}</p>` : ''}
      <div class="inbox-body">${escapeHtml(body)}</div>
    </article>`;
  }

  async function loadMessages() {
    content.innerHTML = '<div class="card"><p>Loading messages…</p></div>';
    try {
      const result = await request(api);
      active = true;
      renderMessages(result.messages || []);
    } catch (error) {
      if (error.status === 401) showLogin();
      else showLogin(error.message);
    }
  }

  function renderMessages(messages) {
    content.innerHTML = `<div class="inbox-toolbar"><p>${messages.length} message${messages.length === 1 ? '' : 's'}</p>
      <div><button class="secondary" id="inboxRefresh" type="button">Refresh</button>
      <button class="secondary" id="inboxLogout" type="button">Sign out</button></div></div>
      <div class="inbox-notice">Messages are stored on the website server. Anonymous suggestions do not display sender details.</div>
      ${messages.length ? messages.map(messageCard).join('') : '<section class="card"><h2>Your inbox is empty</h2><p>Contact form and suggestion box submissions will appear here when the site is running on PHP hosting.</p></section>'}`;
    content.querySelector('#inboxRefresh').addEventListener('click', loadMessages);
    content.querySelector('#inboxLogout').addEventListener('click', logout);
    content.querySelectorAll('[data-message-delete]').forEach(button => {
      button.addEventListener('click', () => deleteMessage(button.dataset.messageDelete));
    });
  }

  async function deleteMessage(id) {
    if (!confirm('Permanently delete this message?')) return;
    try {
      await request(`${api}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadMessages();
    } catch (error) {
      if (error.status === 401) showLogin();
      else alert(error.message);
    }
  }

  async function logout() {
    try {
      await request(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' })
      });
      showLogin('You have signed out.');
    } catch (error) {
      showLogin(`Could not confirm sign-out: ${error.message}`);
    }
  }

  nav.addEventListener('click', event => {
    const clicked = event.target.closest('button[data-tab]');
    if (!clicked) return;
    const adminActions = document.querySelectorAll('#saveBtn, #resetBtn, #exportBtn');
    if (clicked.dataset.tab !== 'inbox') {
      adminActions.forEach(button => { button.hidden = false; });
      return;
    }
    const button = clicked;
    if (!button) return;
    adminActions.forEach(action => { action.hidden = true; });
    nav.querySelectorAll('button').forEach(item => item.classList.toggle('active', item === button));
    title.textContent = 'Messages inbox';
    eyebrow.textContent = 'PRIVATE INBOX';
    loadMessages();
  }, true);
})();
