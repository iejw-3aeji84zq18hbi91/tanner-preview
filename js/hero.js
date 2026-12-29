/* The opening of tannerco.com.
   A storm of paperwork. The owl sweeps through it; behind him every sheet falls into line and becomes the double rule
   that closes a set of books. He lands on it, and from then on he follows the visitor.
   Browser space: x right, y up, z toward the visitor. One unit is the radius of the owl's head. */
(function () {
'use strict';
var T = window.TANNER = window.TANNER || {}, root = document.documentElement;
var canvas = document.getElementById('stage'), hero = document.getElementById('hero');
if (!canvas || !hero) return;
var query = new URLSearchParams(location.search), FREEZE = query.has('t') ? parseFloat(query.get('t')) : null, SPEED = parseFloat(query.get('speed') || '1');
var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
/* Every visit to the home page plays the opening from the top, a reload included. Someone who steps back to it from another page of the site, and people who ask for less motion, find him already on his perch. */
var REST = hero.hasAttribute('data-rest'), SEEN = false, visit = ''; try { visit = (performance.getEntriesByType('navigation')[0] || {}).type || ''; SEEN = !REST && FREEZE === null && visit !== 'reload' && !query.has('replay') && (visit === 'back_forward' || sessionStorage.getItem('tanner-inside') === '1'); if (REST) addEventListener('pagehide', function () { sessionStorage.setItem('tanner-inside', '1'); }); else sessionStorage.removeItem('tanner-inside'); } catch (e) {}
var SETTLED = REST || SEEN || (calm && FREEZE === null);
function top_() { if (!SETTLED && FREEZE === null && !location.hash) scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
top_(); addEventListener('load', top_);
var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
function still() { root.classList.add('still', 'landed', 'opened'); }
if (!gl) { still(); return; }

/* ---------- the stage, shared with the studio that filmed the owl ---------- */
var FOV = 34 * Math.PI / 180, HIGH = 6.2, DIST = HIGH / 2 / Math.tan(FOV / 2), BAR = -1.25, THICK = 0.27, GAP = 0.20, DEEP = 1.7, WIDE = 2.2, WALL = -2.2;
var LAND = 3.0, XL = 3.05, FOOTX = 3.05, END = 3.8;
var COLS = REST ? 18 : 10, X0 = REST ? -30 : -12.2, LAYERS = 14, HOMING = COLS * 2 * LAYERS, EXTRA = 56, N = HOMING + EXTRA;

/* ---------- small helpers ---------- */
var seed = 20261229; function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function mix(a, b, k) { return a + (b - a) * k; }
function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
function go(t, a, b) { return ease((t - a) / (b - a)); }
function qmul(a, b, o) { var x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]; o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o; }
function qnorm(q) { var l = 1 / (Math.hypot(q[0], q[1], q[2], q[3]) || 1); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; return q; }
function qrot(q, x, y, z, o) { var tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * tx + q[1] * tz - q[2] * ty; o[1] = y + q[3] * ty + q[2] * tx - q[0] * tz; o[2] = z + q[3] * tz + q[0] * ty - q[1] * tx; return o; }
function qslerp(a, b, k, o) { var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1, i; d = Math.abs(d); var u = 1 - k, v = k * s; if (d < 0.9995) { var th = Math.acos(d), si = 1 / Math.sin(th); u = Math.sin((1 - k) * th) * si; v = Math.sin(k * th) * si * s; } for (i = 0; i < 4; i++) o[i] = a[i] * u + b[i] * v; return qnorm(o); }

/* ---------- shaders ---------- */
var LIGHT = (function () { var l = [-0.46, 0.60, 1.0], n = Math.hypot(l[0], l[1], l[2]); return l.map(function (v) { return v / n; }); })();
var COMMON = '#version 300 es\nprecision highp float;precision highp int;\n' +
'const vec3 L=vec3(' + LIGHT.map(function (v) { return v.toFixed(6); }).join(',') + ');\n' +
'uniform mat4 uP;uniform mat4 uS;uniform float uT;uniform vec4 uWave;uniform float uSplit;\n' +
'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
'float wave(float x){float q=uWave.x-abs(x-uWave.y)/10.5;if(q<=0.)return 0.;return -uWave.z*exp(-3.1*q)*sin(15.*q)*exp(-abs(x-uWave.y)*.16)*(1.-exp(-q*30.));}\n';
var SHADE = 'uniform highp sampler2DShadow uDepth;\n' +
'float lit(vec3 w,float bias){vec4 s=uS*vec4(w,1.);vec3 c=s.xyz*.5+.5;if(c.x<0.||c.y<0.||c.x>1.||c.y>1.)return 1.;float a=0.;vec2 e=vec2(1.6/2048.,1.6/1088.);float r=hash(gl_FragCoord.xy)*6.283;mat2 m=mat2(cos(r),sin(r),-sin(r),cos(r));' +
'a+=texture(uDepth,vec3(c.xy+m*vec2(-.5,-.9)*e,c.z-bias));a+=texture(uDepth,vec3(c.xy+m*vec2(.9,-.4)*e,c.z-bias));a+=texture(uDepth,vec3(c.xy+m*vec2(.4,.9)*e,c.z-bias));a+=texture(uDepth,vec3(c.xy+m*vec2(-1.,.5)*e,c.z-bias));return a*.25;}\n';

/* sheets of paper: one bent grid, drawn many times */
var SHEET_V = COMMON + 'layout(location=0) in vec2 aUV;layout(location=1) in vec3 iPos;layout(location=2) in vec4 iRot;layout(location=3) in vec4 iBend;layout(location=4) in vec4 iKind;\n' +
'uniform bool uLightView;out vec3 vW;out vec3 vN;out vec2 vUV;flat out vec4 vK;\n' +
'vec3 turn(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}\n' +
'void main(){vec2 p=(aUV-.5)*vec2(1.7,2.2);vec2 d=vec2(cos(iBend.y),sin(iBend.y)),e=vec2(-d.y,d.x);float s=dot(p,d),t=dot(p,e);float k=iBend.x+iBend.z*t;if(abs(k)<.002)k=.002;float a=k*s;' +
'float f=iBend.w,w=f*.055*sin(s*4.6+uT*13.+iKind.w*40.)+f*.03*sin(t*6.+uT*17.+iKind.w*70.);float dw=f*.055*4.6*cos(s*4.6+uT*13.+iKind.w*40.);' +
'vec3 q=vec3(d*(sin(a)/k)+e*t,(1.-cos(a))/k+w);vec3 n=normalize(vec3(-d*(sin(a)+dw),cos(a)));vN=turn(iRot,n);vW=iPos+turn(iRot,q)*iKind.z;vUV=aUV;vK=iKind;gl_Position=(uLightView?uS:uP)*vec4(vW,1.);}';
var PAPERLIGHT = 'vec3 paperlight(vec3 a,vec3 N,vec3 w,float sh){float d=dot(N,L);float key=max(d,0.)*.86+.14*max(d*.5+.5,0.);float thru=max(-d,0.);vec3 sky=mix(vec3(.60,.330,.170),vec3(.52,.49,.45),N.y*.5+.5);vec3 bounce=vec3(.36,.115,.028)*max(-N.z,0.);' +
'return a*(vec3(1.05,1.,.93)*key*mix(.44,1.,sh)*.79+sky*mix(vec3(1.02,.80,.62),vec3(.66),sh)+bounce*.9)+a*a*vec3(1.,.74,.44)*thru*.62*mix(.45,1.,sh);}\n';
var SHEET_F = COMMON + SHADE + PAPERLIGHT + 'uniform sampler2D uPages;uniform bool uNear;in vec3 vW;in vec3 vN;in vec2 vUV;flat in vec4 vK;out vec4 o;\n' +
'void main(){if(uNear?vW.z<uSplit:vW.z>=uSplit)discard;vec3 N=normalize(vN);vec3 V=normalize(vec3(0.,0.,' + DIST.toFixed(4) + ')-vW);bool back=dot(N,V)<0.;if(back)N=-N;vec2 u=back?vec2(1.-vUV.x,vUV.y):vUV;float k=vK.x;vec2 c=vec2(mod(k,4.),floor(k/4.));' +
'vec2 q=(c+vec2(u.x,1.-u.y)*vec2(.992,.992)+.004)/vec2(4.,2.);vec4 pg=texture(uPages,q);vec3 stock=vK.y<.5?vec3(.945,.918,.858):vK.y<1.5?vec3(.80,.60,.40):vec3(.74,.215,.02);vec3 a=stock*mix(vec3(1.),pg.rgb,back?.10:1.);' +
'float g=hash(floor(vUV*vec2(420.,540.)))*.030;a*=.985+g;float sh=lit(vW+N*.02,.0022);o=vec4(paperlight(a,N,vW,sh),1.);}';
/* what every caster leaves in the light's view: depth for the paper, and three masks for soft shadows on the wall */
var CAST_F = COMMON + 'in vec3 vW;in vec3 vN;in vec2 vUV;flat in vec4 vK;out vec4 o;void main(){float h=vW.z+2.2;float r=1.-smoothstep(1.,2.4,h),b=smoothstep(3.6,6.5,h);o=vec4(r,1.-r-b,b,1.);}';

/* the two bars: stacks of sheets seen from the front */
var BAR_V = COMMON + 'layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 iAt;layout(location=3) in vec4 iHow;uniform bool uLightView;out vec3 vW;out vec3 vN;out vec3 vL;flat out vec4 vA;flat out vec4 vH;\n' +
'void main(){float h=iHow.x;vec3 p=vec3(iAt.x+aP.x*iAt.w,iAt.y+aP.y*h,iAt.z+aP.z*' + (DEEP / 2).toFixed(3) + ');p.y+=wave(p.x);vW=p;vN=aN;vL=vec3(aP.x*iAt.w,aP.y*h,aP.z);vA=iAt;vH=iHow;gl_Position=(uLightView?uS:uP)*vec4(p,1.);if(h<.001)gl_Position=vec4(2.,2.,2.,1.);}';
var BAR_F = COMMON + SHADE + PAPERLIGHT + 'uniform sampler2D uPages;uniform vec4 uFoot;in vec3 vW;in vec3 vN;in vec3 vL;flat in vec4 vA;flat in vec4 vH;out vec4 o;\n' +
'void main(){vec3 N=normalize(vN);float sheet=' + (THICK / LAYERS).toFixed(6) + ';float fine=sheet*.5;vec3 a;float ao=1.;vec3 cream=vec3(.93,.90,.838);' +
'if(N.y>.5){vec2 u=vec2(vL.x/vA.w*.5+.5,.5-vL.z*.5);float k=floor(vH.z*7.99);vec2 c=vec2(mod(k,4.),floor(k/4.));vec2 q=(c+vec2(1.-u.y,1.-u.x)*.992+.004)/vec2(4.,2.);a=cream*texture(uPages,q).rgb;' +
'vec2 f=(vW.xz-vec2(uFoot.x+.10,uFoot.z-.02))/vec2(.98,.52);float s=exp(-dot(f,f)*1.5)*uFoot.w;ao*=1.-.72*s;if(vH.y<.5)ao*=.42;}' +
'else if(N.z>.5){float j=floor(vL.y/fine);float r=hash(vec2(j,vA.x*3.1+vH.y*17.)),r2=hash(vec2(j+91.,vA.x*7.7+vH.y*5.));float up=hash(vec2(j+1.,vA.x*3.1+vH.y*17.));float fr=fract(vL.y/fine);' +
'float px=fwidth(vL.y)/fine;float line=smoothstep(.0,.34,fr)*smoothstep(1.,.80,fr);line=mix(line,.80,clamp(px*.9-.25,0.,1.));float out_=r-up;a=cream*(.80+.20*r2)*(.60+.40*line)*(1.+.12*clamp(out_,-1.,1.));' +
'if(r2>.955)a=vec3(.80,.27,.03)*(.72+.28*line);else if(r2>.90)a=vec3(.78,.60,.42)*(.72+.28*line);float x=abs(vL.x)-vA.w+.022*r+.006;if(x>0.)a*=.36;ao*=mix(.66,1.,smoothstep(0.,.09,vL.y));if(vH.y<.5)ao*=mix(1.,.62,smoothstep(.10,' + THICK.toFixed(2) + ',vL.y));}' +
'else{a=cream*.7;}' +
'float sh=lit(vW+N*.03,.0026);o=vec4(paperlight(a,N,vW,sh)*ao,1.);}';
var BARCAST_F = COMMON + 'in vec3 vW;in vec3 vN;in vec3 vL;flat in vec4 vA;flat in vec4 vH;out vec4 o;void main(){float h=vW.z+2.2;float r=1.-smoothstep(1.,2.4,h),b=smoothstep(3.6,6.5,h);o=vec4(r,1.-r-b,b,1.);}';

/* the orange wall, with the words pressed into it */
var WALL_V = COMMON + 'layout(location=0) in vec2 aQ;uniform vec4 uMap;uniform vec2 uPage;out vec3 vW;out vec2 vPx;void main(){vW=vec3(aQ*vec2(34.,15.),' + WALL.toFixed(2) + ');vPx=vec2(uMap.x+vW.x*uMap.z,uMap.y-vW.y*uMap.z)/uPage;gl_Position=uP*vec4(vW,1.);}';
var WALL_F = COMMON + 'uniform sampler2D uSoft;uniform sampler2D uFelt;uniform sampler2D uWords;uniform vec2 uPress;uniform vec4 uGlow;uniform vec2 uPage;in vec3 vW;in vec2 vPx;out vec4 o;\n' +
'float soft(vec2 c,int ch,float l,float r){float a=0.;vec2 e=vec2(r/2048.,r/1088.);float t=hash(gl_FragCoord.xy)*6.283;mat2 m=mat2(cos(t),sin(t),-sin(t),cos(t));for(int i=0;i<4;i++){vec2 d=i==0?vec2(.7,.3):i==1?vec2(-.3,.7):i==2?vec2(-.7,-.3):vec2(.3,-.7);a+=textureLod(uSoft,c+m*d*e,l)[ch];}return a*.25;}\n' +
'vec2 ink(vec2 p,float l){vec2 m=vec2(0.);if(p.x>0.&&p.y>0.&&p.x<1.&&p.y<1.)m=textureLod(uWords,p,l).rg;return m;}\n' +
'void main(){vec2 f=vW.xy/3.5;float e=1./1024.;float hx=texture(uFelt,f+vec2(e,0.)).r-texture(uFelt,f-vec2(e,0.)).r,hy=texture(uFelt,f+vec2(0.,e)).r-texture(uFelt,f-vec2(0.,e)).r;' +
'vec2 w=vec2(0.);if(vPx.x>0.&&vPx.y>0.&&vPx.x<1.&&vPx.y<1.)w=texture(uWords,vPx).rg;float m=clamp(w.r*uPress.x+w.g*uPress.y,0.,1.);' +
'vec2 px=1.6/uPage;vec2 a0=ink(vPx+vec2(px.x,0.),1.2),a1=ink(vPx-vec2(px.x,0.),1.2),b0=ink(vPx+vec2(0.,px.y),1.2),b1=ink(vPx-vec2(0.,px.y),1.2);vec2 g=vec2(dot(a0-a1,uPress),-dot(b0-b1,uPress));' +
'vec3 N=normalize(vec3(-hx*1.15*mix(1.,.45,m)+g.x*.62,-hy*1.15*mix(1.,.45,m)+g.y*.62,1.));' +
'vec4 s=uS*vec4(vW,1.);vec2 c=s.xy*.5+.5;float r=soft(c,0,1.,2.6),q=soft(c,1,3.1,9.),b=soft(c,2,4.4,22.);float sh=1.-(1.-r*.92)*(1.-q*.86)*(1.-b*.62);' +
'vec2 z=(vW.xy-uGlow.xy)*vec2(.118,.172);float spot=exp(-dot(z,z));float d=max(dot(N,L),0.)/L.z;vec3 base=mix(vec3(.560,.0790,.0072),vec3(.930,.872,.780),m);' +
'vec3 light=vec3(1.05,1.,.95)*(.20+.80*spot)*d*(1.-sh*.80)+vec3(.13,.10,.085);light=mix(light,max(light,vec3(.50,.47,.43)),m);vec3 col=base*light*uGlow.z;col*=1.-.10*(1.-m)*smoothstep(0.,.5,length(g));o=vec4(col,1.);}';

/* the owl, filmed frame by frame from where this camera stands */
var OWL_V = COMMON + 'layout(location=0) in vec2 aQ;uniform vec3 uAt;uniform vec4 uBox;uniform vec2 uSpan;uniform vec2 uNudge;uniform bool uLightView;uniform float uBreath;out vec2 vUV;out vec2 vF;out vec3 vW;\n' +
'void main(){vec2 u=mix(uBox.xy,uBox.zw,aQ*.5+.5);vF=u;vec2 b=u;float foot=uSpan.y;b.y=foot+(b.y-foot)*(1.+uBreath*step(foot,b.y));vec3 C=vec3(0.,0.,' + DIST.toFixed(5) + '),f=normalize(uAt-C),r=normalize(cross(f,vec3(0.,1.,0.))),up=cross(r,f);' +
'vec3 p=uAt+(r*(b.x-.5)+up*(b.y-.5))*uSpan.x;p.y+=uNudge.x;vW=p;vUV=vec2(aQ.x*.5+.5,.5-aQ.y*.5);if(uLightView)gl_Position=uS*vec4(p,1.);else{gl_Position=uP*vec4(p,1.);vec4 n=uP*vec4(p-f*uNudge.y,1.);gl_Position.z=n.z/n.w*gl_Position.w;}}';
var OWL_F = COMMON + SHADE + 'uniform sampler2D uPic;uniform sampler2D uHeadA;uniform sampler2D uHeadB;uniform sampler2D uShutA;uniform sampler2D uShutB;uniform vec4 uHead;uniform vec4 uHeadBox;uniform mat3 uTurnA;uniform mat3 uTurnB;uniform vec4 uBlend;uniform bool uLightView;in vec2 vUV;in vec2 vF;in vec3 vW;out vec4 o;\n' +
'vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}\n' +
'vec2 roll(vec2 f,mat3 m){vec2 d=(f-uHead.xy)/uHead.z;float r=length(d);if(r>=1.)return f;float z=sqrt(max(0.,1.-r*r));vec3 n=m*vec3(d,z);vec2 g=n.xy;float k=smoothstep(1.,.80,r);return uHead.xy+mix(d,g,k)*uHead.z;}\n' +
'vec4 head(sampler2D open,sampler2D shut,mat3 m){vec2 q=(roll(vF,m)-uHeadBox.xy)/(uHeadBox.zw-uHeadBox.xy);q.y=1.-q.y;vec4 a=texture(open,q);if(uBlend.y>0.)a=mix(a,texture(shut,q),uBlend.y);return a;}\n' +
'void main(){vec4 c=texture(uPic,vUV);if(uBlend.z>.5){vec2 q=(vF-uHeadBox.xy)/(uHeadBox.zw-uHeadBox.xy);vec2 e=smoothstep(vec2(0.),vec2(.03),q)*smoothstep(vec2(1.),vec2(.97),q);float k=e.x*smoothstep(0.,.07,q.y)*smoothstep(1.,.97,q.y);if(k>0.){vec4 h=head(uHeadA,uShutA,uTurnA);if(uBlend.x>0.)h=mix(h,head(uHeadB,uShutB,uTurnB),uBlend.x);c=mix(c,h,k);}}' +
'if(uLightView){if(c.a<.5)discard;float h=vW.z+2.2;float r=1.-smoothstep(1.,2.4,h),b=smoothstep(3.6,6.5,h);o=vec4(r,1.-r-b,b,1.);return;}' +
'if(c.a<.004)discard;vec3 rgb=lin(clamp(c.rgb/max(c.a,.001),0.,1.));float sh=mix(.86,1.,lit(vW+vec3(0.,0.,1.1),.004));o=vec4(rgb*sh*c.a,c.a);}';

/* sheets close to the glass are out of focus: gathered as discs of light */
var FULL_V = '#version 300 es\nlayout(location=0) in vec2 aQ;out vec2 vUV;void main(){vUV=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}';
var BLUR_F = '#version 300 es\nprecision highp float;uniform sampler2D uPic;uniform highp sampler2D uZ;uniform vec2 uPx;uniform float uAmt;in vec2 vUV;out vec4 o;\n' +
'float coc(vec2 u){float d=texture(uZ,u).r;if(d>=1.)return 0.;float n=.1,f=30.;float w=n*f/(f-d*(f-n));return clamp(uAmt*(1./w-1./7.6),0.6,22.);}\n' +
'void main(){vec4 s=vec4(0.);float W=0.,R=20.;float t=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.283;for(int i=0;i<84;i++){float q=(float(i)+.5)/84.,r=pow(q,.75)*R,a=float(i)*2.399963+t,ar=1.5*R*R*sqrt(q)/84.;vec2 u=vUV+vec2(cos(a),sin(a))*r*uPx;vec4 c=texture(uPic,u);float k=coc(u);float w=c.a>0.?smoothstep(r-1.2,r+1.2,k)/(k*k+.8)*ar:0.;s+=c*w;}' +
'float al=clamp(s.a*1.06,0.,1.);o=s.a>0.?vec4(s.rgb/s.a*al,al):vec4(0.);}';
var FINAL_F = '#version 300 es\nprecision highp float;uniform sampler2D uMain;uniform sampler2D uNearPic;uniform float uHas;uniform vec2 uPx;uniform float uT;uniform float uIn;in vec2 vUV;out vec4 o;\n' +
'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
'void main(){vec3 c=texture(uMain,vUV).rgb;if(uHas>.5){vec4 n=texture(uNearPic,vUV)*.2;for(int i=0;i<8;i++){float a=float(i)*.7854;n+=texture(uNearPic,vUV+uPx*vec2(cos(a),sin(a))*1.45)*.1;}c=c*(1.-n.a)+n.rgb;}' +
'c*=uIn;c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*(1.9/255.);o=vec4(c,1.);}';

/* All of them at once and off the page's own thread: one after another they would hold a first visit for two seconds. */
var many = gl.getExtension('KHR_parallel_shader_compile');
function program(v, f) { var p = gl.createProgram(), s = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(function (q) { var x = gl.createShader(q[0]); gl.shaderSource(x, q[1]); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p); return { p: p, s: s, u: {} }; }
function finish(o) { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { o.s.forEach(function (x) { console.error(gl.getShaderInfoLog(x)); }); throw new Error(gl.getProgramInfoLog(o.p) || 'link'); } for (var n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS), i = 0, a; i < n; i++) { a = gl.getActiveUniform(o.p, i); o.u[a.name] = gl.getUniformLocation(o.p, a.name); } }
var pWall = program(WALL_V, WALL_F), pSheet = program(SHEET_V, SHEET_F), pFinal = program(FULL_V, FINAL_F), pBar = program(BAR_V, BAR_F), pOwl = program(OWL_V, OWL_F), pCast = program(SHEET_V, CAST_F), pBarCast = program(BAR_V, BARCAST_F), pBlur = program(FULL_V, BLUR_F), programs = [pWall, pSheet, pFinal, pBar, pOwl, pCast, pBarCast, pBlur];
var made = new Promise(function (yes) { (function look() { if (!many || programs.every(function (o) { return gl.getProgramParameter(o.p, many.COMPLETION_STATUS_KHR); })) yes(); else setTimeout(look, 6); })(); });
T.marks = { asked: Math.round(performance.now()) };

/* ---------- shapes ---------- */
function buffer(data, target, usage) { var b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
var quad = gl.createVertexArray(); gl.bindVertexArray(quad); buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
var GX = 10, GY = 14, sheetVAO = gl.createVertexArray(), sheetCount, inst = new Float32Array(N * 15), instBuf;
(function () { var v = [], q = [], x, y; for (y = 0; y <= GY; y++) for (x = 0; x <= GX; x++) v.push(x / GX, y / GY); for (y = 0; y < GY; y++) for (x = 0; x < GX; x++) { var a = y * (GX + 1) + x; q.push(a, a + 1, a + GX + 1, a + 1, a + GX + 2, a + GX + 1); } gl.bindVertexArray(sheetVAO); buffer(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(new Uint16Array(q), gl.ELEMENT_ARRAY_BUFFER); sheetCount = q.length;
  instBuf = buffer(inst, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); [[1, 3, 0], [2, 4, 12], [3, 4, 28], [4, 4, 44]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 60, a[2]); gl.vertexAttribDivisor(a[0], 1); }); })();
var barVAO = gl.createVertexArray(), barCount, barInst = new Float32Array(COLS * 2 * 8), barBuf;
(function () { var v = [], q = [], S = 10, i, k = 0; function face(f, n) { for (i = 0; i < S; i++) { var a = -1 + 2 * i / S, b = -1 + 2 * (i + 1) / S, p = f(a, b); p.forEach(function (w) { v.push(w[0], w[1], w[2], n[0], n[1], n[2]); }); q.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; } }
  face(function (a, b) { return [[a, 0, 1], [b, 0, 1], [b, 1, 1], [a, 1, 1]]; }, [0, 0, 1]); face(function (a, b) { return [[a, 1, 1], [b, 1, 1], [b, 1, -1], [a, 1, -1]]; }, [0, 1, 0]); face(function (a, b) { return [[a, 0, -1], [b, 0, -1], [b, 0, 1], [a, 0, 1]]; }, [0, -1, 0]); face(function (a, b) { return [[b, 0, -1], [a, 0, -1], [a, 1, -1], [b, 1, -1]]; }, [0, 0, -1]);
  [-1, 1].forEach(function (x) { [[x, 0, -1], [x, 0, 1], [x, 1, 1], [x, 1, -1]].forEach(function (w) { v.push(w[0], w[1], w[2], x, 0, 0); }); q.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; });
  gl.bindVertexArray(barVAO); buffer(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12); buffer(new Uint16Array(q), gl.ELEMENT_ARRAY_BUFFER); barCount = q.length;
  barBuf = buffer(barInst, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); [[2, 0], [3, 16]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], 4, gl.FLOAT, false, 32, a[1]); gl.vertexAttribDivisor(a[0], 1); }); })();
