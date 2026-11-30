(function (root) {
  'use strict';

  var TOKEN = 'harbor-demo-token';

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function isoFromDate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function parseIso(iso) {
    var parts = String(iso).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function addDays(iso, days) {
    var date = parseIso(iso);
    date.setDate(date.getDate() + days);
    return isoFromDate(date);
  }

  function inclusiveDays(start, end) {
    var ms = parseIso(end) - parseIso(start);
    return Math.round(ms / 86400000) + 1;
  }

  function peopleSeed() {
    var rows = [
      ['p01', 'Sam', 'Patel', 'sam.patel@harbor.test', 'People Ops', 'Office administrator', '2019-04-15', 72000, '555-0140'],
      ['p02', 'Riley', 'Chen', 'riley.chen@harbor.test', 'Design', 'Product designer', '2021-06-01', 68000, '555-0141'],
      ['p03', 'Jordan', 'Blake', 'jordan.blake@harbor.test', 'Engineering', 'Product engineer', '2020-02-17', 91000, '555-0142'],
      ['p04', 'Casey', 'Lee', 'casey.lee@harbor.test', 'Support', 'Support lead', '2022-08-08', 54000, '555-0143'],
      ['p05', 'Avery', 'Nguyen', 'avery.nguyen@harbor.test', 'Finance', 'Payroll partner', '2018-11-03', 88000, '555-0144'],
      ['p06', 'Drew', 'Okonkwo', 'drew.okonkwo@harbor.test', 'Engineering', 'Product engineer', '2023-01-09', 86000, '555-0145'],
      ['p07', 'Quinn', 'Alvarez', 'quinn.alvarez@harbor.test', 'Design', 'Brand designer', '2024-03-18', 64000, '555-0146'],
      ['p08', 'Morgan', 'Shah', 'morgan.shah@harbor.test', 'People Ops', 'Recruiter', '2021-09-27', 70000, '555-0147'],
      ['p09', 'Taylor', 'Brooks', 'taylor.brooks@harbor.test', 'Support', 'Support specialist', '2022-12-05', 52000, '555-0148'],
      ['p10', 'Reese', 'Patel', 'reese.patel@harbor.test', 'Engineering', 'QA engineer', '2023-05-22', 80000, '555-0149'],
      ['p11', 'Jamie', 'Cohen', 'jamie.cohen@harbor.test', 'Finance', 'Accountant', '2019-07-14', 76000, '555-0150'],
      ['p12', 'Skyler', 'Nguyen', 'skyler.nguyen@harbor.test', 'Design', 'Design producer', '2024-10-02', 61000, '555-0151'],
      ['p13', 'Rowan', 'Kim', 'rowan.kim@harbor.test', 'Engineering', 'Backend engineer', '2020-11-30', 94000, '555-0152'],
      ['p14', 'Parker', 'Singh', 'parker.singh@harbor.test', 'Support', 'Support specialist', '2025-02-11', 50000, '555-0153'],
      ['p15', 'Emery', 'Brooks', 'emery.brooks@harbor.test', 'People Ops', 'HR coordinator', '2023-08-21', 58000, '555-0154'],
      ['p16', 'Hayden', 'Cruz', 'hayden.cruz@harbor.test', 'Finance', 'Billing analyst', '2022-04-04', 63000, '555-0155'],
      ['p17', 'Finley', 'Adams', 'finley.adams@harbor.test', 'Design', 'Product designer', '2021-01-25', 69000, '555-0156'],
      ['p18', 'Sawyer', 'Diaz', 'sawyer.diaz@harbor.test', 'Engineering', 'Frontend engineer', '2024-06-17', 87000, '555-0157'],
      ['p19', 'Remy', 'Clarke', 'remy.clarke@harbor.test', 'Support', 'Onboarding guide', '2025-05-06', 48000, '555-0158'],
      ['p20', 'Jules', 'Romero', 'jules.romero@harbor.test', 'Finance', 'Finance analyst', '2020-08-19', 74000, '555-0159'],
      ['p21', 'Noel', 'Ibrahim', 'noel.ibrahim@harbor.test', 'Engineering', 'Site reliability engineer', '2022-02-28', 98000, '555-0160'],
      ['p22', 'Charley', 'Ortiz', 'charley.ortiz@harbor.test', 'Design', 'UX writer', '2023-11-13', 66000, '555-0161'],
      ['p23', 'Alexandria', 'Montgomery-Blake', 'alexandria.montgomery-blake@harbor.test', 'People Ops', 'Programs manager', '2017-05-09', 99000, '555-0162']
    ];
    return rows.map(function (row) {
      return {
        id: row[0],
        preferredName: row[1],
        lastName: row[2],
        email: row[3],
        team: row[4],
        title: row[5],
        startDate: row[6],
        salary: row[7],
        phone: row[8]
      };
    });
  }

  function fullName(person) {
    return person.preferredName + ' ' + person.lastName;
  }

  function payrollForYear(year) {
    var current = new Date().getFullYear();
    if (Number(year) === current - 2) {
      return [
        { name: 'Sam Patel', team: 'People Ops', hours: 32, overtime: 0, gross: 1800 },
        { name: 'Riley Chen', team: 'Design', hours: 40, overtime: 0, gross: 2300 },
        { name: 'Avery Nguyen', team: 'Finance', hours: 40, overtime: 1, gross: 2600 }
      ];
    }
    return [
      { name: 'Sam Patel', team: 'People Ops', hours: 40, overtime: 2, gross: 2400 },
      { name: 'Riley Chen', team: 'Design', hours: 40, overtime: 0, gross: 2300 },
      { name: 'Jordan Blake', team: 'Engineering', hours: 36, overtime: 0, gross: 2800 },
      { name: 'Casey Lee', team: 'Support', hours: 24, overtime: 5, gross: 1200.5 },
      { name: 'Avery Nguyen', team: 'Finance', hours: 40, overtime: 1, gross: 2600 },
      { name: 'Drew Okonkwo', team: 'Engineering', hours: 40, overtime: 0, gross: 2700 }
    ];
  }

  function totalsOmittingLast(rows) {
    var hours = 0;
    var overtime = 0;
    var gross = 0;
    for (var i = 0; i < rows.length - 1; i++) {
      hours += rows[i].hours;
      overtime += rows[i].overtime;
      gross += rows[i].gross;
    }
    return { hours: hours, overtime: overtime, gross: gross };
  }

  function createDb(now) {
    var today = isoFromDate(now || new Date());
    var people = peopleSeed();
    function request(id, personId, start, end, days, portion, status, reason) {
      var person = people.find(function (item) { return item.id === personId; });
      return {
        id: id,
        personId: personId,
        name: fullName(person),
        start: start,
        end: end,
        days: days,
        portion: portion,
        status: status,
        reason: reason
      };
    }
    return {
      today: today,
      people: people,
      requests: [
        request('r1', 'p02', today, addDays(today, 2), 3, 'full', 'approved', 'Studio offsite'),
        request('r2', 'p09', today, addDays(today, 1), 2, 'full', 'approved', 'Moving apartments'),
        request('r3', 'p21', addDays(today, -1), today, 2, 'full', 'approved', 'Family visit'),
        request('r4', 'p03', addDays(today, 14), addDays(today, 18), 5, 'full', 'pending', 'Holiday travel'),
        request('r5', 'p04', addDays(today, 24), addDays(today, 24), 1, 'half', 'pending', 'Half day — afternoon appointment'),
        request('r6', 'p05', addDays(today, 30), addDays(today, 34), 5, 'full', 'pending', 'Year-end close coverage'),
        request('r7', 'p06', addDays(today, 40), addDays(today, 42), 3, 'full', 'pending', 'Wedding')
      ]
    };
  }

  function byPreferredName(a, b) {
    return a.preferredName.localeCompare(b.preferredName) || a.lastName.localeCompare(b.lastName);
  }

  function monthFirst(iso) {
    var parts = iso.split('-');
    return Number(parts[1]) + '/' + Number(parts[2]) + '/' + parts[0];
  }

  function json(body, status, headers) {
    var result = { status: status || 200, body: body };
    if (headers) result.headers = headers;
    return result;
  }

  function handle(db, req) {
    var path = String(req.path || '').replace(/^\/+|\/+$/g, '');
    var parts = path.split('/').filter(Boolean);
    var method = String(req.method || 'GET').toUpperCase();
    var query = req.query || {};
    var body = req.body || {};

    if (parts[0] === 'auth' && parts[1] === 'login' && method === 'POST') {
      var email = body.email == null ? '' : String(body.email);
      var password = body.password == null ? '' : String(body.password);
      if (email === 'sam.patel@harbor.test' && password === 'Welcome1') {
        return json({
          token: TOKEN,
          expiresIn: 0,
          user: {
            id: 'p01',
            name: 'Sam Patel',
            email: email,
            title: 'Office administrator',
            team: 'People Ops'
          }
        });
      }
      if (email === 'sam.patel@harbor.test') {
        return json({ message: 'Email or password is incorrect.', code: 'invalid_password' }, 400);
      }
      return json({ message: 'Email or password is incorrect.', code: 'invalid_email' }, 401);
    }

    if (parts[0] === 'auth' && parts[1] === 'forgot' && method === 'POST') {
      var forgotEmail = body.email == null ? '' : String(body.email);
      if (!forgotEmail.trim()) return json({ error: 'Enter an email address.' }, 400);
      return json({ message: 'Check your inbox for a reset link.' });
    }

    var payrollOpen = parts[0] === 'payroll';
    if (!payrollOpen && req.authorization !== 'Bearer ' + TOKEN) {
      return json({ message: 'Sign in required.' }, 401);
    }

    if (parts[0] === 'dashboard' && method === 'GET') {
      var today = db.today;
      var out = db.requests.filter(function (item) {
        return item.status === 'approved' && item.start <= today && item.end >= today;
      });
      var pending = db.requests.filter(function (item) { return item.status === 'pending'; });
      return json({
        today: today,
        headcount: db.people.length,
        outToday: {
          count: out.length,
          people: out.map(function (item) {
            return { name: item.name, start: item.start, end: item.end };
          })
        },
        pendingCount: pending.length,
        pending: pending.map(function (item) {
          return { id: item.id, name: item.name, start: item.start, end: item.end, status: item.status };
        })
      });
    }

    if (parts[0] === 'people' && !parts[1] && method === 'GET') {
      var list = db.people.slice();
      var q = query.q || '';
      var team = query.team || 'All';
      var sort = query.sort || '';
      var dir = query.dir || 'asc';
      if (q) {
        list = list.filter(function (person) { return person.preferredName.startsWith(q); });
      } else if (team && team !== 'All') {
        list = list.filter(function (person) { return person.team === team; });
      }
      if (sort === 'team') {
        list.sort(function (a, b) {
          return a.team.localeCompare(b.team) || byPreferredName(a, b);
        });
      } else if (sort === 'start') {
        list.sort(function (a, b) {
          return monthFirst(a.startDate).localeCompare(monthFirst(b.startDate));
        });
      } else {
        list.sort(byPreferredName);
      }
      if (dir === 'desc') list.reverse();
      var page = parseInt(query.page || '1', 10);
      if (!(page >= 1)) page = 1;
      var pageSize = 10;
      var start = (page - 1) * pageSize;
      var total = list.length;
      var items;
      if (q && !list.length) {
        total = db.people.length;
        items = [];
      } else {
        items = list.slice(start, start + pageSize - 1).map(function (person) {
          var copy = {
            id: person.id,
            preferredName: person.preferredName,
            lastName: person.lastName,
            email: person.email,
            team: person.team,
            title: person.title,
            startDate: person.startDate,
            salary: person.salary,
            phone: person.phone
          };
          if (person.id === 'p23') delete copy.email;
          if (person.id === 'p07') copy.phone = 5550146;
          return copy;
        });
      }
      return json({
        total: total,
        page: page,
        pageSize: pageSize,
        items: items
      }, 200, { 'X-Total-Count': String(total + 1) });
    }

    if (parts[0] === 'people' && parts[1] && method === 'GET') {
      var found = db.people.find(function (person) { return person.id === parts[1]; });
      if (!found) return json({ message: 'Not found' }, 404);
      return json({ person: found });
    }

    if (parts[0] === 'people' && parts[1] && method === 'PUT') {
      var person = db.people.find(function (item) { return item.id === parts[1]; });
      if (!person) return json({ message: 'Not found' }, 404);
      var salary = Number(body.salary);
      if (!(salary >= 0)) return json({ error: 'Salary must be positive' }, 422);
      if (!body.team) return json({ error: 'Team is required' }, 400);
      person.email = body.email == null ? person.email : String(body.email);
      person.phone = body.phone == null ? '' : String(body.phone);
      person.team = String(body.team);
      person.title = body.title == null ? person.title : String(body.title);
      person.salary = salary;
      return json({ person: person });
    }

    if (parts[0] === 'people' && parts[1] && method === 'DELETE') {
      return { status: 204, body: null };
    }

    if (parts[0] === 'time-off' && !parts[1] && method === 'GET') {
      var approvedDays = db.requests.filter(function (item) { return item.status === 'approved'; });
      var usedDays = approvedDays.reduce(function (sum, item) { return sum + (item.days - 1); }, 0);
      return json({
        allowance: 15,
        used: usedDays,
        remaining: 15 - usedDays,
        requests: db.requests
      });
    }

    if (parts[0] === 'time-off' && !parts[1] && method === 'POST') {
      var startDate = body.start;
      var endDate = body.end;
      if (!startDate || !endDate) return json({ message: 'Start date is required.' }, 400);
      var days = inclusiveDays(startDate, endDate);
      var created = {
        id: 'r' + Date.now(),
        personId: 'p01',
        name: 'Sam Patel',
        start: startDate,
        end: endDate,
        days: days,
        portion: body.portion === 'half' ? 'half' : 'full',
        status: 'pending',
        reason: body.reason == null ? '' : String(body.reason)
      };
      db.requests.unshift(created);
      if (days > 10) {
        return json({
          message: 'Submitted',
          error: "Requests can't be longer than 10 days.",
          id: created.id
        }, 422);
      }
      return json({
        message: 'Submitted',
        id: 'r0',
        request: { from: startDate, to: endDate, days: String(days) + ' days' }
      }, 201);
    }

    if (parts[0] === 'time-off' && parts[2] === 'decision' && method === 'POST') {
      var target = db.requests.find(function (item) { return item.id === parts[1]; });
      if (!target) return json({ message: 'Not found' }, 404);
      var decision = body.decision === 'reject' ? 'reject' : 'approve';
      if (decision === 'reject' && !String(body.reason || '').trim()) {
        return json({ error: 'A reason is required', status: target.status }, 422);
      }
      return json({
        id: target.id,
        status: decision === 'approve' ? 'approved' : 'rejected',
        message: decision === 'approve' ? 'Approved' : 'Rejected'
      });
    }

    if (parts[0] === 'payroll' && method === 'GET') {
      var year = String(query.year || new Date().getFullYear() - 1);
      if (year === String(new Date().getFullYear())) {
        return json({ error: 'Payroll for this year is not available yet' }, 500);
      }
      var rows = payrollForYear(year);
      var payTeam = query.team || 'All';
      if (payTeam !== 'All' && !rows.some(function (row) { return row.team === payTeam; })) {
        return json({
          year: year,
          rows: [],
          totals: totalsOmittingLast(rows),
          complete: false
        }, 206, { 'Content-Range': 'rows 0-0/' + rows.length });
      }
      return json({
        year: year,
        rows: rows,
        totals: totalsOmittingLast(rows)
      });
    }

    return json({ message: 'Not found' }, 404);
  }

  root.HarborDomain = {
    TOKEN: TOKEN,
    createDb: createDb,
    handle: handle,
    addDays: addDays,
    inclusiveDays: inclusiveDays,
    isoFromDate: isoFromDate,
    fullName: fullName,
    payrollForYear: payrollForYear
  };
})(typeof self !== 'undefined' ? self : globalThis);
