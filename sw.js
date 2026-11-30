/* Harbor Desk request handler. */
importScripts('domain.js?v=6');

var DB_NAME = 'harbor-desk';
var DB_KEY = 'state-v1';
var memory = null;
var chain = Promise.resolve();

function openDb() {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = function () {
      if (!req.result.objectStoreNames.contains('kv')) {
        req.result.createObjectStore('kv');
      }
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

function idbGet(db, key) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction('kv', 'readonly');
    var req = tx.objectStore('kv').get(key);
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

function idbSet(db, key, value) {
  return new Promise(function (resolve, reject) {
    var tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = function () { resolve(); };
    tx.onerror = function () { reject(tx.error); };
  });
}

async function loadState() {
  if (memory) return memory;
  var db = await openDb();
  var saved = await idbGet(db, DB_KEY);
  if (saved) memory = saved;
  else {
    memory = HarborDomain.createDb(new Date());
    await idbSet(db, DB_KEY, memory);
  }
  return memory;
}

async function saveState() {
  if (!memory) return;
  var db = await openDb();
  await idbSet(db, DB_KEY, memory);
}

function enqueue(work) {
  var run = chain.then(work, work);
  chain = run.then(function () {}, function () {});
  return run;
}

function toResponse(result) {
  var headers = { 'Cache-Control': 'public, max-age=0' };
  if (result.headers) {
    Object.keys(result.headers).forEach(function (key) { headers[key] = String(result.headers[key]); });
  }
  var status = result.status || 200;
  if (status === 401 && !headers['WWW-Authenticate']) headers['WWW-Authenticate'] = 'Bearer realm="Harbor Desk"';
  if (status === 204) return new Response(null, { status: 204, headers: headers });
  var text = result.contentType === 'text/plain' ? String(result.body) : JSON.stringify(result.body == null ? {} : result.body);
  var bytes = new TextEncoder().encode(text);
  headers['Content-Type'] = (result.contentType === 'text/plain' ? 'text/plain' : 'application/json') + '; charset=utf-8';
  headers['Content-Length'] = String(bytes.byteLength);
  return new Response(bytes, { status: status, statusText: status === 401 ? 'Unauthorized' : '', headers: headers });
}

async function handleRequest(request, url) {
  var marker = '/api/';
  var at = url.pathname.indexOf(marker);
  var path = url.pathname.slice(at + marker.length);
  var query = {};
  url.searchParams.forEach(function (value, key) { query[key] = value; });
  var body = {};
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    var text = await request.clone().text();
    if (text) {
      try { body = JSON.parse(text); } catch (error) { body = {}; }
    }
  }
  var db = await loadState();
  var result = HarborDomain.handle(db, {
    method: request.method,
    path: path,
    query: query,
    body: body,
    authorization: request.headers.get('authorization') || ''
  });
  await saveState();
  return toResponse(result);
}

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', function (event) {
  if (!event.data || event.data.type !== 'reset') return;
  event.waitUntil(enqueue(async function () {
    memory = HarborDomain.createDb(new Date());
    await saveState();
  }));
});

self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (url.pathname.indexOf('/api/') === -1) return;
  event.respondWith(enqueue(function () {
    return handleRequest(event.request, url).catch(function () {
      return toResponse({ status: 500, body: { message: 'Something went wrong.' } });
    });
  }));
});