gl.bindVertexArray(null);

/* ---------- pictures ---------- */
function texture(opt) { var t = gl.createTexture(); opt = opt || {}; gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.min || gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, opt.mag || gl.LINEAR); var w = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); return t; }
var aniso = gl.getExtension('EXT_texture_filter_anisotropic'); function sharp() { if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
function blobOf(b64) { var s = atob(b64), n = s.length, a = new Uint8Array(n), i; for (i = 0; i < n; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: 'image/webp' }); }
function decode(b64) { // premultiplied, ready for the card
  var blob = typeof b64 === 'string' ? null : b64;
  function viaImage() { return new Promise(function (yes, no) { var i = new Image(); i.onload = function () { yes({ pic: i, pre: true }); }; i.onerror = no; i.src = blob ? URL.createObjectURL(blob) : 'data:image/webp;base64,' + b64; }); }
  if (!window.createImageBitmap) return viaImage();
  return createImageBitmap(blob || blobOf(b64), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).then(function (b) { return { pic: b, pre: false }; }, viaImage);
}
function put(tex, d, mip) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!d.pre); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d.pic); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (mip) gl.generateMipmap(gl.TEXTURE_2D); if (d.pic.close) d.pic.close(); }
var feltTex = texture({ repeat: true, min: gl.LINEAR_MIPMAP_LINEAR }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
if (T.paper && T.paper.felt) decode(T.paper.felt).then(function (d) { put(feltTex, d, true); gl.bindTexture(gl.TEXTURE_2D, feltTex); sharp(); dirty = 3; });

/* the pages in the storm. Every total on them is the true sum of its column. */
var pagesTex = texture({ min: gl.LINEAR_MIPMAP_LINEAR });
function drawPages() {
  var c = document.createElement('canvas'), g = c.getContext('2d'), W = 512, H = 662, INK = '#26262b', FAINT = '#7d8a93', RED = '#d4560a', k; c.width = W * 4; c.height = H * 2; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  var sans = getComputedStyle(root).getPropertyValue('--sans') || 'Helvetica, Arial, sans-serif', r = (function (s) { return function () { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; })(1940);
  function money(n) { return n < 0 ? '(' + Math.abs(n).toLocaleString('en-US') + ')' : n.toLocaleString('en-US'); }
  function txt(s, x, y, z, w, col, al) { g.font = (w || 400) + ' ' + z + 'px ' + sans; g.fillStyle = col || INK; g.textAlign = al || 'left'; g.fillText(s, x, y); }
  function rule(x0, y, x1, w, col) { g.fillStyle = col || INK; g.fillRect(x0, y, x1 - x0, w); }
  function twice(x0, y, x1) { rule(x0, y, x1, 2.4); rule(x0, y + 6, x1, 2.4); }
  function tick(x, y, z) { g.strokeStyle = RED; g.lineWidth = 3.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + z * .32, y + z * .36); g.lineTo(x + z, y - z * .62); g.stroke(); }
  function amount(m) { return Math.round((0.12 + r() * 0.88) * m); }
  var pages = [
    function () { var y = 118, i, sum = [0, 0, 0]; txt('General ledger', 40, 62, 30, 600); for (i = 0; i < 19; i++) { rule(36, y + i * 26 + 8, 476, 1, '#a9c0cb'); } [150, 262, 370].forEach(function (x) { g.fillStyle = '#e0a58a'; g.fillRect(x, 84, 1.4, 536); }); for (i = 0; i < 17; i++) { var a = [amount(48000), amount(9600), amount(31000)]; txt(String(4000 + i * 10), 42, y + i * 26, 17, 400, FAINT); a.forEach(function (v, j) { sum[j] += v; txt(money(v), 252 + j * 110, y + i * 26, 17, 400, INK, 'right'); }); if (r() < .42) tick(258 + 110 * Math.floor(r() * 3), y + i * 26 - 4, 15); } sum.forEach(function (v, j) { txt(money(v), 252 + j * 110, y + 18 * 26, 17, 700, INK, 'right'); twice(172 + j * 110, y + 18 * 26 + 8, 254 + j * 110); }); },
    function () { var y = 150, i, rows = ['Product revenue', 'Service revenue', 'Other revenue'], cost = ['Cost of revenue', 'Payroll', 'Rent', 'Software', 'Insurance', 'Depreciation', 'Professional fees'], s = 0, t = 0; txt('Statement of income', 40, 66, 30, 600); txt('For the year ended December 31', 40, 96, 17, 400, FAINT); rows.forEach(function (n) { var v = amount(4200000) + 900000; s += v; txt(n, 40, y, 18); txt(money(v), 472, y, 18, 400, INK, 'right'); y += 30; }); rule(350, y - 20, 474, 1.4); txt('Total revenue', 40, y + 4, 18, 700); txt(money(s), 472, y + 4, 18, 700, INK, 'right'); y += 48; cost.forEach(function (n) { var v = amount(620000) + 40000; t += v; txt(n, 40, y, 18); txt(money(v), 472, y, 18, 400, INK, 'right'); if (r() < .5) tick(326, y - 4, 16); y += 30; }); rule(350, y - 20, 474, 1.4); txt('Total expenses', 40, y + 4, 18, 700); txt(money(t), 472, y + 4, 18, 700, INK, 'right'); y += 52; txt('Net income', 40, y, 20, 700); txt(money(s - t), 472, y, 20, 700, INK, 'right'); twice(350, y + 10, 474); },
    function () { var a = ['Cash', 'Receivables', 'Inventory', 'Prepaid', 'Equipment', 'Buildings', 'Land'], l = ['Payables', 'Accrued', 'Deferred', 'Notes', 'Leases'], i, s = 0, t = 0, y = 140; txt('Balance sheet', 40, 66, 30, 600); g.fillStyle = INK; g.fillRect(256, 112, 1.6, 440); rule(40, 112, 474, 2.4); a.forEach(function (n, i) { var v = amount(1900000); s += v; txt(n, 40, y + 10 + i * 34, 16); txt(money(v), 244, y + 10 + i * 34, 16, 400, INK, 'right'); }); l.forEach(function (n, i) { var v = amount(620000); t += v; txt(n, 270, y + 10 + i * 34, 16); txt(money(v), 472, y + 10 + i * 34, 16, 400, INK, 'right'); }); txt('Equity', 270, y + 10 + 5 * 34, 16); txt(money(s - t), 472, y + 10 + 5 * 34, 16, 400, INK, 'right'); txt(money(s), 244, 520, 18, 700, INK, 'right'); txt(money(s), 472, 520, 18, 700, INK, 'right'); twice(150, 530, 246); twice(376, 530, 474); tick(118, 514, 22); tick(344, 514, 22); },
    function () { var y = 236, i, s = 0; txt('Invoice', 40, 74, 40, 600); txt('No. ' + (10000 + Math.floor(r() * 8999)), 472, 74, 20, 400, FAINT, 'right'); [120, 146, 172].forEach(function (q, i) { rule(40, q, 220 - i * 34, 7, '#c9ced2'); }); rule(40, 206, 474, 2); for (i = 0; i < 8; i++) { var q = 1 + Math.floor(r() * 9), p = amount(900), v = q * p; s += v; rule(40, y + i * 38 - 9, 190 + r() * 70, 7, '#b9bfc4'); txt(String(q), 316, y + i * 38, 18, 400, INK, 'right'); txt(money(p), 384, y + i * 38, 18, 400, INK, 'right'); txt(money(v), 472, y + i * 38, 18, 400, INK, 'right'); rule(40, y + i * 38 + 13, 474, 1, '#d5dade'); } txt('Total', 316, 578, 22, 700, INK, 'right'); txt(money(s), 472, 578, 22, 700, INK, 'right'); twice(372, 590, 474); },
    function () { var i, y = 40, x; g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(36, 36, 440, 590); rule(36, 96, 476, 2.6); txt('Schedule', 50, 76, 26, 700); txt('2026', 462, 78, 30, 700, INK, 'right'); for (i = 0; i < 15; i++) { y = 96 + (i + 1) * 34; rule(36, y, 476, 1.2); txt(String(i + 1), 48, y - 11, 15, 700); rule(74, y - 17, 170 + r() * 150, 6, '#bfc5ca'); if (r() < .75) txt(money(amount(240000)), 466, y - 10, 16, 400, INK, 'right'); } g.fillRect(350, 96, 1.4, 510); },
    function () { var i, h, b = [], m; txt('Revenue by quarter', 40, 66, 28, 600); for (i = 0; i < 8; i++) b.push(120 + i * 30 + r() * 60); m = Math.max.apply(0, b); rule(40, 470, 474, 2); [0, 1, 2, 3].forEach(function (q) { rule(40, 470 - (q + 1) * 86, 474, 1, '#cfd6da'); }); b.forEach(function (v, i) { h = v / m * 340; g.fillStyle = i === 7 ? RED : '#d8b494'; g.fillRect(52 + i * 53, 470 - h, 34, h); }); [510, 536, 562, 588].forEach(function (y, i) { rule(40, y, 470 - i * 58 - r() * 40, 7, '#c9ced2'); }); },
    function () { var y = 150, bank = 1284000 + amount(300000), out = [], dep = amount(90000) + 20000, s = 0, i; txt('Bank reconciliation', 40, 66, 30, 600); txt('December 31', 40, 96, 17, 400, FAINT); txt('Balance per bank', 40, y, 18, 700); txt(money(bank), 472, y, 18, 700, INK, 'right'); y += 40; txt('Deposits in transit', 40, y, 18); txt(money(dep), 472, y, 18, 400, INK, 'right'); tick(326, y - 4, 16); y += 40; txt('Outstanding checks', 40, y, 18); for (i = 0; i < 7; i++) { var v = amount(26000) + 800; s += v; y += 29; txt(String(20411 + i * 7), 62, y, 17, 400, FAINT); txt(money(-v), 472, y, 17, 400, INK, 'right'); if (i % 3 !== 1) tick(326, y - 4, 15); } rule(350, y + 12, 474, 1.4); y += 40; txt('Adjusted bank balance', 40, y, 18, 700); txt(money(bank + dep - s), 472, y, 18, 700, INK, 'right'); twice(350, y + 9, 474); y += 58; txt('Balance per books', 40, y, 18, 700); txt(money(bank + dep - s), 472, y, 18, 700, INK, 'right'); twice(350, y + 9, 474); tick(300, y - 4, 24); },
    function () { var y; txt('Memorandum', 40, 70, 30, 600); rule(40, 92, 474, 2.4); for (y = 126; y < 600; y += 22) { if (Math.floor((y - 126) / 22) % 6 === 5) continue; rule(40, y, 474 - (Math.floor((y - 126) / 22) % 6 === 4 ? 190 : r() * 44), 7, '#c2c8cd'); } }
  ];
  for (k = 0; k < 8; k++) { g.save(); g.translate((k % 4) * W, Math.floor(k / 4) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); pages[k](); g.restore(); }
  gl.bindTexture(gl.TEXTURE_2D, pagesTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); sharp();
}

/* ---------- where everything goes on this screen ---------- */
var view = { W: 0, H: 0, U: 0, cx: 0, cy: 0, ratio: 1 }, P = new Float32Array(16), S = new Float32Array(16), wordsTex = texture({ min: gl.LINEAR_MIPMAP_LINEAR }), eye = { x: 0, y: 0, z: 0 };
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array([0, 0]));
(function () { var l = LIGHT, r = [l[2], 0, -l[0]], n = Math.hypot(r[0], r[2]); r = [r[0] / n, 0, r[2] / n]; var u = [l[1] * r[2] - l[2] * r[1], l[2] * r[0] - l[0] * r[2], l[0] * r[1] - l[1] * r[0]], sx = 1 / 14, sy = 1 / 7.4, sz = 1 / 18; S.set([r[0] * sx, u[0] * sy, -l[0] * sz, 0, r[1] * sx, u[1] * sy, -l[1] * sz, 0, r[2] * sx, u[2] * sy, -l[2] * sz, 0, 0, 0, 0, 1]); })();
function lens() { var n = .1, f = 30, w = view.W, h = view.H, a = 2 * view.U * DIST / w, b = 2 * view.U * DIST / h, sx = 2 * view.cx / w - 1, sy = 1 - 2 * view.cy / h, D = DIST + eye.z; P.set([a, 0, 0, 0, 0, b, 0, 0, -sx, -sy, (f + n) / (n - f) * 1, -1, -a * eye.x + sx * D, -b * eye.y + sy * D, 2 * f * n / (n - f) - (f + n) / (n - f) * D, D]); }
var rt = {}, near = {}, soft = {}, samples = 4, quality = 1;
function target(o, w, h, fmt, depthTex) { [o.fb, o.ms].forEach(function (f) { if (f) gl.deleteFramebuffer(f); }); [o.tex, o.z].forEach(function (t) { if (t) gl.deleteTexture(t); }); [o.rc, o.rz].forEach(function (r) { if (r) gl.deleteRenderbuffer(r); }); o.ms = o.rc = o.rz = o.z = null; o.w = w; o.h = h; o.tex = texture({}); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); o.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0); if (depthTex) { o.z = texture({ min: gl.NEAREST, mag: gl.NEAREST }); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, o.z, 0); } }
soft.w = 2048; soft.h = 1088; soft.tex = texture({ min: gl.LINEAR_MIPMAP_LINEAR }); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, soft.w, soft.h); soft.z = texture({}); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, soft.w, soft.h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
soft.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, soft.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, soft.tex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, soft.z, 0);
var blurOut = {}, floaty = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');

