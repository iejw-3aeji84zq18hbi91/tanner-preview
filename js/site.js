/* Ticks, totals, the years, the menu. */
(function () {
'use strict';
var root = document.documentElement, calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
/* an auditor's tick on each line as it is read, and two lines under the total */
var marks = document.querySelectorAll('.row,.total');
if (calm || !window.IntersectionObserver) marks.forEach(function (m) { m.classList.add('done'); });
else { var io = new IntersectionObserver(function (e) { e.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('done'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -28% 0px' }); marks.forEach(function (m) { io.observe(m); }); }
/* the top line comes back when someone turns around */
var bar = document.querySelector('.top').cloneNode(true), was = 0; bar.className = 'again wrap'; bar.querySelector('nav').setAttribute('aria-label', 'Main, again'); document.body.appendChild(bar);
addEventListener('scroll', function () { var y = Math.max(0, scrollY); if (Math.abs(y - was) < 7) return; bar.classList.toggle('in', y < was && y > innerHeight * .9); was = y; }, { passive: true });
/* once the opening is behind the page it stops being drawn, and a phone's own bars take the colour of what is on screen */
if (document.body.classList.contains('home')) { var opening = document.getElementById('hero'), past = function () { root.classList.toggle('past', scrollY > opening.offsetHeight - 2); }; addEventListener('scroll', past, { passive: true }); past(); }
/* the menu */
var sheet = document.getElementById('sheet'), buttons = document.querySelectorAll('.menu'), opener = buttons[0];
function menu(open) { sheet.hidden = !open; opener.setAttribute('aria-expanded', open ? 'true' : 'false'); root.classList.toggle('shut', open); (open ? sheet.querySelector('a') : opener).focus({ preventScroll: true }); }
buttons.forEach(function (b) { b.addEventListener('click', function () { if (sheet.hidden) opener = b; menu(sheet.hidden); }); });
addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) menu(false); });
/* the film: one still from the kitchen, then the real thing. On a phone held upright the words she says stand under the picture. */
var reel = document.getElementById('film');
if (reel) {
  var screenBox = reel.parentNode, line = screenBox.querySelector('.line'), lines = reel.textTracks && reel.textTracks[0], rolled = false; reel.controls = false;
  var roll = function (e) {
    if (!rolled) { rolled = true; if (Math.min(screen.width, screen.height) < 700) reel.src = reel.getAttribute('data-small'); if (lines) { lines.mode = 'hidden'; lines.addEventListener('cuechange', function () { var c = lines.activeCues && lines.activeCues[0]; line.textContent = c ? c.text : ''; }); } }
    screenBox.classList.add('rolling'); reel.controls = true; var go = reel.play(); if (go && go.catch) go.catch(function () { reel.controls = true; }); if (e && e.detail === 0) reel.focus({ preventScroll: true });   // only for someone using the keyboard
  };
  screenBox.querySelector('.cover').addEventListener('click', roll);
  document.querySelectorAll('.play').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); screenBox.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); roll(e); }); });
}
/* since 1940: the scroll turns the years */
var years = document.querySelector('.years');
if (years && !calm) {
  years.classList.add('moving'); var big = years.querySelector('.big'), tape = years.querySelector('.tape'), items = [].slice.call(years.querySelectorAll('li')), stops = items.map(function (l) { return +l.getAttribute('data-y'); }), n = stops.length, now = -1, asked = false;
  var turn = function () { asked = false; var r = years.getBoundingClientRect(), room = r.height - innerHeight, p = Math.min(1, Math.max(0, -r.top / room)) * (n - 1), i = Math.min(n - 2, Math.floor(p)), f = p - i, k = Math.min(1, Math.max(0, (f - .28) / .44)); k = k * k * (3 - 2 * k); var y = stops[i] + (stops[i + 1] - stops[i]) * k; big.textContent = Math.round(y); tape.style.transform = 'translate3d(' + (-(y - 1940) * 64) + 'px,0,0)'; var at = f < .5 ? i : i + 1; if (at !== now) { now = at; items.forEach(function (l, q) { l.classList.toggle('on', q === at); }); } };
  addEventListener('scroll', function () { if (!asked) { asked = true; requestAnimationFrame(turn); } }, { passive: true }); addEventListener('resize', turn); turn();
}
})();
