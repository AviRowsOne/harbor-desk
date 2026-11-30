(function () {
  'use strict';

  var ACCOUNT = { email: 'sam.patel@harbor.test', password: 'Welcome1' };
  var TEAMS = ['Design', 'Engineering', 'Finance', 'People Ops', 'Support'];
  var state = {
    user: null,
    people: { page: 1, q: '', team: 'All', sort: '', dir: 'asc', seq: 0 },
    payroll: { year: String(new Date().getFullYear() - 1), team: 'All' },
    profile: null
  };
  var started = false;
  var viewToken = 0;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pretty(iso, month) {
    var parts = String(iso).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-US', {
      month: month || 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function shifted(iso) {
    return pretty(HarborDomain.addDays(iso, -1));
  }

  function range(start, end) {
    return shifted(start) + ' – ' + shifted(end);
  }

  function dayLabel(days) {
    var n = Number(days);
    return n === 1 ? '1 day' : n + ' days';
  }

  function moneyWhole(n) {
    return Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  }

  function moneyPayroll(n) {
    var fixed = Number(n).toFixed(2).split('.');
    var cents = fixed[1] === '50' ? '5' : fixed[1];
    return '$' + Number(fixed[0]).toLocaleString('en-US') + '.' + cents;
  }

  function fullName(person) {
    return person.preferredName + ' ' + person.lastName;
  }

  function greeting() {
    var hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function showToast(message, kind) {
    var el = document.getElementById('toaster');
    el.innerHTML = '<div class="toast ' + (kind || '') + '">' + esc(message) + '</div>';
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { el.innerHTML = ''; }, 3200);
  }

  function headerValue(headers, name) {
    if (!headers) return '';
    if (typeof headers.get === 'function') return headers.get(name) || '';
    var key = Object.keys(headers).find(function (item) { return item.toLowerCase() === name.toLowerCase(); });
    return key ? headers[key] : '';
  }

  function installLocalMock() {
    if (window.__harborLocal) return;
    var original = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var raw = typeof input === 'string' ? input : input.url;
      var url = new URL(raw, location.href);
      if (url.pathname.indexOf('/api/') === -1) return original(input, init);
      var path = url.pathname.slice(url.pathname.indexOf('/api/') + 5);
      var query = {};
      url.searchParams.forEach(function (value, key) { query[key] = value; });
      var body = {};
      if (init && init.body) {
        try { body = JSON.parse(init.body); } catch (error) { body = {}; }
      }
      var saved = localStorage.getItem('harbor.db.v1');
      var db = saved ? JSON.parse(saved) : HarborDomain.createDb(new Date());
      var result = HarborDomain.handle(db, {
        method: (init && init.method) || (typeof input !== 'string' && input.method) || 'GET',
        path: path,
        query: query,
        body: body,
        authorization: headerValue(init && init.headers, 'authorization')
      });
      localStorage.setItem('harbor.db.v1', JSON.stringify(db));
      var headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
      if (result.headers) {
        Object.keys(result.headers).forEach(function (key) { headers[key] = result.headers[key]; });
      }
      if (result.status === 204) return Promise.resolve(new Response(null, { status: 204, headers: headers }));
      if (result.contentType === 'text/plain') {
        headers['Content-Type'] = 'text/plain';
        return Promise.resolve(new Response(result.body, { status: result.status, headers: headers }));
      }
      return Promise.resolve(new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: headers
      }));
    };
    window.__harborLocal = true;
  }

  function api(path, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open((opts.method || 'GET').toUpperCase(), new URL('api/' + path, document.baseURI).href, true);
      if (opts.body) xhr.setRequestHeader('Content-Type', 'application/json');
      if (!opts.skipAuth && state.user && state.user.token) {
        xhr.setRequestHeader('Authorization', 'Bearer ' + state.user.token);
      }
      xhr.onload = function () {
        var headers = new Headers();
        xhr.getAllResponseHeaders().trim().split(/\r?\n/).forEach(function (line) {
          var splitAt = line.indexOf(':');
          if (splitAt > 0) headers.append(line.slice(0, splitAt).trim(), line.slice(splitAt + 1).trim());
        });
        resolve(new Response(xhr.status === 204 ? null : xhr.responseText, {
          status: xhr.status,
          headers: headers
        }));
      };
      xhr.onerror = function () { reject(new TypeError('Network request failed')); };
      xhr.send(opts.body ? JSON.stringify(opts.body) : null);
    });
  }

  function restoreSession() {
    try {
      state.user = JSON.parse(localStorage.getItem('harbor.session') || 'null');
    } catch (error) {
      state.user = null;
    }
  }

  function parseRoute() {
    var parts = (location.hash || '#/login').replace(/^#/, '').split('/').filter(Boolean);
    if (!parts.length || parts[0] === 'login') return { name: 'login' };
    if (parts[0] === 'home') return { name: 'home' };
    if (parts[0] === 'people' && parts[1]) return { name: 'person', id: decodeURIComponent(parts[1]) };
    if (parts[0] === 'people') return { name: 'people' };
    if (parts[0] === 'time-off') return { name: 'timeoff' };
    if (parts[0] === 'payroll') return { name: 'payroll' };
    return { name: 'missing' };
  }

  function badge(status) {
    var cls = status === 'approved' ? 'ok' : status === 'rejected' ? 'bad' : 'wait';
    var label = status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Pending';
    return '<span class="badge ' + cls + '">' + label + '</span>';
  }

  function mark() {
    return '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#f3ead7"/><path d="M8 8h4.2v6.2h7.6V8H24v16h-4.2v-6.2h-7.6V24H8V8z" fill="#1a2f2b"/></svg>';
  }

  function shell(active) {
    var links = [
      ['home', 'Home', '#/home'],
      ['people', 'People', '#/people'],
      ['timeoff', 'Time off', '#/time-off'],
      ['payroll', 'Payroll', '#/payroll']
    ];
    return '<div class="shell">' +
      '<aside class="rail">' +
        '<a class="brand-lockup" href="#/home">' + mark() + '<strong>Harbor Desk</strong></a>' +
        '<nav>' + links.map(function (link) {
          var current = active === link[0] || (active === 'person' && link[0] === 'people');
          return '<a class="nav-link" href="' + link[2] + '"' + (current ? ' aria-current="page"' : '') + '>' + link[1] + '</a>';
        }).join('') + '</nav>' +
      '</aside>' +
      '<div class="stage">' +
        '<header class="topbar">' +
          '<p class="rc">Release candidate 0.9.4 — write down anything that should be fixed.</p>' +
          '<div class="who"><a href="#/people/' + esc(state.user.id) + '">' + esc(state.user.name) + '</a>' +
          '<button class="btn line small" type="button" data-action="logout">Log out</button></div>' +
        '</header>' +
        '<main id="main"></main>' +
      '</div></div>';
  }

  function setTitle(text) {
    document.title = text + ' · Harbor Desk';
  }

  function renderLogin() {
    setTitle('Sign in');
    document.getElementById('app').innerHTML =
      '<section class="login">' +
        '<div class="login-story">' +
          '<div>' +
            '<div class="brand-lockup">' + mark() + '<strong>Harbor Desk</strong></div>' +
            '<p class="eyebrow">Release candidate 0.9.4</p>' +
            '<h1>Walk the product before it ships.</h1>' +
            '<p>Harbor Desk is the staff portal for Harbor &amp; Co. Sign in with the shared account, then review the product the way you would on a QA pass.</p>' +
            '<p>For each issue, write a title, the steps, what you expected, and what happened. A laptop-width window is the one to use. Developer tools are fine.</p>' +
            '<ul class="route-list"><li>Home</li><li>People</li><li>A profile</li><li>Time off</li><li>Payroll</li></ul>' +
          '</div>' +
        '</div>' +
        '<div class="login-panel"><form class="card" id="login-form">' +
          '<h2>Sign in</h2><p class="lede">Use the shared test account.</p>' +
          '<label class="field"><span>Work email</span><input id="email" name="email" autocomplete="username" spellcheck="false" required></label>' +
          '<label class="field"><span>Password</span><input id="password" name="password" type="password" autocomplete="current-password" tabindex="-1" required></label>' +
          '<div class="login-links">' +
            '<button class="linkish" type="button" data-action="toggle-password">Show password</button>' +
            '<button class="linkish" type="button" data-action="forgot">Forgot password?</button>' +
          '</div>' +
          '<label class="remember"><input id="remember" name="remember" type="checkbox"> Remember me on this browser</label>' +
          '<button class="btn full" type="submit">Sign in</button>' +
          '<p class="login-error" id="login-error" role="alert" hidden></p>' +
          '<div class="account"><p>Shared account<br><code>' + esc(ACCOUNT.email) + '</code><br><code>' + esc(ACCOUNT.password) + '</code></p>' +
          '<button class="btn ghost" type="button" data-action="fill">Fill the form</button></div>' +
        '</form></div></section>';
  }

  async function showHome(token) {
    setTitle('Home');
    document.getElementById('main').innerHTML = '<p class="lede">Loading today’s desk…</p>';
    var res = await api('dashboard');
    if (token !== viewToken) return;
    if (res.status === 401) return logout();
    var data = await res.json();
    if (token !== viewToken) return;
    document.getElementById('main').innerHTML =
      '<div class="page-head"><div><h1>' + esc(greeting()) + ', Sam.</h1><p>Today is ' + esc(pretty(data.today, 'long')) + '.</p></div></div>' +
      '<section class="stats">' +
        stat(data.headcount, 'Headcount') +
        stat(data.outToday.count, 'Out today') +
        stat(data.pendingCount, 'Pending time off') +
      '</section>' +
      '<section class="split">' +
        '<article class="panel"><h2>Out today</h2>' + data.outToday.people.map(function (person) {
          return '<div class="person-row"><strong>' + esc(person.name) + '</strong><span>' + esc(range(person.start, person.end)) + '</span></div>';
        }).join('') +
        '<a class="text-link" href="#/people">Open the time-off calendar</a></article>' +
        '<article class="panel"><h2>Waiting for review</h2>' + data.pending.map(function (item) {
          return '<div class="request-line"><div><strong>' + esc(item.name) + '</strong><span>' + esc(range(item.start, item.end)) + '</span></div>' + badge(item.status) + '</div>';
        }).join('') + '</article></section>';
  }

  function stat(value, label) {
    return '<article class="stat"><span class="num">' + esc(value) + '</span><span class="lbl">' + esc(label) + '</span></article>';
  }

  function peopleQuery() {
    var params = new URLSearchParams({
      page: String(state.people.page),
      pageSize: '10',
      q: state.people.q,
      team: state.people.team,
      dir: state.people.dir
    });
    if (state.people.sort) params.set('sort', state.people.sort);
    return params.toString();
  }

  function sortArrow(key) {
    if (state.people.sort !== key) return '';
    return state.people.dir === 'asc' ? ' ↑' : ' ↓';
  }

  function peopleTable(data) {
    var rows;
    if (!data.items.length) {
      var message = state.people.q || state.people.team !== 'All' ? 'No one matches that search.' : 'No rows on this page.';
      rows = '<tr><td class="empty-row" colspan="5">' + message + '</td></tr>';
    } else {
      rows = data.items.map(function (person) {
        var name = fullName(person);
        return '<tr><td><a class="name-link" href="#/people/' + esc(person.id) + '">' + esc(name) + '</a></td>' +
          '<td class="email">' + esc(person.email) + '</td><td>' + esc(person.team) + '</td><td>' + esc(pretty(person.startDate)) + '</td>' +
          '<td><button class="btn warn small" type="button" data-action="remove" data-id="' + esc(person.id) + '" data-name="' + esc(name) + '">Remove</button></td></tr>';
      }).join('');
    }
    var from = (data.page - 1) * 10 + 1;
    var to = (data.page - 1) * 10 + 10;
    var last = Math.ceil(data.total / 10);
    return '<div class="table-card"><table class="people"><thead><tr>' +
      '<th><button type="button" data-sort="name">Name' + sortArrow('name') + '</button></th>' +
      '<th>Email</th>' +
      '<th><button type="button" data-sort="team">Team' + sortArrow('team') + '</button></th>' +
      '<th><button type="button" data-sort="start">Start date' + sortArrow('start') + '</button></th>' +
      '<th><span class="vh">Actions</span></th></tr></thead><tbody id="people-body">' + rows + '</tbody></table>' +
      '<div class="pager"><span id="people-meta">Showing ' + from + '–' + to + ' of ' + data.total + '</span>' +
      '<div><span>10 per page</span>' +
      '<button class="btn ghost small" type="button" data-action="page" data-dir="prev"' + (data.page <= 1 ? ' disabled' : '') + '>Previous</button>' +
      '<button class="btn ghost small" type="button" data-action="page" data-dir="next"' + (data.page > last ? ' disabled' : '') + '>Next</button>' +
      '</div></div></div>';
  }

  async function loadPeople() {
    var seq = ++state.people.seq;
    var res = await api('people?' + peopleQuery());
    if (seq !== state.people.seq) return;
    if (res.status === 401) return logout();
    var data = await res.json();
    if (seq !== state.people.seq) return;
    var wrap = document.getElementById('people-wrap');
    if (!wrap) return;
    wrap.innerHTML = peopleTable(data);
  }

  function showPeople() {
    setTitle('People');
    var options = ['<option value="All">All teams</option>'].concat(TEAMS.map(function (team) {
      return '<option' + (state.people.team === team ? ' selected' : '') + '>' + esc(team) + '</option>';
    })).join('');
    document.getElementById('main').innerHTML =
      '<div class="page-head"><div><h1>People</h1><p>Everyone at Harbor &amp; Co.</p></div></div>' +
      '<div class="toolbar"><div class="grow"><label for="q">Search</label>' +
      '<input id="q" placeholder="Search name, email, or team" value="' + esc(state.people.q) + '"></div>' +
      '<div><label for="team">Team</label><select id="team">' + options + '</select></div></div>' +
      '<div id="people-wrap"></div>';
    loadPeople();
  }

  function teamOptions(selected) {
    return '<option value="">Select a team</option>' + TEAMS.map(function (team) {
      return '<option' + (team === selected ? ' selected' : '') + '>' + esc(team) + '</option>';
    }).join('');
  }

  function profileSummary(person) {
    return '<h2>' + esc(fullName(person)) + '</h2><p class="lede">' + esc(person.title) + '</p>' +
      '<dl class="kv">' +
      '<dt>Email</dt><dd>' + esc(person.email) + '</dd>' +
      '<dt>Phone</dt><dd>' + esc(person.phone || '—') + '</dd>' +
      '<dt>Team</dt><dd>' + esc(person.team) + '</dd>' +
      '<dt>Start date</dt><dd>' + esc(pretty(person.startDate, 'long')) + '</dd>' +
      '<dt>Annual pay</dt><dd>' + esc(moneyWhole(person.salary)) + '</dd></dl>';
  }

  async function showPerson(token, id) {
    setTitle('Profile');
    document.getElementById('main').innerHTML = '<p class="lede">Loading profile…</p>';
    var res = await api('people/' + encodeURIComponent(id));
    if (token !== viewToken) return;
    if (res.status === 401) return logout();
    if (!res.ok) {
      document.getElementById('main').innerHTML = '<div class="page-head"><h1>Profile not found</h1></div>';
      return;
    }
    var data = await res.json();
    if (token !== viewToken) return;
    state.profile = data.person;
    paintPerson();
  }

  function paintPerson() {
    var person = state.profile;
    var salary = Number(person.salary).toLocaleString('en-US');
    document.getElementById('main').innerHTML =
      '<div class="page-head"><div><p class="fine"><a href="#/people">People</a></p><h1>Profile</h1></div></div>' +
      '<section class="profile-grid"><article class="panel" id="profile-summary">' + profileSummary(person) + '</article>' +
      '<form class="panel stack" id="profile-form">' +
        '<h2>Edit profile</h2>' +
        '<label>Title<input name="title" value="' + esc(person.title) + '"></label>' +
        '<label>Email<input name="email" type="text" value="' + esc(person.email) + '"></label>' +
        '<label>Phone <span class="star">*</span><input name="phone" type="text" value="' + esc(person.phone) + '"></label>' +
        '<label>Team<select name="team">' + teamOptions(person.team) + '</select></label>' +
        '<label>Annual pay<input name="salary" inputmode="decimal" value="' + esc(salary) + '"></label>' +
        '<button class="btn" type="submit">Save profile</button>' +
      '</form></section>';
  }

  function requestRows(requests) {
    if (!requests.length) return '<tr><td class="empty-row" colspan="6">No requests yet.</td></tr>';
    return requests.map(function (item) {
      var actions = item.status === 'pending'
        ? '<button class="btn small" type="button" data-action="decide" data-decision="approve" data-id="' + esc(item.id) + '">Approve</button> ' +
          '<button class="btn ghost small" type="button" data-action="open-reject" data-id="' + esc(item.id) + '">Reject</button>' +
          '<form class="reason" data-reject="' + esc(item.id) + '" hidden><input name="reason" placeholder="Reason" aria-label="Rejection reason"><button class="btn small" type="submit">Reject</button></form>'
        : '';
      var note = item.reason ? '<div class="fine">' + esc(item.reason) + '</div>' : '';
      return '<tr><td><div>' + esc(item.name) + '</div>' + note + '</td><td>' + esc(range(item.start, item.end)) + '</td><td>' + esc(dayLabel(item.days)) + '</td><td>Full day</td><td>' + badge(item.status) + '</td><td class="review">' + actions + '</td></tr>';
    }).join('');
  }

  function ptoCards(data) {
    return stat(data.allowance, 'Allowance') + stat(data.used, 'Used') + stat(data.remaining, 'Remaining');
  }

  async function showTimeoff(token) {
    setTitle('Time off');
    document.getElementById('main').innerHTML =
      '<div class="page-head"><div><h1>Time off</h1><p class="fine">Used is the sum of approved request days. Remaining should be allowance minus used.</p></div></div>' +
      '<section class="stats" id="pto-cards"></section>' +
      '<section class="time-layout">' +
      '<form class="form-card" id="time-form"><h2>New request</h2>' +
        '<label>First day<input name="start" type="date"><span class="form-error" data-for="start"></span></label>' +
        '<label>Last day<input name="end" type="date"><span class="form-error" data-for="end"></span></label>' +
        '<label>Reason<input name="reason" type="text" placeholder="Optional note"><span class="form-error" data-for="reason"></span></label>' +
        '<label class="check"><input name="half" type="checkbox"> Half day</label>' +
        '<p class="fine">Select the first and last day. Both days count.</p>' +
        '<button class="btn" type="submit">Submit request</button></form>' +
      '<div class="table-card"><table class="requests"><thead><tr><th>Person</th><th>Dates</th><th>Duration</th><th>Type</th><th>Status</th><th><span class="vh">Review</span></th></tr></thead><tbody id="request-body"></tbody></table></div></section>';
    var res = await api('time-off');
    if (token !== viewToken) return;
    if (res.status === 401) return logout();
    paintTimeoff(await res.json());
  }

  function paintTimeoff(data) {
    state.timeoff = data;
    var cards = document.getElementById('pto-cards');
    var body = document.getElementById('request-body');
    if (cards) cards.innerHTML = ptoCards(data);
    if (body) body.innerHTML = requestRows(data.requests);
  }

  async function reloadTimeoff() {
    var res = await api('time-off');
    if (!res.ok) return;
    paintTimeoff(await res.json());
  }

  function yearOptions(selected) {
    var current = new Date().getFullYear();
    return [current - 2, current - 1, current].map(function (year) {
      var label = year === current ? year + ' (current)' : String(year);
      return '<option value="' + year + '"' + (String(year) === String(selected) ? ' selected' : '') + '>' + label + '</option>';
    }).join('');
  }

  async function showPayroll(token) {
    setTitle('Payroll');
    document.getElementById('main').innerHTML =
      '<div class="page-head"><div><h1>Payroll</h1><p>Snapshot for the selected year.</p></div>' +
      '<button class="btn line" type="button" data-action="export">Export Excel</button></div>' +
      '<div class="toolbar"><div><label for="year">Year</label><select id="year">' + yearOptions(state.payroll.year) + '</select></div>' +
      '<div><label for="pay-team">Team</label><select id="pay-team"><option value="All">All teams</option>' +
      TEAMS.map(function (team) {
        return '<option' + (state.payroll.team === team ? ' selected' : '') + '>' + esc(team) + '</option>';
      }).join('') + '</select></div></div><div id="payroll-wrap"></div>';
    await loadPayroll(token);
  }

  async function loadPayroll(token) {
    var res = await api('payroll?year=' + encodeURIComponent(state.payroll.year) + '&team=' + encodeURIComponent(state.payroll.team), { skipAuth: true });
    if (token && token !== viewToken) return;
    var wrap = document.getElementById('payroll-wrap');
    if (!wrap) return;
    if (!res.ok) {
      wrap.innerHTML = '<div class="table-card"><p class="empty-copy">No payroll data for this year.</p></div>';
      return;
    }
    var data = await res.json();
    var rows = state.payroll.team === 'All' ? data.rows : data.rows.filter(function (row) { return row.team === state.payroll.team; });
    wrap.innerHTML = '<div class="table-card"><table><thead><tr><th>Name</th><th>Team</th><th>Hours</th><th>Overtime</th><th>Gross pay</th></tr></thead><tbody>' +
      rows.map(function (row) {
        return '<tr><td>' + esc(row.name) + '</td><td>' + esc(row.team) + '</td><td class="money">' + esc(row.hours) + '</td><td class="money">' + esc(row.overtime) + '</td><td class="money">' + esc(moneyPayroll(row.gross)) + '</td></tr>';
      }).join('') +
      '<tr class="totals"><td>Total</td><td></td><td class="money">' + esc(data.totals.hours) + '</td><td class="money">' + esc(data.totals.overtime) + '</td><td class="money">' + esc(moneyPayroll(data.totals.gross)) + '</td></tr>' +
      '</tbody></table></div>';
  }

  async function exportPayroll() {
    var year = String(new Date().getFullYear() - 1);
    var res = await api('payroll?year=' + encodeURIComponent(year), { skipAuth: true });
    if (!res.ok) return;
    var data = await res.json();
    var lines = ['Name,Team,Hours,Gross pay'];
    data.rows.forEach(function (row) {
      lines.push([row.name, row.team, row.hours, Number(row.gross).toFixed(2)].join(','));
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'harbor-payroll.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function render() {
    var token = ++viewToken;
    var route = parseRoute();
    if (!state.user && route.name !== 'login') {
      location.hash = '#/login';
      return;
    }
    if (state.user && route.name === 'login') {
      location.hash = '#/home';
      return;
    }
    if (route.name === 'login') {
      renderLogin();
      return;
    }
    var active = route.name;
    document.getElementById('app').innerHTML = shell(active);
    if (route.name === 'home') showHome(token);
    else if (route.name === 'people') showPeople();
    else if (route.name === 'person') showPerson(token, route.id);
    else if (route.name === 'timeoff') showTimeoff(token);
    else if (route.name === 'payroll') showPayroll(token);
    else document.getElementById('main').innerHTML = '<div class="page-head"><h1>That page isn’t in Harbor Desk.</h1><p><a href="#/home">Back to home</a></p></div>';
  }

  function logout() {
    state.user = null;
    localStorage.removeItem('harbor.session');
    if (location.hash !== '#/login') location.hash = '#/login';
    else render();
  }

  async function forgotPassword() {
    var emailInput = document.getElementById('email');
    var email = emailInput ? emailInput.value : '';
    var res = await api('auth/forgot', { method: 'POST', skipAuth: true, body: { email: email } });
    var data = {};
    try { data = await res.json(); } catch (error) { data = {}; }
    showToast(data.message || 'Check your inbox for a reset link.', 'success');
  }

  async function onLogin(form) {
    var button = form.querySelector('button[type="submit"]');
    var emailInput = form.email;
    button.disabled = true;
    emailInput.classList.remove('invalid');
    var res = await api('auth/login', {
      method: 'POST',
      skipAuth: true,
      body: { email: form.email.value, password: form.password.value }
    });
    var data = {};
    try { data = await res.json(); } catch (error) { data = {}; }
    button.disabled = false;
    if (!res.ok) {
      var error = document.getElementById('login-error');
      error.hidden = false;
      error.textContent = data.message || 'Email or password is incorrect.';
      emailInput.classList.add('invalid');
      return;
    }
    state.user = { token: data.token, id: data.user.id, name: data.user.name, email: data.user.email };
    localStorage.setItem('harbor.session', JSON.stringify(state.user));
    location.hash = '#/home';
  }

  async function onSaveProfile(form) {
    var person = state.profile;
    if (!person) return;
    var team = form.team.value;
    if (!team) return;
    var payload = {
      title: form.title.value,
      email: form.email.value,
      phone: form.phone.value,
      team: team,
      salary: parseInt(form.salary.value, 10)
    };
    var res = await api('people/' + encodeURIComponent(person.id), { method: 'PUT', body: payload });
    var body = {};
    try { body = await res.json(); } catch (error) { body = {}; }
    if (res.status >= 500) {
      showToast(body.error || 'Could not save that profile', 'error');
      return;
    }
    showToast('Profile saved', 'success');
    state.profile = Object.assign({}, person, payload);
    var summary = document.getElementById('profile-summary');
    if (summary) summary.innerHTML = profileSummary(state.profile);
  }

  async function onTimeoff(form) {
    var start = form.start.value;
    var end = form.end.value;
    form.querySelectorAll('.form-error').forEach(function (el) { el.textContent = ''; });
    if (!start) {
      form.querySelector('[data-for="reason"]').textContent = 'Start date is required.';
      return;
    }
    if (!end) {
      form.querySelector('[data-for="start"]').textContent = 'End date is required.';
      return;
    }
    var res = await api('time-off', {
      method: 'POST',
      body: { start: start, end: end, reason: form.reason.value, portion: 'full' }
    });
    var data = {};
    try { data = await res.json(); } catch (err) { data = {}; }
    if (!res.ok) showToast(data.error || data.message || 'Could not submit that request', 'error');
    else showToast(data.message || 'Submitted', 'success');
    await reloadTimeoff();
  }

  async function onReject(form) {
    var reason = form.reason.value;
    if (!reason) {
      showToast('A rejection needs a reason', 'error');
      return;
    }
    await decide(form.getAttribute('data-reject'), 'reject');
  }

  async function decide(id, decision) {
    var res = await api('time-off/' + encodeURIComponent(id) + '/decision', {
      method: 'POST',
      body: { decision: decision }
    });
    if (!res.ok) {
      showToast('Could not update that request', 'error');
      return;
    }
    var row = (state.timeoff.requests || []).find(function (item) { return item.id === id; });
    if (row) row.status = decision === 'approve' ? 'approved' : 'rejected';
    showToast(decision === 'approve' ? 'Request approved' : 'Request rejected', 'success');
    var body = document.getElementById('request-body');
    if (body && state.timeoff) body.innerHTML = requestRows(state.timeoff.requests);
  }

  async function removePerson(button) {
    var name = button.getAttribute('data-name');
    var id = button.getAttribute('data-id');
    if (!window.confirm('Remove ' + name + ' from Harbor Desk?')) return;
    var res = await api('people/' + encodeURIComponent(id), { method: 'DELETE' });
    if (res.status === 204) showToast(name + ' was removed', 'success');
    else showToast('Could not remove ' + name, 'error');
  }

  function bind() {
    document.body.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (actionEl) {
        var action = actionEl.getAttribute('data-action');
        if (action === 'fill') {
          var form = document.getElementById('login-form');
          if (form) {
            form.email.value = ACCOUNT.email;
            form.password.value = ACCOUNT.password;
          }
        } else if (action === 'toggle-password') {
          var passwordInput = document.getElementById('password');
          if (passwordInput && passwordInput.type === 'password') {
            passwordInput.type = 'text';
            actionEl.textContent = 'Hide password';
          } else if (passwordInput) {
            actionEl.textContent = 'Show password';
          }
        } else if (action === 'forgot') {
          forgotPassword();
        } else if (action === 'logout') {
          logout();
        } else if (action === 'page') {
          state.people.page += actionEl.getAttribute('data-dir') === 'next' ? 1 : -1;
          if (state.people.page < 1) state.people.page = 1;
          loadPeople();
        } else if (action === 'remove') {
          removePerson(actionEl);
        } else if (action === 'decide') {
          decide(actionEl.getAttribute('data-id'), actionEl.getAttribute('data-decision'));
        } else if (action === 'open-reject') {
          var rejectForm = document.querySelector('[data-reject="' + actionEl.getAttribute('data-id') + '"]');
          if (rejectForm) rejectForm.hidden = false;
        } else if (action === 'export') {
          exportPayroll();
        }
      }
      var sort = event.target.closest('[data-sort]');
      if (sort) {
        var key = sort.getAttribute('data-sort');
        if (state.people.sort === key) state.people.dir = state.people.dir === 'asc' ? 'desc' : 'asc';
        else {
          state.people.sort = key;
          state.people.dir = 'asc';
        }
        state.people.page = 1;
        loadPeople();
      }
    });

    document.body.addEventListener('input', function (event) {
      if (event.target.id === 'q') {
        state.people.q = event.target.value;
        state.people.page = 1;
        loadPeople();
      }
    });

    document.body.addEventListener('change', function (event) {
      if (event.target.id === 'team') {
        state.people.team = event.target.value;
        state.people.page = 1;
        loadPeople();
      } else if (event.target.id === 'year') {
        state.payroll.year = event.target.value;
        loadPayroll(viewToken);
      } else if (event.target.id === 'pay-team') {
        state.payroll.team = event.target.value;
        loadPayroll(viewToken);
      }
    });

    document.body.addEventListener('submit', function (event) {
      var form = event.target;
      if (form.id === 'login-form') {
        event.preventDefault();
        onLogin(form);
      } else if (form.id === 'profile-form') {
        event.preventDefault();
        onSaveProfile(form);
      } else if (form.id === 'time-form') {
        event.preventDefault();
        onTimeoff(form);
      } else if (form.hasAttribute('data-reject')) {
        event.preventDefault();
        onReject(form);
      }
    });
  }

  function pinIcon() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="8" r="5.2" fill="#8d2f22"/>' +
      '<circle cx="12" cy="8" r="2" fill="#fffdfb"/>' +
      '<path d="M12 13.2v8" stroke="#1a2f2b" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>';
  }

  function pinSheet() {
    var rows = [
      ['Sign in', 'Med', 'Remember me checks, and it is never sent. Log out does end the session. Refresh stays signed out.'],
      ['Sign in', 'Med', 'Same error sentence. Right email + wrong password is 400 code invalid_password. Any other email is 401 code invalid_email. A good sign-in still has expiresIn 0.'],
      ['Sign in', 'Med', 'Exact account only. Capitals, welcome1, and spaces fail.'],
      ['Sign in', 'Med', 'Blank Forgot password toasts success. API is 400.'],
      ['Sign in', 'Med', 'Tab skips the password. Hide password only changes the label.'],
      ['Home', '—', '23, 3, and 4 match the lists. Not bugs. Noel’s dates end yesterday.'],
      ['Home', 'Low', '“Open the time-off calendar” goes to People. Pending pill is faint.'],
      ['People', 'High', '“1–10 of 23” with 9 rows. Missing Jordan Blake, then Sam Patel. Next opens an empty page.'],
      ['People', 'High', 'Search miss says nobody, footer still “of 23”. Header X-Total-Count is one higher than total, and total is higher than the row count. Alexandria’s list row has no email; her profile does. Quinn’s list phone is a number; the profile phone is text.'],
      ['People', 'High', 'Remove says removed. Person remains. DELETE is 204.'],
      ['People', 'Med', 'Design + Jordan still returns Jordan. Start date sorts month-first: Jan 2021 above Nov 2018.'],
      ['Profile', 'High', 'Pay shows 72,000. Save without editing stores $72. Reset the lab after.'],
      ['Profile', 'Med', 'Blank phone, bad email, and duplicate email save. Empty team does nothing. Negative pay toasts saved, API 422, refresh restores it.'],
      ['Time off', 'High', 'Rows are 3+2+2 = 7. Cards say used 4, remaining 11.'],
      ['Time off', 'High', 'Dec 10–12 displays as Dec 9–11. Approve Jordan, refresh, still Pending.'],
      ['Time off', 'High', 'Casey says half day, type says Full day. New half days post as full.'],
      ['Time off', 'Med', 'A normal submit is 201. Body id is r0 and days is text. The next GET has a different id and a number of days. Over 10 days is 422 with both “Submitted” and the error, and the row is saved.'],
      ['Time off', 'High', 'Approve is 200 and the body says approved. Refresh: still pending. Reject sends no reason, returns 422 “A reason is required”, even though the form had one.'],
      ['Payroll', 'High', 'Rows sum to 220 hours. Footer is 180 / 8 / $11,300.5, short by Drew, the last row.'],
      ['Payroll', 'High', 'Design filter does not change the footer. Current year is 500 shown as empty. Older year plus Engineering is 206, Content-Range says the full count, rows are empty, and the footer still shows that year’s total.'],
      ['Payroll', 'High', 'Export Excel downloads last year’s CSV, no overtime, ignores the year and team.'],
      ['Payroll', 'Low', 'Casey shows $1,200.5. Payroll sends no auth header.']
    ];
    return '<aside class="pin-sheet" id="pin-sheet" hidden>' +
      '<h2>Pinned notes</h2>' +
      '<p class="pin-lead">sam.patel@harbor.test / Welcome1. If pay was saved or a request changed, reset with <code>?restore=harbor-rc-094</code>.</p>' +
      '<ul class="pin-score">' +
      '<li><strong>Emerging.</strong> One screen, under ~6, no refresh check.</li>' +
      '<li><strong>Solid.</strong> ~7–12, one bad total, one success that dies on refresh.</li>' +
      '<li><strong>Strong.</strong> Network panel, plus a boundary or a combined filter.</li>' +
      '<li><strong>Excellent.</strong> Same date shift on Home and Time off. Jordan and Sam missing but searchable. Payroll total already wrong in the response.</li>' +
      '</ul>' +
      '<table><thead><tr><th>Where</th><th>Sev</th><th>What to listen for</th></tr></thead><tbody>' +
      rows.map(function (row) {
        var sevClass = row[1] === 'High' ? 'sev-high' : row[1] === 'Med' ? 'sev-med' : '';
        return '<tr><td>' + row[0] + '</td><td class="' + sevClass + '">' + row[1] + '</td><td>' + row[2] + '</td></tr>';
      }).join('') +
      '</tbody></table></aside>';
  }

  function setPinOpen(open) {
    var sheet = document.getElementById('pin-sheet');
    var button = document.querySelector('.pin-button');
    if (!sheet || !button) return;
    sheet.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.getElementById('pin-dock').classList.toggle('open', open);
    sessionStorage.setItem('harbor.pin', open ? 'open' : 'closed');
  }

  function mountPin() {
    var dock = document.getElementById('pin-dock');
    if (!dock || dock.childElementCount) return;
    dock.innerHTML = '<button class="pin-button" type="button" aria-expanded="false" aria-controls="pin-sheet">' +
      pinIcon() + '<span class="vh">Pinned notes</span></button>' + pinSheet();
    dock.querySelector('.pin-button').addEventListener('click', function () {
      var sheet = document.getElementById('pin-sheet');
      setPinOpen(sheet.hidden);
    });
    setPinOpen(sessionStorage.getItem('harbor.pin') === 'open');
  }

  function start() {
    if (started) return;
    started = true;
    var boot = document.getElementById('boot');
    if (boot) boot.remove();
    document.getElementById('app').hidden = false;
    mountPin();
    bind();
    window.addEventListener('hashchange', render);
    restoreSession();
    if (!location.hash) {
      location.hash = state.user ? '#/home' : '#/login';
      return;
    }
    render();
  }

  function swUrl() {
    return new URL('sw.js', location.href);
  }

  function scopePath() {
    return new URL('./', location.href).pathname;
  }

  async function resetAndReload() {
    localStorage.removeItem('harbor.session');
    localStorage.removeItem('harbor.db.v1');
    sessionStorage.setItem('harbor-boot', '1');
    try {
      if ('serviceWorker' in navigator) {
        var reg = await navigator.serviceWorker.register(swUrl(), { scope: scopePath(), updateViaCache: 'none' });
        var worker = navigator.serviceWorker.controller || reg.active || reg.waiting;
        if (worker) worker.postMessage({ type: 'reset' });
        await new Promise(function (resolve) { setTimeout(resolve, 400); });
      }
    } catch (error) {}
    location.replace(location.pathname);
  }

  function boot() {
    if (!('serviceWorker' in navigator)) {
      installLocalMock();
      start();
      return;
    }
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloading || sessionStorage.getItem('harbor-sw') === location.href) return;
      reloading = true;
      sessionStorage.setItem('harbor-sw', location.href);
      location.reload();
    });
    navigator.serviceWorker.register(swUrl(), { scope: scopePath(), updateViaCache: 'none' }).then(function () {
      if (navigator.serviceWorker.controller) start();
    }).catch(function () {
      installLocalMock();
      start();
    });
    setTimeout(function () {
      if (started) return;
      if (navigator.serviceWorker.controller) start();
      else {
        installLocalMock();
        start();
      }
    }, 8000);
  }

  if (new URLSearchParams(location.search).get('restore') === 'harbor-rc-094') resetAndReload();
  else boot();
})();