function layout() {
  var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; var a = w / h, U, cx, cy;
  if (a >= 1.05) { U = h / HIGH; if (w < 1180) U = Math.min(U, w / 7.9); cx = (w - U * clamp(1.85 + (a - 1.6) * .8, 1.62, 2.5)) - XL * DIST / (DIST - .36) * U; cy = h * .705 - 1.25 * U; }
  else { U = Math.min(h / 6.9, w / 3.05); if (a > .62) U = Math.min(h / 7.4, w / 4.4); cx = w * (a > .62 ? .70 : .60) - XL * DIST / (DIST - .36) * U; cy = h - .118 * h - (.0 + 1.25) * U - .34 * U; }
  if (REST && a >= 1.05) { U = h / 5.75; cx = w - U * clamp(1.75 + (a - 1.6) * .5, 1.7, 2.5) - XL * DIST / (DIST - .36) * U; cy = h * .815 - 1.25 * U; }
  view.W = w; view.H = h; view.U = U; view.cx = cx; view.cy = cy; var dpr = window.devicePixelRatio || 1; view.ratio = Math.min(dpr, 2) * quality; var W = Math.round(w * view.ratio), H = Math.round(h * view.ratio);
  if (canvas.width !== W || canvas.height !== H || !rt.tex || rt.again) { rt.again = false; canvas.width = W; canvas.height = H; target(rt, W, H, gl.SRGB8_ALPHA8, false); rt.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms); rt.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.SRGB8_ALPHA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rt.rc); rt.rz = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rt.rz); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rt.rz); var k = 900 / h, nw = Math.max(2, Math.round(w * k * .5)), nh = Math.max(2, Math.round(h * k * .5)); target(near, nw, nh, gl.SRGB8_ALPHA8, true); target(blurOut, nw, nh, floaty ? gl.RGBA16F : gl.RGBA8, false); }
  root.style.setProperty('--owl-x', (cx + XL * DIST / (DIST - .36) * U) + 'px'); root.style.setProperty('--bar-y', (cy + 1.25 * U * DIST / (DIST + .85)) + 'px'); root.style.setProperty('--rule-y', (cy + (THICK * 2 + GAP - BAR) * U * DIST / (DIST - .85)) + 'px'); words(); dirty = 3;
}
/* The headline is real text on the page. Here it is measured letter by letter and pressed into the wall at the same place. */
function words() {
  var box = canvas.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 2), c = document.createElement('canvas'), g; c.width = Math.round(view.W * k); c.height = Math.round(view.H * k); g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.globalCompositeOperation = 'lighter'; g.textBaseline = 'alphabetic';
  if (!query.has('bare')) hero.querySelectorAll('[data-press]').forEach(function (el) { var st = getComputedStyle(el), walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, r = document.createRange(); g.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily; if ('fontKerning' in g) g.fontKerning = 'normal'; g.fillStyle = el.getAttribute('data-press') === '1' ? '#f00' : '#0f0'; var up = g.measureText('Hg').fontBoundingBoxAscent; while ((n = walker.nextNode())) { for (var i = 0; i < n.length; i++) { var ch = n.data[i]; if (/\s/.test(ch)) continue; r.setStart(n, i); r.setEnd(n, i + 1); var q = r.getClientRects()[0]; if (!q) continue; g.fillText(ch, q.left - box.left, q.top - box.top + up); } } });
  gl.bindTexture(gl.TEXTURE_2D, wordsTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
}

