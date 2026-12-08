// Progressive enhancement for the static site: live courses, enquiry storage and portal links.
// If the backend is not configured or unreachable, the original static content keeps working.
(function () {
  var cfg = window.AKSHAYA || {};
  var ok = !!(cfg.supabaseUrl && cfg.anonKey);

  function api(path, opts) {
    opts = opts || {};
    return fetch(cfg.supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json' },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { var e = new Error(t); e.status = r.status; throw e; });
      return r.status === 204 ? null : r.json();
    });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---- "Student login" becomes "My dashboard" when a portal session exists
  try {
    var host = new URL(cfg.supabaseUrl || 'http://x').hostname.split('.')[0];
    if (ok && localStorage.getItem('sb-' + host + '-auth-token')) {
      document.querySelectorAll('a[data-portal="login"]').forEach(function (a) { a.textContent = 'My dashboard'; a.setAttribute('href', 'portal/'); });
    }
  } catch (e) { /* storage blocked: keep the login link */ }

  // ---- courses.html: published courses from the database
  var grid = document.querySelector('[data-live-courses]');
  if (grid && ok) {
    var note = el('p', 'timing-note', 'Loading the latest courses…'); note.setAttribute('role', 'status');
    grid.parentNode.insertBefore(note, grid);
    var inr = function (p) { return 'Rs ' + (p / 100).toLocaleString('en-IN'); };
    api('public_course_catalog?select=id,title,description,grade,class_name,subject_name,mode,fee_paise,duration_text,schedule_summary,venue,seats_left,enrollment_open&order=grade').then(function (rows) {
      if (!rows.length) { note.remove(); return; }              // nothing published yet: keep the static programmes
      var wantMode = new URLSearchParams(location.search).get('mode');
      if (wantMode === 'online' || wantMode === 'offline') rows = rows.filter(function (r) { return r.mode === wantMode; });
      grid.textContent = '';
      rows.forEach(function (c) {
        var a = el('article', 'course reveal in');
        a.appendChild(el('span', 'tag', c.class_name + ' · ' + (c.subject_name || 'All subjects') + ' · ' + (c.mode === 'online' ? 'Online' : 'Offline')));
        a.appendChild(el('h3', null, c.title));
        if (c.description) a.appendChild(el('p', null, c.description.length > 160 ? c.description.slice(0, 157) + '…' : c.description));
        var ul = el('ul');
        [c.duration_text && 'Duration: ' + c.duration_text, c.schedule_summary, c.venue && 'Location: ' + c.venue, 'Fee: ' + inr(c.fee_paise)].filter(Boolean).forEach(function (t) { ul.appendChild(el('li', null, t)); });
        a.appendChild(ul);
        var foot = el('div', 'foot');
        foot.appendChild(el('span', 'seats', c.seats_left != null ? c.seats_left + ' seats left' : 'Limited seats'));
        var link = el('a', null, c.enrollment_open ? 'Enroll →' : 'Enquire →');
        link.href = c.enrollment_open ? 'portal/student/browse' : 'admission.html';
        foot.appendChild(link); a.appendChild(foot); grid.appendChild(a);
      });
      note.remove();
    }).catch(function () {
      note.textContent = 'Live course listings are unavailable right now. Showing our standard programmes; call 96201 00322 for current batches.';
    });
  }

  // ---- admission.html: store the enquiry securely (replaces the mailto fallback only when configured)
  var form = document.querySelector('.enquiry-form');
  if (form && ok) {
    var hp = el('input'); hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true');
    hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0'; form.appendChild(hp);
    var status = el('p'); status.setAttribute('role', 'status'); status.style.cssText = 'margin-top:.75rem;font-weight:700'; form.appendChild(status);
    form.addEventListener('submit', function (e) {
      e.stopImmediatePropagation(); e.preventDefault();       // runs before script.js's mailto handler
      var f = new FormData(form), btn = form.querySelector('button[type=submit]');
      btn.disabled = true; status.style.color = ''; status.textContent = 'Sending…';
      api('rpc/submit_enquiry', { method: 'POST', body: { p_name: f.get('name'), p_phone: f.get('phone'), p_course: f.get('course'), p_message: f.get('message') || null, p_website: f.get('website') || null } })
        .then(function () { status.style.color = '#1b6b3a'; status.textContent = 'Thank you! We have received your enquiry and will call you soon.'; form.reset(); })
        .catch(function (err) {
          status.style.color = '#b42318';
          status.textContent = /too many/i.test(err.message) ? 'We already have your enquiries. Please call 96201 00322.' : /invalid phone/i.test(err.message) ? 'Please enter a valid phone number.' : 'Sorry, we could not send your enquiry. Please call 96201 00322 or use WhatsApp.';
        }).finally(function () { btn.disabled = false; });
    }, true);
  }
})();
