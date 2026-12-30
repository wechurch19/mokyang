/* 홈 화면 설치용 서비스 워커. 서버(구글 스크립트) 요청은 건드리지 않습니다. */
var CACHE = 'pastoral-shell-v36';
var FILES = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/icon.svg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('pastoral-shell-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 인터넷이 되면 항상 최신 파일(수정한 내용이 바로 반영), 안 되거나 2초 넘게 느리면 저장해 둔 파일로 바로 시작
  e.respondWith(caches.open(CACHE).then(function (c) {
    var net = fetch(req).then(function (res) { if (res && res.ok) c.put(req, res.clone()); return res; });
    var slow = new Promise(function (resolve) {
      setTimeout(function () { c.match(req, { ignoreSearch: true }).then(function (h) { if (h) resolve(h); }); }, 2000);
    });
    return Promise.race([net.catch(function () { return c.match(req, { ignoreSearch: true }).then(function (h) { return h || Promise.reject(); }); }), slow]);
  }));
});

/* 알림을 누르면 앱을 열어 줍니다 */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(badgeCount(0).then(function () { setBadge(0); }).then(function () { return self.clients.matchAll({ type: 'window', includeUncontrolled: true }); }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow('./');
  }));
});

/* ---------- 웹 푸시: 앱이 꺼져 있어도 새 소식을 소리로 알려 줍니다 ----------
 * 서버는 내용 없이 "새 소식이 있다"는 신호만 보냅니다. 여기서 쌓인 개수를 세어 알림과 앱 아이콘 숫자로 보여 줍니다. */
var BADGE_URL = self.registration.scope + '__badge';
function badgeCount(delta) {
  return caches.open('pastoral-meta').then(function (c) {
    return c.match(BADGE_URL).then(function (r) { return r ? r.text() : '0'; }).then(function (t) {
      var n = delta === 0 ? 0 : (parseInt(t, 10) || 0) + delta;
      return c.put(BADGE_URL, new Response(String(n))).then(function () { return n; });
    });
  }).catch(function () { return delta === 0 ? 0 : 1; });
}
function setBadge(n) {
  try {
    if (self.navigator && self.navigator.setAppBadge) return n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge();
  } catch (e) {}
}
self.addEventListener('push', function (e) {
  e.waitUntil(Promise.all([
    badgeCount(1),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  ]).then(function (r) {
    var n = r[0], visible = r[1].some(function (c) { return c.visibilityState === 'visible'; });
    setBadge(n);
    return self.registration.showNotification('우리는교회 목회팀', {
      body: '새 소식이 ' + n + '건 있습니다. 눌러서 확인하세요.',
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
      tag: 'pastoral-push', renotify: true, silent: visible,     // 앱이 열려 있으면 앱 안 알림음과 겹치지 않게 조용히
      vibrate: [200, 100, 200]
    });
  }));
});