/* ---------- the owl on film ---------- */
var film = null, perch = null, frames = {}, asked = {}, picTex = texture({ min: gl.LINEAR_MIPMAP_LINEAR }), shown = -1, bodyTex = null, headTex = {}, blank = texture({}), perched = false;
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
function want(i) { if (!film || i < 0 || i >= film.frames.length || asked[i]) return; asked[i] = 1; decode(film.frames[i].src).then(function (d) { frames[i] = d; dirty = 2; }); }
function filmAt(s) { var f = film.frames, i = Math.floor((s - f[0].t) * film.fps + 1e-4); return clamp(i, -1, f.length - 1); }
function owlPath(s) { var f = film.frames, x = clamp((s - f[0].t) * film.fps, 0, f.length - 1.001), i = Math.floor(x), k = x - i, a = f[i].p, b = f[i + 1].p; return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]; }
/* His pictures come in three parts: the flight, then him on his perch, then every other turn of his head. Phones get a lighter set and keep fewer in memory. */
var SMALL = Math.min(screen.width, screen.height) < 700, KEEP = SMALL ? 12 : 44, STILL = 27;
T.film = function (d) { film = d; for (var i = 0; i < 10; i++) want(i); plan(); restNext(); };
T.rest = function (d) { perch = { span: d.span, at: d.at, yaw: d.yaw, pitch: d.pitch, box: d.box, open: [], shut: [] }; perch.open[STILL] = d.open; perch.shut[STILL] = d.shut; decode(d.body).then(function (q) { bodyTex = texture({ min: gl.LINEAR_MIPMAP_LINEAR }); put(bodyTex, q, true); wantHead(2, 5); dirty = 3; }); (function later() { if (story >= END && headTex[STILL]) headsNext(); else setTimeout(later, 250); })(); };
T.heads = function (d) { for (var k in d.open) { perch.open[k] = d.open[k]; perch.shut[k] = d.shut[k]; } dirty = 3; };
function bring(name, then) {
  function script() { var s = document.createElement('script'); s.async = true; s.src = 'assets/' + name + '.js'; document.head.appendChild(s); }
  if (!/^http/.test(location.protocol) || !window.fetch) return script();
  var file = name + (SMALL ? '-m' : ''), early = T.got && T.got[file]; if (early) delete T.got[file];   // the page's first line may have asked for it already
  function get(again) { return fetch('assets/' + file + '.bin').then(function (r) { if (!r.ok) throw 0; return r; }).catch(function () { if (again > 3) throw 0; return new Promise(function (yes) { setTimeout(yes, 700 * again); }).then(function () { return get(again + 1); }); }); }
  (early ? early.then(function (r) { if (!r.ok) throw 0; return r; }).catch(function () { return get(1); }) : get(1)).then(function (r) { return r.arrayBuffer(); }).then(function (b) { var n = new DataView(b).getUint32(0, true), d = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n; function cut(q) { return new Blob([new Uint8Array(b, at + q[0], q[1])], { type: 'image/webp' }); } then(d, cut); }).catch(script);
}
function restNext() { bring('owl-rest', function (d, cut) { d.body = cut(d.body); d.open = cut(d.open); d.shut = cut(d.shut); T.rest(d); }); }
function headsNext() { bring('owl-heads', function (d, cut) { for (var k in d.open) { d.open[k] = cut(d.open[k]); d.shut[k] = cut(d.shut[k]); } T.heads(d); }); }
if (SETTLED) restNext(); else bring('owl-flight', function (d, cut) { d.frames.forEach(function (f) { f.src = cut(f.src); }); T.film(d); });
var headAsked = {}, headLine = [], used = {}, uses = 0;
function wantHead(j, i) { var k = j * 11 + i; if (!perch || !perch.open[k] || j < 0 || i < 0 || j > 4 || i > 10 || headAsked[k]) return; headAsked[k] = 1; headLine.push(k); if (headLine.length === 1) pump(); }
function pump() { if (!headLine.length) return; var k = headLine[0]; Promise.all([decode(perch.open[k]), decode(perch.shut[k])]).then(function (d) { var a = texture({ min: gl.LINEAR_MIPMAP_LINEAR }), b; put(a, d[0], true); b = texture({ min: gl.LINEAR_MIPMAP_LINEAR }); put(b, d[1], true); headTex[k] = [a, b]; used[k] = ++uses; headLine.shift(); trim(); dirty = 3; pump(); }, function () { headLine.shift(); pump(); }); }

