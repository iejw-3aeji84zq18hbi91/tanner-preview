/* The view from each Tanner city, cut from paper.
   Every ridgeline is real: computed from public elevation data for the direction the mountains stand in.
   Choose a city and the sheets are cut again. */
(function () {
'use strict';
var root = document.getElementById('ridge'), D = window.TANNER && window.TANNER.ridges; if (!root || !D) return;
var canvas = root.querySelector('canvas'), names = root.querySelector('.peaks'), picks = [].slice.call(document.querySelectorAll('[data-city]')), CITY = ['slc', 'lehi', 'phx'], ROWS = 5, N = D.n;
var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, q = new URLSearchParams(location.search);
var raw = (function () { var s = atob(D.d), n = s.length / 2, a = new Float32Array(n), i; for (i = 0; i < n; i++) a[i] = (s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8) / 65535 * (D.hi - D.lo) + D.lo; return a; })();
var LIFT = [1, 1, 2.75], from = 0, to = 0, k = 1, px = 0, py = 0, tx = 0, ty = 0, seen = false, last = 0, need = true, rise = 0;
function start(c) { var n = CITY.indexOf(c); if (n < 0 || n === to) return; from = k < .5 ? from : to; to = n; k = 0; need = true; mark(); }
function mark() { picks.forEach(function (p) { var on = p.getAttribute('data-city') === CITY[to]; p.classList.toggle('on', on); var b = p.querySelector('button'); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); names.classList.remove('in'); }
function label() { names.innerHTML = ''; var w = canvas.clientWidth, h = canvas.clientHeight, last = root.querySelector('.offices > div:last-child button'), sky = w < 900 && last ? last.getBoundingClientRect().bottom - root.getBoundingClientRect().top + 72 : 0;   // on a phone a name only stands where it clears the list of cities
  D.peaks[CITY[to]].forEach(function (p) { var o = place(p.x, p.i, to, w, h), el = document.createElement('span'); if (o[0] < 30 || o[0] > w - 60 || o[1] < sky) return; el.style.left = o[0] + 'px'; el.style.top = o[1] + 'px'; el.textContent = p.n; names.appendChild(el); }); names.classList.add('in'); }
/* one place decides where a point of a ridge sits on the screen; the shader uses the same numbers */
function frame(w, h) { var wide = Math.max(1, w / h / 2.1); return { span: Math.min(1, w / h / 1.62), sc: w < h ? .046 : .070 * Math.min(1.12, Math.max(.80, w / 1440)), base: w < 700 ? .385 : w < h ? .27 : .205 }; }
function place(x, i, c, w, h) { var f = frame(w, h), at = Math.min(N - 1, Math.max(0, x * (N - 1))), y = raw[(c * ROWS + i) * N + Math.round(at)] * LIFT[c]; return [((x - .5) / f.span + .5) * w - px * (5 - i) * 5, (1 - (f.base + (4 - (4 - i)) * .012 + y * f.sc)) * h]; }
picks.forEach(function (p) { var c = p.getAttribute('data-city'), b = p.querySelector('button') || p; b.addEventListener('click', function () { start(c); }); p.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') start(c); }); b.addEventListener('focus', function () { start(c); }); });
if (q.has('city')) { to = from = Math.max(0, CITY.indexOf(q.get('city'))); if (q.has('k')) { from = (to + 2) % 3; k = parseFloat(q.get('k')); } } mark();
/* the graphics wait until someone is close: nothing here may slow the opening */
if (window.IntersectionObserver) { var near = new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) { near.disconnect(); scene(); } }, { rootMargin: '110% 0px' }); near.observe(root); } else scene();
function scene() {
var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) { root.classList.add('plain'); return; }
var V = '#version 300 es\nlayout(location=0) in vec2 a;out vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
var F = '#version 300 es\nprecision highp float;uniform highp sampler2D R;uniform sampler2D felt;uniform vec2 size;uniform float dpr;uniform vec3 mixing;uniform vec4 fr;uniform vec2 look;uniform vec3 lift;uniform float rise;in vec2 u;out vec4 o;\n' +
'float row(float c,int i,float x,float l){float y=(c*5.+float(i)+.5)/15.;return textureLod(R,vec2(x,y),0.).r;}\n' +
'float soft(float c,int i,float x,float w){float s=0.;for(int j=-3;j<=3;j++)s+=row(c,i,x+float(j)*w,0.)*(j==0?.22:abs(j)==1?.19:abs(j)==2?.13:.07);return s;}\n' +
'float turn(float x,int i){return smoothstep(0.,1.,clamp(mixing.z*1.75-x*.55-float(4-i)*.05,0.,1.));}\n' +
'float up(float c){return c<.5?lift.x:c<1.5?lift.y:lift.z;}\n' +
'float ridge(int i,float X,float w){float x=(X-.5)*fr.x+.5+look.x*float(5-i)*.0035;float t=turn(X,i);float a=w>0.?soft(mixing.x,i,x,w):row(mixing.x,i,x,0.),b=w>0.?soft(mixing.y,i,x,w):row(mixing.y,i,x,0.);float dip=sin(t*3.14159)*1.15;return fr.z+float(i)*.012+(mix(a*up(mixing.x),b*up(mixing.y),t)-dip)*fr.y-(1.-rise)*(.10+.10*float(i))+look.y*float(5-i)*.0025;}\n' +
'float grain(vec2 p,float s){vec2 f=p/s;float e=1./1024.;return (texture(felt,f+vec2(-e,e)).r-texture(felt,f+vec2(e,-e)).r);}\n' +
'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
'vec3 paper(int i){return i==0?vec3(.150,.0265,.0040):i==1?vec3(.392,.0720,.0075):i==2?vec3(.640,.1580,.0240):i==3?vec3(.830,.3500,.1180):i==4?vec3(.915,.6050,.3500):vec3(.955,.865,.735);}\n' +
'float shade(int i,vec2 p,float w,vec2 off){float x=(p.x-off.x)/size.x;float h=ridge(i,x,w/size.x*fr.x*.33)*size.y-off.y;float s=(ridge(i,x+.006,0.)-ridge(i,x-.006,0.))*size.y/(.012*size.x);float d=(p.y-h)/sqrt(1.+s*s*.8);return 1.-smoothstep(-w*.55,w,d);}\n' +
'void main(){vec2 p=u*size;vec3 col=vec3(0.);int hit=5;float cover=0.;vec3 acc=vec3(0.);float left=1.;\n' +
'for(int i=0;i<6;i++){float a=1.,d=99.,s=0.;if(i<5){float X=u.x;float h=ridge(i,X,0.)*size.y;float e=1.5/size.x;s=(ridge(i,X+e,0.)-ridge(i,X-e,0.))*size.y/(2.*e*size.x);d=(h-p.y)/sqrt(1.+s*s);a=clamp(d*dpr+.5,0.,1.);if(a<=0.)continue;}\n' +
'vec3 c=paper(i);float g=grain(p+vec2(float(i)*311.,float(i)*137.),520.)*.62;float l=1.+g*(i==5?.85:1.25);\n' +
'if(i==5){float r=length((u-vec2(.30,.86))*vec2(size.x/size.y,1.));l*=1.04-.13*smoothstep(.1,1.5,r);}else{l*=mix(1.10,.90,smoothstep(0.,.55,(ridge(i,u.x,.012)-u.y)/.5));}\n' +
'float sh=0.;for(int j=max(0,i-2);j<i;j++){float deep=float(i-j);float a1=shade(j,p,(16.+20.*deep)*fr.w,vec2(9.,-3.)*deep*fr.w),a2=shade(j,p,(60.+50.*deep)*fr.w,vec2(22.,-4.)*deep*fr.w);sh=1.-(1.-sh)*(1.-a1*(deep<1.5?.40:.20))*(1.-a2*.26);}\n' +
'vec3 shadow=i==5?vec3(.62,.40,.27):vec3(.36,.20,.16);c*=l*mix(vec3(1.),shadow,sh);\n' +
'if(i<5){float rim=1.-smoothstep(.2,1.9,d);float lightside=clamp(.55+s*.55,0.,1.);c=mix(c,c*1.18+vec3(.115,.070,.040)*(i<2?1.:1.5),rim*lightside);c*=1.-.24*rim*(1.-lightside);}\n' +
'acc+=c*a*left;left*=1.-a;if(left<.004)break;}\n' +
'col=acc;col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col));o=vec4(col+(hash(gl_FragCoord.xy)-.5)*(1.8/255.),1.);}';
function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
var many = gl.getExtension('KHR_parallel_shader_compile');
var P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, V)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(P);
(function look() { if (many && !gl.getProgramParameter(P, many.COMPLETION_STATUS_KHR)) return setTimeout(look, 8); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(P)); root.classList.add('plain'); return; } run(); })();
function run() {
var L = {}; ['R', 'felt', 'size', 'dpr', 'mixing', 'fr', 'look', 'lift', 'rise'].forEach(function (n) { L[n] = gl.getUniformLocation(P, n); }); gl.useProgram(P); var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
var T = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, N, 15, 0, gl.RED, gl.FLOAT, raw); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); }); gl.uniform1i(L.R, 0);
var W = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, W); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255])); gl.uniform1i(L.felt, 1);
if (window.TANNER.paper) { var im = new Image(); im.onload = function () { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, W); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); }); need = true; root.setAttribute('data-ready', '1'); }; im.src = 'data:image/webp;base64,' + window.TANNER.paper.felt; }
function size() { var w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); need = true; draw(); if (k >= 1 && rise >= 1) label(); }
function draw() { var w = canvas.clientWidth, h = canvas.clientHeight, f = frame(w, h); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(L.size, w, h); gl.uniform1f(L.dpr, canvas.width / w); gl.uniform3f(L.mixing, from, to, k); gl.uniform4f(L.fr, f.span, f.sc, f.base, Math.min(1.15, Math.max(.6, w / 1440))); gl.uniform2f(L.look, px, py); gl.uniform3f(L.lift, LIFT[0], LIFT[1], LIFT[2]); gl.uniform1f(L.rise, 1 - Math.pow(1 - rise, 3)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
function tick(now) { requestAnimationFrame(tick); var dt = Math.min(.05, (now - last) / 1000); last = now; if (!seen || document.hidden) return; if (rise < 1) { rise = calm ? 1 : Math.min(1, rise + dt / 1.5); need = true; if (rise >= 1 && k >= 1) label(); } if (k < 1 && !q.has('k')) { k = calm ? 1 : Math.min(1, k + dt / 1.25); need = true; if (k >= 1 && rise >= 1) label(); } var ox = px, oy = py, e = 1 - Math.exp(-dt * 4); if (!calm) { px += (tx - px) * e; py += (ty - py) * e; } if (Math.abs(ox - px) + Math.abs(oy - py) > .0004) need = true; if (need) { need = false; draw(); } }
root.addEventListener('pointermove', function (e) { var r = root.getBoundingClientRect(); tx = ((e.clientX - r.left) / r.width - .5) * 2; ty = -((e.clientY - r.top) / r.height - .5) * 2; }, { passive: true });
if (window.ResizeObserver) new ResizeObserver(size).observe(canvas); size();
if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }, { threshold: .12 }).observe(root); else seen = true;
requestAnimationFrame(tick);
}
}
})();