function trim() { var q = Object.keys(headTex), n = q.length; if (n <= KEEP) return; q.sort(function (a, b) { return used[a] - used[b]; }); for (var i = 0; i < q.length && n > KEEP; i++) { var k = +q[i]; if (k === cell.a || k === cell.b || k === STILL) continue; headTex[k].forEach(function (t) { gl.deleteTexture(t); }); delete headTex[k]; delete headAsked[k]; n--; } }
/* ---------- the storm ---------- */
var pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), rot = [], spin = new Float32Array(N * 3), kind = [], mode = new Uint8Array(N), slotOf = new Int16Array(N), t0of = new Float32Array(N), q0 = [], bend = new Float32Array(N * 4), slots = [], filled = new Uint8Array(COLS * 2), size = new Float32Array(N), v3 = [0, 0, 0, 0], qq = [0, 0, 0, 1];
var FLAT = qnorm([-Math.SQRT1_2 * Math.SQRT1_2, -Math.SQRT1_2 * Math.SQRT1_2, -Math.SQRT1_2 * Math.SQRT1_2, Math.SQRT1_2 * Math.SQRT1_2]); // lying down, long side along the rule
function enter(i, first) { // a place upwind, or anywhere in the whirl when the page opens
  var a = rnd() * 6.283, r = first ? 1.0 + Math.pow(rnd(), .75) * 5 : 6.4 + rnd() * 2, z = first ? -1.3 + Math.pow(rnd(), 1.3) * 6.6 : -1.2 + rnd() * 4.5; pos[i * 3] = Math.cos(a) * r * 1.35 + .2; pos[i * 3 + 1] = Math.sin(a) * r * .8; pos[i * 3 + 2] = z; vel[i * 3] = vel[i * 3 + 1] = vel[i * 3 + 2] = 0; rot[i] = qnorm([rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5]); for (var k = 0; k < 3; k++) spin[i * 3 + k] = (rnd() - .5) * 7; }
function setup() { for (var i = 0; i < N; i++) { enter(i, true); q0[i] = [0, 0, 0, 1]; var c = rnd(); kind[i] = [Math.floor(rnd() * 8), c < .085 ? 2 : c < .17 ? 1 : 0, 1, rnd()]; size[i] = kind[i][2] = .40 + .30 * rnd(); } }
function wind(x, y, z, t, i, o) { // a whirl around the middle of the picture, leaning toward the glass
  var rx = (x - .2) * .74, ry = (y + .1) * 1.12, r = Math.hypot(rx, ry) + .05, w = 8.6 / (1.25 + r), R = Math.max(1.0 + 4.9 * Math.pow((kind[i][3] * 7.31) % 1, .78), .62 * z), inn = clamp((r - R) * 2.2, -5, 5); o[0] = -w * ry / .74 - rx / r * inn / .74; o[1] = w * rx / 1.12 - ry / r * inn / 1.12; o[2] = 2.1 * Math.sin(t * .9 + kind[i][3] * 6.28 + r * .7) + .9; o[3] = w * w;
  o[0] += 1.9 * Math.sin(y * .9 + t * 2.1 + z * .7); o[1] += 1.6 * Math.sin(x * .8 - t * 1.7 + z * .5); o[2] += 1.5 * Math.sin(x * .6 + y * .7 + t * 2.6); return o; }
var passAt = [], order = [], nextSlot = 0;
function plan() { // when the owl goes by, the column under him is due
  slots = []; for (var c = 0; c < COLS; c++) { var x = X0 + (c + .5) * WIDE * 1.012, t = 1.12, k; if (film) { for (k = 1.0; k < 2.6; k += .01) { var p = owlPath(k); if (p[0] * DIST / (DIST - p[2]) >= x - .3) break; } t = k; } else t = 1.1 + (x - X0) * .115; if (x > XL) t = Math.max(t, 2.34 + (x - XL) * .10); passAt[c] = t;
    for (var b = 0; b < 2; b++) for (var j = 0; j < LAYERS; j++) { var due = t + .06 + b * .20 + j * .029 + (rnd() - .5) * .05; var f = (b * LAYERS + j) / (2 * LAYERS); due = Math.min(due, Math.abs(x - XL) < 2.6 ? 2.20 + f * .34 : 2.42 + f * .40); slots.push({ c: c, b: b, j: j, x: x, y: (b ? BAR - THICK : BAR - THICK - GAP - THICK) + (j + 1) / LAYERS * THICK, due: due, trip: .46 + rnd() * .42 }); } }
  slots.sort(function (a, b) { return (a.due - a.trip) - (b.due - b.trip); }); nextSlot = 0; }
function barX(c) { return X0 + (c + .5) * WIDE * 1.012; }
function begin() { seed = 20261229; setup(); if (SETTLED) { mode.fill(2); filled.fill(LAYERS); return; } for (var i = 0; i < N; i++) mode[i] = 0; filled.fill(0); plan(); for (var k = 0; k < 90; k++) step(1 / 60, -9, k / 60); }
function step(dt, s, t) {
  var i, a, k, o = v3, hero_ = film && s > .9 && s < LAND + .4 ? owlPath(Math.max(s, film.frames[0].t)) : null, beat = hero_ ? Math.max(0, Math.sin((s + .03 - .80) / .52 * 6.283)) : 0, hv = null; if (hero_) { var h2 = owlPath(Math.max(s, film.frames[0].t) + .02); hv = [(h2[0] - hero_[0]) / .02, (h2[1] - hero_[1]) / .02, (h2[2] - hero_[2]) / .02]; }
  while (film && nextSlot < slots.length && s >= slots[nextSlot].due - slots[nextSlot].trip) { var sl = slots[nextSlot++], best = -1, bd = 1e9; for (i = 0; i < N; i++) { if (mode[i] !== 0) continue; a = i * 3; var dx = pos[a] - sl.x, dy = pos[a + 1] - sl.y - 1.2, dz = pos[a + 2] - 1.8, d = dx * dx + dy * dy * .8 + dz * dz * .5; if (d < bd) { bd = d; best = i; } } if (best < 0) { filled[sl.c * 2 + sl.b]++; continue; } mode[best] = 1; slotOf[best] = nextSlot - 1; t0of[best] = s; for (k = 0; k < 4; k++) q0[best][k] = rot[best][k]; }
  for (i = 0; i < N; i++) {
    a = i * 3; if (mode[i] === 2) continue; var px = pos[a], py = pos[a + 1], pz = pos[a + 2], q = rot[i];
    if (mode[i] === 1) { // called home: the smoothest path that arrives on time, a little too fast, like a card slapped down
      var g = slots[slotOf[i]], tau = g.due - s, tot = g.due - t0of[i]; if (tau <= dt * .75) { mode[i] = 2; filled[g.c * 2 + g.b]++; continue; } var tx = g.x, ty = g.y + .02, tz = 0, fx = 0, fy = -1.4, fz = -4.2, t2 = tau * tau; for (k = 0; k < 3; k++) { var pf = k === 0 ? tx : k === 1 ? ty : tz, vf = k === 0 ? fx : k === 1 ? fy : fz, p0 = pos[a + k], v0 = vel[a + k], ac = 6 * (pf - p0) / t2 - (4 * v0 + 2 * vf) / tau; vel[a + k] += ac * dt; pos[a + k] += vel[a + k] * dt; } var e = 1 - tau / tot; kind[i][2] = mix(size[i], 1, ease(e * 1.15)); qslerp(q0[i], FLAT, ease(Math.pow(e, .85)), rot[i]); var fl = 1 - ease(e * 1.05); bend[i * 4] *= 1 - 6 * dt; bend[i * 4 + 2] *= 1 - 6 * dt; bend[i * 4 + 3] = fl * .9; continue; }
    var after = s > LAND ? clamp((s - LAND) / .7, 0, 1) : 0; wind(px, py, pz, t, i, o); var wx = o[0], wy = o[1], wz = o[2], still_ = go(s, 1.5, 3.2); wx *= 1 - .86 * still_; wy = wy * (1 - .86 * still_) - 2.4 * still_; wz *= 1 - .8 * still_;
    if (hero_) { var ox = px - hero_[0], oy = py - hero_[1], oz = pz - hero_[2], od = Math.hypot(ox, oy, oz) + .2, push = Math.exp(-od * .34) * (15 + 22 * beat); wx += ox / od * push + hv[0] * .35 * Math.exp(-od * .5); wy += oy / od * push * .9; wz += oz / od * push * .8; }
    if (hero_ && pz > hero_[2] - .4) { var kz = (DIST - hero_[2]) / (DIST - pz), sx = px * kz - hero_[0], sy = py * kz - hero_[1], sd = Math.hypot(sx, sy) + .05, wide = 1.5 + 1.3 * kz * kind[i][2]; if (sd < wide) { var gone = 20 * (1 - sd / wide) + 5; wx += sx / sd * gone; wy += sy / sd * gone; } }
    if (s > 1.75) { var lv = go(s, 1.75, 2.35), ax_ = px - (hero_ ? hero_[0] * .55 : 1.6), ay_ = py + .3, lr = Math.hypot(ax_, ay_) + .2, kv = Math.min(1, 7 * lv * dt); vel[a] += (ax_ / lr * 17 - vel[a]) * kv; vel[a + 1] += (ay_ / lr * 14 - 1.5 - vel[a + 1]) * kv; vel[a + 2] += (-1 - vel[a + 2]) * kv; }
    if (gust.t > 0) { var gx = px - gust.x, gy = py - gust.y, gz = pz - gust.z, gd = Math.hypot(gx, gy, gz) + .3, gp = gust.t * 26 * Math.exp(-gd * .35); wx += gx / gd * gp; wy += gy / gd * gp + gust.t * 4; wz += gz / gd * gp; }
    var pull = o[3] * (1 - still_) * (1 - still_); vel[a] -= pull * (px - .2) * dt; vel[a + 1] -= pull * (py + .1) * dt; var rx = wx - vel[a], ry = wy - vel[a + 1], rz = wz - vel[a + 2], n = qrot(q, 0, 0, 1, [0, 0, 0]), face = rx * n[0] + ry * n[1] + rz * n[2], drag = 1.5; vel[a] += (rx * drag + n[0] * face * 2.4) * dt; vel[a + 1] += (ry * drag + n[1] * face * 2.4 - .9) * dt; vel[a + 2] += (rz * drag + n[2] * face * 2.4) * dt; pos[a] += vel[a] * dt; pos[a + 1] += vel[a + 1] * dt; pos[a + 2] += vel[a + 2] * dt;
    // the flat of the sheet wants to face the wind, and overshoots
    var rl = Math.hypot(rx, ry, rz) + .01, cx = (n[1] * rz - n[2] * ry) / rl, cy = (n[2] * rx - n[0] * rz) / rl, cz = (n[0] * ry - n[1] * rx) / rl, sg = face < 0 ? -1 : 1, tq = Math.min(rl, 9) * 2.1 * sg; spin[a] += (cx * tq + 4 * Math.sin(t * 3.1 + kind[i][3] * 50)) * dt; spin[a + 1] += (cy * tq + 4 * Math.sin(t * 2.7 + kind[i][3] * 90)) * dt; spin[a + 2] += (cz * tq + 3 * Math.sin(t * 2.3 + kind[i][3] * 70)) * dt; var dm = Math.exp(-(.9 + 1.1 * still_) * dt); spin[a] *= dm; spin[a + 1] *= dm; spin[a + 2] *= dm;
    var h = dt * .5; qq[0] = spin[a] * h; qq[1] = spin[a + 1] * h; qq[2] = spin[a + 2] * h; qq[3] = 1; qmul(qnorm(qq), q, q); qnorm(q);
    var kb = clamp(face * .16, -1.15, 1.15); bend[i * 4] += (kb - bend[i * 4]) * Math.min(1, 7 * dt); bend[i * 4 + 1] = kind[i][3] * 6.28 + Math.sin(t * .8 + kind[i][3] * 20) * .5; bend[i * 4 + 2] = .22 * Math.sin(t * 2.2 + kind[i][3] * 31) * (1 - .6 * still_); bend[i * 4 + 3] = clamp(rl * .13, .12, 1);
    if (pos[a + 2] < WALL + .75) { pos[a + 2] = WALL + .75; if (vel[a + 2] < 0) vel[a + 2] *= -.3; }
    var out = pos[a + 2] > DIST - 1.3 || Math.abs(pos[a]) > 13 || Math.abs(pos[a + 1]) > 8.5; if (out) { if (s < 1.25) enter(i, false); else { mode[i] = 2; } }
    if (s > LAND + .2 && pos[a + 1] < -4.6) mode[i] = 2;
  }
}
var gust = { t: 0, x: 0, y: 0, z: 0 };

/* ---------- looking at the visitor ---------- */
var pointer = { x: 0, y: 0, seen: 0, moved: -99 }, gaze = { y: -18, p: 6, vy: 0, vp: 0, ty: -18, tp: 6 }, cell = { a: 27, b: 27, k: 0 }, blinkAt = 5.2, blinkK = 0;
addEventListener('pointermove', function (e) { var b = canvas.getBoundingClientRect(); pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top; pointer.seen = 1; pointer.moved = clock; dirty = 2; }, { passive: true });
function lookAt(px, py) { // from a place on the glass to a turn of the head
  var z = 3.4, w = DIST - z, x = (px - view.cx) * w / (view.U * DIST), y = (view.cy - py) * w / (view.U * DIST), hx = XL, hy = BAR + 2.105, hz = .36, dx = x - hx, dy = y - hy, dz = z - hz; gaze.ty = clamp(Math.atan2(dx, dz) * 57.3, SMALL ? -48 : -68, SMALL ? 22 : 32); gaze.tp = clamp(-Math.atan2(dy, Math.hypot(dx, dz)) * 57.3, -18, 30); }
function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
function mul3(a, b) { var o = [], i, j; for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o; }
function tr3(a) { return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]; }
var viewTurn = null;
function headTurn(yaw, pitch) { return mul3(rotY(yaw / 57.29578), rotX(pitch / 57.29578)); } // browser space, facing the visitor at 0
function warpFor(k) { // from where the head should look now, back to the picture that was filmed at step k
  var j = Math.floor(k / 11), i = k % 11, A = headTurn(gaze.y, gaze.p), B = headTurn(perch.yaw[i], perch.pitch[j]), M = mul3(B, tr3(A)); if (!viewTurn) { var at = perch.at, f = [at[0], at[1], at[2] - DIST], n = Math.hypot(f[0], f[1], f[2]); f = f.map(function (v) { return v / n; }); var r = [-f[2], 0, f[0]], m = Math.hypot(r[0], r[2]); r = [r[0] / m, 0, r[2] / m]; var u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; viewTurn = [r[0], r[1], r[2], u[0], u[1], u[2], -f[0], -f[1], -f[2]]; } M = mul3(mul3(viewTurn, M), tr3(viewTurn)); return new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]); }
function chooseHead(dt) {
  var fy = (gaze.y - perch.yaw[0]) / 10, fp = (gaze.p - perch.pitch[0]) / 12, i = clamp(Math.round(fy), 0, 10), j = clamp(Math.round(fp), 0, 4), k = j * 11 + i; wantHead(j, i); [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 2], [0, -2]].forEach(function (d) { if (headLine.length < 5) wantHead(j + d[0], i + d[1]); });
  if (!headTex[k]) { var bd = 1e9; for (var q in headTex) { var e = Math.abs(q % 11 - fy) + Math.abs(Math.floor(q / 11) - fp) * 1.2; if (e < bd) { bd = e; k = +q; } } }
  used[k] = used[cell.a] = ++uses; if (k !== cell.a && headTex[k]) { var cy = cell.a % 11, cp = Math.floor(cell.a / 11), far = Math.max(Math.abs(cy - fy), Math.abs(cp - fp)); if (far > .58) { cell.b = cell.a; cell.a = k; cell.k = 1; } } cell.k = Math.max(0, cell.k - dt / .10); }

/* ---------- a picture ---------- */
var START = SETTLED ? 8 : -.75, dirty = 3, clock = 0, story = START, lastNow = 0, barsDirty = true, landedAt = 0;
function use(p, light) { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uP, false, P); gl.uniformMatrix4fv(p.u.uS, false, S); if (p.u.uT) gl.uniform1f(p.u.uT, clock % 100); if (p.u.uWave) gl.uniform4f(p.u.uWave, story - LAND, XL, .135, 0); if (p.u.uLightView) gl.uniform1i(p.u.uLightView, light ? 1 : 0); }
function bind(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); if (loc) gl.uniform1i(loc, unit); }
function waveAt(x, q) { q -= Math.abs(x - XL) / 10.5; if (q <= 0) return 0; return -.135 * Math.exp(-3.1 * q) * Math.sin(15 * q) * Math.exp(-Math.abs(x - XL) * .16) * (1 - Math.exp(-q * 30)); }
function owlNow() { // which picture of the owl, and where
  var end = story >= END; if (end && perch && bodyTex && headTex[27]) { perched = true; return { at: perch.at, span: perch.span, box: [0, 0, 1, 1], tex: bodyTex, live: true, bias: 1.15 }; }
  if (!film) return null; if (story < film.frames[0].t - .001) return null; var i = filmAt(story), k; for (k = i; k < i + 9; k++) want(k); for (k = i; k >= 0 && !frames[k] && k !== shown; k--); if (k >= 0 && k !== shown && frames[k]) { put(picTex, frames[k], true); delete frames[k]; for (var q in frames) if (+q < k) { if (frames[q].pic.close) frames[q].pic.close(); delete frames[q]; } shown = k; } if (shown < 0) return null; var f = film.frames[shown], now = owlPath(story); return { at: story < LAND ? now : f.p, span: f.span, box: f.box, tex: picTex, live: false, bias: story > 2.62 ? 1.15 : .2 }; }
function drawOwl(o, light) { use(pOwl, light); var u = pOwl.u; gl.uniform3fv(u.uAt, o.at); gl.uniform4fv(u.uBox, o.box); gl.uniform2f(u.uSpan, o.span, .5 + (BAR - o.at[1]) / o.span); gl.uniform2f(u.uNudge, story > LAND && story < 7.9 ? waveAt(XL, story - LAND) : 0, light ? 0 : o.bias); gl.uniform1f(u.uBreath, o.live && !calm ? .0065 * Math.sin((clock) * 2.1) : 0); bind(0, o.tex, u.uPic); bind(5, soft.z, u.uDepth); var a = o.live && headTex[cell.a], b = o.live && headTex[cell.b];
  bind(1, a ? a[0] : blank, u.uHeadA); bind(2, a ? a[1] : blank, u.uShutA); bind(3, b ? b[0] : blank, u.uHeadB); bind(4, b ? b[1] : blank, u.uShutB); if (o.live) { gl.uniform4f(u.uHead, .5, .5 + .35 / perch.span + .004, 1.045 / perch.span, 0); gl.uniform4fv(u.uHeadBox, perch.box); gl.uniformMatrix3fv(u.uTurnA, false, warpFor(cell.a)); gl.uniformMatrix3fv(u.uTurnB, false, warpFor(cell.b)); } gl.uniform4f(u.uBlend, cell.k > 0 && b ? ease(cell.k) : 0, blinkK, a ? 1 : 0, 0); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
function render() {
  var i, k, n = 0, m = 0, anyNear = false, owl = owlNow(), split = 2.7; if (owl && story < 2.4) split = Math.max(split, owl.at[2] + .25);
  for (i = 0; i < N; i++) { if (mode[i] === 2) continue; k = n * 15; inst[k] = pos[i * 3]; inst[k + 1] = pos[i * 3 + 1]; inst[k + 2] = pos[i * 3 + 2]; inst[k + 3] = rot[i][0]; inst[k + 4] = rot[i][1]; inst[k + 5] = rot[i][2]; inst[k + 6] = rot[i][3]; for (var j = 0; j < 4; j++) { inst[k + 7 + j] = bend[i * 4 + j]; inst[k + 11 + j] = kind[i][j]; } if (inst[k + 2] > split - 1.4) anyNear = true; n++; }
  if (query.has('empty')) { n = 0; owl = null; anyNear = false; }
  if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.subarray(0, n * 15)); }
  for (var c = 0; c < COLS; c++) for (var b = 0; b < 2; b++) { k = m * 8; barInst[k] = barX(c) + (c * 7 % 3 - 1) * .006; barInst[k + 1] = b ? BAR - THICK : BAR - THICK - GAP - THICK; barInst[k + 2] = (c * 5 % 4 - 1.5) * .012; barInst[k + 3] = WIDE / 2; barInst[k + 4] = filled[c * 2 + b] / LAYERS * THICK; barInst[k + 5] = b; barInst[k + 6] = (c * 3 + b * 5) % 8 / 8 + .01; barInst[k + 7] = 0; m++; }
  if (query.has('empty')) m = 0; gl.bindBuffer(gl.ARRAY_BUFFER, barBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, barInst); lens();
  // 1. what the lamp sees
  gl.bindFramebuffer(gl.FRAMEBUFFER, soft.fb); gl.viewport(0, 0, soft.w, soft.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.CULL_FACE); for (i = 0; i < 6; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
  if (n) { use(pCast, true); gl.bindVertexArray(sheetVAO); gl.drawElementsInstanced(gl.TRIANGLES, sheetCount, gl.UNSIGNED_SHORT, 0, n); } use(pBarCast, true); gl.bindVertexArray(barVAO); gl.drawElementsInstanced(gl.TRIANGLES, barCount, gl.UNSIGNED_SHORT, 0, m);
  if (owl) { var keep = soft.z; soft.z = blankDepth; drawOwl(owl, true); soft.z = keep; }
  gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, soft.tex); gl.generateMipmap(gl.TEXTURE_2D);
  // 2. the scene
  gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ms); gl.viewport(0, 0, rt.w, rt.h); gl.clearColor(.2, .03, .003, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); use(pWall); var u = pWall.u, s = view.U * DIST / (DIST - WALL); gl.uniform4f(u.uMap, view.cx, view.cy, s, 0); gl.uniform2f(u.uPage, view.W, view.H); gl.uniform2f(u.uPress, 1, ease((story - LAND - .02) / .16)); var wide = view.W / view.U; gl.uniform4f(u.uGlow, (view.W * .40 - view.cx) / view.U * 1.2, 1.0, mix(.86, 1.0, go(story, 0, .8)), 0); bind(0, soft.tex, u.uSoft); bind(1, feltTex, u.uFelt); bind(2, wordsTex, u.uWords); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  use(pBar); bind(0, pagesTex, pBar.u.uPages); bind(5, soft.z, pBar.u.uDepth); var fy = owl ? owl.at[1] - (BAR + 2.105 - .35) : 9; gl.uniform4f(pBar.u.uFoot, XL, 0, 0, owl && story > 2.3 ? clamp(1 - fy * 1.1, 0, 1) : 0); gl.bindVertexArray(barVAO); gl.drawElementsInstanced(gl.TRIANGLES, barCount, gl.UNSIGNED_SHORT, 0, m);
  if (n) { use(pSheet); gl.uniform1i(pSheet.u.uNear, 0); gl.uniform1f(pSheet.u.uSplit, split); bind(0, pagesTex, pSheet.u.uPages); bind(5, soft.z, pSheet.u.uDepth); gl.bindVertexArray(sheetVAO); gl.drawElementsInstanced(gl.TRIANGLES, sheetCount, gl.UNSIGNED_SHORT, 0, n); }
  if (owl) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); drawOwl(owl, false); gl.depthMask(true); gl.disable(gl.BLEND); }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rt.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rt.fb); gl.blitFramebuffer(0, 0, rt.w, rt.h, 0, 0, rt.w, rt.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  // 3. what is too close to be sharp
  if (anyNear) { gl.bindFramebuffer(gl.FRAMEBUFFER, near.fb); gl.viewport(0, 0, near.w, near.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); use(pSheet); gl.uniform1i(pSheet.u.uNear, 1); gl.uniform1f(pSheet.u.uSplit, split); bind(0, pagesTex, pSheet.u.uPages); bind(5, soft.z, pSheet.u.uDepth); gl.bindVertexArray(sheetVAO); gl.drawElementsInstanced(gl.TRIANGLES, sheetCount, gl.UNSIGNED_SHORT, 0, n); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, blurOut.fb); gl.useProgram(pBlur.p); bind(0, near.tex, pBlur.u.uPic); bind(1, near.z, pBlur.u.uZ); gl.uniform2f(pBlur.u.uPx, 1 / near.w, 1 / near.h); gl.uniform1f(pBlur.u.uAmt, 62); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  // 4. onto the glass
  gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, rt.w, rt.h); gl.useProgram(pFinal.p); bind(0, rt.tex, pFinal.u.uMain); bind(1, blurOut.tex, pFinal.u.uNearPic); gl.uniform1f(pFinal.u.uHas, anyNear ? 1 : 0); gl.uniform2f(pFinal.u.uPx, 1 / near.w, 1 / near.h); gl.uniform1f(pFinal.u.uT, clock); gl.uniform1f(pFinal.u.uIn, 1); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST);
}
var blankDepth = texture({}); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);

/* ---------- time ---------- */
var HOLD = .82, waited = 0, slow = 0, count = 0, seen = true, acc = 0;
function ready() { return film && (frames[0] || shown >= 0) && (frames[3] || shown >= 0); }
function advance(dt) {
  clock += dt; var before = story, go_ = dt * SPEED; if (story < HOLD && story + go_ >= HOLD && !ready()) { story = HOLD - .0001; waited += dt; if (waited > 9 && !film) { still(); } } else story += go_; acc += dt * SPEED; var h = 1 / 120; if (acc > .12) acc = .12; var s = story - acc; while (acc >= h) { acc -= h; s += h; if (story < 7.5 || gust.t > 0) step(h, story >= HOLD - .001 && !ready() ? HOLD - .01 : s, clock); }
  gust.t = Math.max(0, gust.t - dt * 3);
  if (before < LAND && story >= LAND) { root.classList.add('landed'); landedAt = clock; } if (before < END && story >= END) root.classList.add('opened');
  if (perched && perch && !calm) { var idle = clock - pointer.moved > 6; if (pointer.seen && !idle) lookAt(pointer.x, pointer.y); else { var w = clock * .23; gaze.ty = -18 + 16 * Math.sin(w * 2.1) * (Math.sin(w * .9) > 0 ? 1 : .2); gaze.tp = 6 + 4 * Math.sin(w * 1.3); } if (scrollY > 40) gaze.tp = Math.max(gaze.tp, clamp(8 + scrollY / view.H * 40, 0, 30)); var st = 46, dm = 12.5; gaze.vy += ((gaze.ty - gaze.y) * st - gaze.vy * dm) * dt; gaze.vp += ((gaze.tp - gaze.p) * st - gaze.vp * dm) * dt; gaze.y += gaze.vy * dt; gaze.p += gaze.vp * dt; chooseHead(dt); var bt = clock - landedAt - blinkAt; blinkK = 0; if (bt > 0) { blinkK = bt < .05 ? bt / .05 : bt < .11 ? 1 : bt < .19 ? 1 - (bt - .11) / .08 : 0; if (bt > .19) blinkAt = clock - landedAt + (Math.random() < .2 ? .16 : 2.4 + Math.random() * 3.6); } }
  var par = calm ? 0 : go(story, 3.1, 4.4), tx = pointer.seen ? (pointer.x / view.W - .5) * .20 * par : 0, ty = pointer.seen ? -(pointer.y / view.H - .5) * .10 * par : 0, kk = 1 - Math.exp(-dt * 3); eye.x += (tx - eye.x) * kk; eye.y += (ty - eye.y) * kk; eye.z = -.55 * (1 - go(story, .2, 3.3)); if (story > 1.1 && story < 1.75 && !calm) { var sh = .035 * Math.sin(Math.PI * (story - 1.1) / .65); eye.x += Math.sin(clock * 71) * sh * .3; eye.y += Math.sin(clock * 83) * sh * .3; }
}
function tick(now) {
  requestAnimationFrame(tick); var dt = Math.min(.05, (now - lastNow) / 1000 || .016); lastNow = now; if (!seen || document.hidden) return; if (FREEZE !== null && !REST) return;
  var quiet = story > 7.5 && clock - pointer.moved > .8 && cell.k === 0 && blinkK === 0; count++; if (quiet && count % 2) { hold += dt; return; } dt = Math.min(.05, dt + hold); hold = 0;
  if (story > .1 && story < 6) { slow = slow * .92 + dt * .08; if (count > 24 && !steady) pace(); }   // before drawing: a canvas that changes size is wiped, and must be filled again in the same frame
  advance(dt); render();
}
var hold = 0, trial = null, steady = false;
/* Too slow? Try a smaller picture. If that does not help, the device itself is keeping the pace (a phone saving its battery runs at half speed), so it gets the full picture back. */
function pace() {
  if (trial) { var was = trial; trial = null; count = 0; if (slow > was.slow * .86) { quality = was.quality; samples = was.samples; steady = true; rt.again = true; layout(); } return; }
  if (slow > .0245 && quality > .5) { trial = { slow: slow, quality: quality, samples: samples }; quality = quality > .8 ? .72 : .5; if (quality <= .5) samples = 2; count = 0; rt.again = true; layout(); }
}
function open_() {
  T.marks.font = Math.round(performance.now()); drawPages(); T.marks.pages = Math.round(performance.now()); layout(); begin(); T.marks.open = Math.round(performance.now()); if (window.ResizeObserver) new ResizeObserver(function () { layout(); if (FREEZE !== null && !REST) draw(); else if (count > 0) { dirty = 3; render(); } }).observe(canvas); if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(hero);
  top_(); root.classList.add('live'); if (SETTLED) root.classList.add('landed', 'opened');
  if (FREEZE !== null && !REST) { var at = FREEZE; (function wait() { if (!film || (at >= END - .2 && (!perch || !bodyTex || !headTex[27]))) return setTimeout(wait, 40); plan(); var i = clamp(filmAt(at), 0, film.frames.length - 1); want(i); (function w2() { if (at < END && at >= film.frames[0].t && !frames[i] && shown !== i) return setTimeout(w2, 30); var s = START; while (s < at) { s += 1 / 120; step(1 / 120, s, s - START + 1.5); } story = at; clock = at - START + 1.5; eye.z = -.55 * (1 - go(story, .2, 3.3)); if (at >= LAND) root.classList.add('landed'); if (at >= END) root.classList.add('opened'); if (query.has('gy')) { gaze.y = parseFloat(query.get('gy')); gaze.p = parseFloat(query.get('gp') || '6'); wantHead(clamp(Math.round((gaze.p + 18) / 12), 0, 4), clamp(Math.round((gaze.y + 68) / 10), 0, 10)); setTimeout(function () { chooseHead(1); cell.k = 0; draw(); T.done = true; }, 700); return; } draw(); T.done = true; })(); })(); return; }
  requestAnimationFrame(tick);
}
function draw() { layout(); render(); render(); }
T.story = function () { return { story: story, clock: clock, quality: quality, slow: slow, film: !!film, perch: !!perch, perched: perched, heads: Object.keys(headTex).length, live: Array.prototype.filter.call(mode, function (m) { return m !== 2; }).length }; };
T.gust = function (x, y, z) { gust.t = 1; gust.x = x; gust.y = y; gust.z = z; };
var font = document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('500 80px Switzer'), document.fonts.load('400 16px Switzer'), document.fonts.load('700 16px Switzer')]), new Promise(function (r) { setTimeout(r, 1500); })]) : Promise.resolve();
Promise.all([made, font]).then(function () { T.marks.made = Math.round(performance.now()); try { programs.forEach(finish); } catch (err) { console.error(err); still(); return; } open_(); });
canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); still(); });
})();
