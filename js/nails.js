/* Motor de uñas: dibuja cada uña con luz real (WebGL) y la copia a canvas normales.
   Sin librerías. Si el equipo no tiene WebGL, dibuja una versión plana. */
window.Nails = (() => {
  const SHAPES = ['oval', 'almendra', 'cuadrada', 'bailarina', 'stiletto'];
  const FINISHES = ['brillante', 'mate', 'gato', 'cromo', 'glitter'];
  const EXTRAS = ['nada', 'cristales', 'dorado', 'brillos', 'luna'];
  const ARTS = ['liso', 'francesa', 'difuminado', 'aura', 'marmol', 'flores', 'talavera', 'perlas', 'corazones', 'puntos', 'leopardo', 'ondas', 'estrellas'];
  const PAD = 0.42;

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `
precision highp float;
uniform vec2 R,li,grd; uniform float L,S,F,A,X,sd,rot,shk,B,soft,gain; uniform vec3 c1,c2,amb,spc;
const float P=${PAD};
float T0(float t){return B>0.?max(.9,L-B*.74):t;}
float cap(float w,float y,float r){float t=clamp((y-(L-r))/r,0.,1.);return w-r+r*sqrt(1.-t*t);}
float hw(float y){
  if(y<=0.||y>=L)return -1.;
  float b=clamp(y/(B>0.?.8:1.05),0.,1.);
  float w=pow(1.-pow(1.-b,2.3),.5)*mix(.93,1.,smoothstep(.6,2.2,y));
  if(S<.5){float T=B>0.?min(L*.6,max(1.15,L-B*.7)):1.6,u=clamp((y-L+T)/T,0.,1.);return w*pow(1.-pow(u,2.2),.5);}
  if(S<1.5){float T=T0(min(L*.66,3.6)),u=clamp((y-L+T)/T,0.,1.);return w*pow(1.-pow(u,1.75),.72);}
  if(S<2.5)return cap(w*mix(1.,.95,y/L),y,.2);
  if(S<3.5){float T=T0(min(L*.7,4.2)),u=clamp((y-L+T)/T,0.,1.);return cap(w*mix(1.,.5,pow(u,1.25)),y,.13);}
  float T=T0(min(L*.74,4.8)),u=clamp((y-L+T)/T,0.,1.);return w*pow(1.-pow(u,1.35),.9);
}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float box(vec2 p,vec2 c,vec2 s,float e){vec2 d=abs(p-c)-s;return (1.-smoothstep(-e,e,d.x))*(1.-smoothstep(-e,e,d.y));}
vec3 flower(vec3 col,vec2 p,vec2 c,float r,float a0,vec3 pet,float px){
  vec2 d=p-c;float a=atan(d.y,d.x)+a0,l=length(d);
  float pc=abs(cos(a*2.5));float e=r*(.5+.5*pow(pc,.6))*(1.-.17*smoothstep(.95,1.,pc));
  float m=1.-smoothstep(e-px,e+px,l);
  vec3 q=mix(pet*.8,pet,smoothstep(r*.15,r*.75,l));
  q*=1.-.2*(1.-smoothstep(0.,.18,abs(cos(a*2.5))))*step(r*.2,l);
  col=mix(col,col*.72,(1.-smoothstep(e,e+.12,length(d+vec2(-.03,.05))))*(1.-m)*.6);
  col=mix(col,q,m);
  return mix(col,vec3(.93,.66,.12),1.-smoothstep(r*.22-px,r*.22+px,l));
}
void main(){
  vec2 g=gl_FragCoord.xy/R, unit=vec2(2.*(1.+P),L+2.*P);
  vec2 p=vec2((g.x-.5)*unit.x,g.y*unit.y-P);
  float px=unit.x/R.x;
  float cov=0.;
  for(int i=0;i<4;i++)for(int j=0;j<4;j++){
    vec2 o=p+(vec2(float(i),float(j))/4.-.375)*px*(1.+soft);cov+=step(abs(o.x),hw(o.y));}
  cov/=16.;
  float cr=cos(rot),sr=sin(rot);
  vec2 off=vec2(cr*.1+sr*-.17,-sr*.1+cr*-.17);
  float sh=0.;
  for(int i=0;i<16;i++){float f=float(i),a=f*2.39996,r=sqrt((f+.5)/16.)*.2;
    vec2 o=p-off+vec2(cos(a),sin(a))*r;sh+=step(abs(o.x),hw(o.y));}
  sh=sh/16.*shk;
  if(B>0.)sh*=1.-smoothstep(B*.55,B*1.02,p.y); // en la mano, la sombra solo cae sobre el dedo
  vec3 shc=B>0.?vec3(.16,.05,.04):c1*.12;
  if(cov<=0.){gl_FragColor=vec4(shc*sh,sh);return;}
  float y=clamp(p.y,.004,L-.004),w=max(hw(y),.02),q=clamp(p.x/w,-1.,1.);
  float dw=clamp((hw(min(y+.02,L-.002))-hw(max(y-.02,.002)))/.04,-6.,6.);
  float d=(w-abs(p.x))/sqrt(1.+dw*dw);
  vec2 n=vec2(q*.84,(y/L-.4)*.46);
  float k=1.-smoothstep(0.,.17,d);
  n+=k*.42*normalize(vec2(q,-dw)+1e-4);

  // --- color y diseño ---
  vec3 nude=vec3(.93,.71,.66),col=c1;float gem=0.,plain=1.;
  float shape=1.;
  if(A>.5&&A<1.5){float e=L-(.95+.16*L*.5)-.5*q*q+.1;float m=smoothstep(e-px,e+px,y);col=mix(nude,c1,m);plain=m;}
  else if(A>1.5&&A<2.5){float m=smoothstep(L*.22,L*.86,y+.12*q*q);col=mix(nude,c1,m);plain=m;}
  else if(A>2.5&&A<3.5){vec2 e=(p-vec2(0.,L*.47))/vec2(.86,max(1.,L*.31));float m=exp(-dot(e,e)*1.9);col=mix(c1,c2,m);}
  else if(A>3.5&&A<4.5){vec2 m=p*.75+sd*3.7;float f=fbm(m*1.1+2.4*vec2(fbm(m+1.7),fbm(m+8.3)));
    float v=abs(f-.5);float vein=1.-smoothstep(.0,.035,v);col=mix(c1,mix(c1,c2,.55),smoothstep(.46,.72,f));col=mix(col,c2,vein*.9);}
  else if(A>4.5&&A<5.5){float s=mod(sd,3.);
    col=flower(col,p,vec2(.38-.5*s*.5,L*.72),.42,sd,c2,px);
    col=flower(col,p,vec2(-.42+.3*s*.5,L*.45),.5,sd*2.,c2,px);
    col=flower(col,p,vec2(.5-.2*s,L*.22),.36,sd*3.,c2,px);
    for(int i=0;i<5;i++){float f=float(i);vec2 c=vec2((h1(vec2(f,sd+1.))-.5)*1.3,L*(.14+.17*f));
      if(length(c-vec2(.38-.25*s,L*.72))>.6&&length(c-vec2(-.42+.15*s,L*.45))>.66&&length(c-vec2(.5-.2*s,L*.22))>.52)
      col=mix(col,c2,1.-smoothstep(.065-px,.065+px,length(p-c)));}}
  else if(A>5.5&&A<6.5){vec3 wt=vec3(.97,.96,.93);col=wt;
    vec2 t=vec2(p.x,y-L*.5)/1.02;vec2 c=fract(t+.5)-.5;float r=length(c),a=atan(c.y,c.x);
    float e=px/1.02*1.2;
    float pt=.40*pow(abs(cos(a*2.)),.7);
    float m=1.-smoothstep(pt-e,pt+e,r);
    float inn=.27*pow(abs(cos(a*2.)),1.1);
    col=mix(col,c1,m);col=mix(col,wt,(1.-smoothstep(inn-e,inn+e,r))*.92);
    col=mix(col,vec3(.95,.68,.14),1.-smoothstep(.085-e,.085+e,r));
    vec2 k2=abs(c)-.5;float rc=length(k2);
    col=mix(col,c1,(1.-smoothstep(.2-e,.2+e,rc)));col=mix(col,wt,1.-smoothstep(.135-e,.135+e,rc));
    col=mix(col,vec3(.95,.68,.14),1.-smoothstep(.07-e,.07+e,rc));
    float dg=abs(abs(c.x)-abs(c.y));
    col=mix(col,c1,(1.-smoothstep(.016,.016+e,dg))*step(.1,r)*step(.25,rc));}
  else if(A>7.5&&A<8.5){for(int i=0;i<4;i++){float f=float(i);vec2 c=vec2((h1(vec2(f,sd))-.5)*.9,L*(.2+.22*f)+(h1(vec2(sd,f))-.5)*.3);float r=.36-.04*f;
      vec2 h=(p-c)/r;h.y=-h.y+.5;h.x=abs(h.x);float dh;
      if(h.y+h.x>1.)dh=length(h-vec2(.25,.75))-.3536;else dh=sqrt(min(dot(h-vec2(0,1),h-vec2(0,1)),dot(h-.5*max(h.x+h.y,0.),h-.5*max(h.x+h.y,0.))))*sign(h.x-h.y);
      col=mix(col,c2,1.-smoothstep(-px/r,px/r,dh));}}
  else if(A>8.5&&A<9.5){vec2 t=p/.62;t.x+=.5*mod(floor(t.y),2.);vec2 c=fract(t)-.5;col=mix(col,c2,1.-smoothstep(.2-px/.62,.2+px/.62,length(c)));}
  else if(A>9.5&&A<10.5){vec2 t=p*1.55+sd;vec2 i=floor(t),f=fract(t);float m=9.,m2=9.;vec2 rp;
      for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 g=vec2(float(a),float(b)),o2=vec2(h1(i+g),h1(i+g+7.3))*.8+.1;float dd=length(g+o2-f);if(dd<m){m2=m;m=dd;}else if(dd<m2)m2=dd;}
      float e=m2-m;float ring=smoothstep(.05,.11,e)*(1.-smoothstep(.2,.32,m+.06*ns(t*4.)));
      col=mix(col,mix(col,c2,.35),1.-smoothstep(.12,.2,m));col=mix(col,c2*.45,(1.-smoothstep(.04,.12,abs(m-.27+.05*ns(t*5.))))*.95);}
  else if(A>10.5&&A<11.5){float w=sin(p.y*1.7+sin(p.x*2.3+sd)*1.3+sd);float l=abs(w);col=mix(col,c2,1.-smoothstep(.16,.16+px*2.,l));col=mix(col,mix(c1,c2,.5),(1.-smoothstep(.06,.08,abs(w-.55)))*.8);}
  else if(A>11.5&&A<12.5){for(int i=0;i<6;i++){float f=float(i);vec2 c=vec2((h1(vec2(f,sd+3.))-.5)*1.2,L*(.12+.15*f));float r=.12+.14*h1(vec2(sd,f+9.));vec2 e=abs(p-c)/r;
      col=mix(col,c2,1.-smoothstep(.95,1.05,sqrt(e.x)+sqrt(e.y)));}
    for(int i=0;i<8;i++){float f=float(i);vec2 c=vec2((h1(vec2(f,sd+5.))-.5)*1.5,L*h1(vec2(f+2.,sd)));col=mix(col,c2,1.-smoothstep(.035,.035+px,length(p-c)));}}
  if(A>6.5&&A<7.5){for(int i=0;i<9;i++){float f=float(i);vec2 c;float r;
      if(i<7){float a=(f-3.)*.42;c=vec2(sin(a)*.74,.98-cos(a)*.62);r=i==3?.15:.115;}
      else{c=vec2(0.,f<7.5?.78:1.1);r=f<7.5?.125:.085;}
      vec2 e=(p-c)/r;float l=length(e);
      col*=1.-.4*(1.-smoothstep(.9,1.5,length((p-c-off*.3)/r)))*step(1.,l);
      if(l<1.){gem=1.;n=e*.93;col=vec3(1.,.97,.94);}}}

  float gold=0.;
  if(X>.5&&X<1.5){for(int i=0;i<3;i++){float f=float(i)-1.;vec2 c=vec2(f*.42,.62+abs(f)*-.08);float r=f==0.?.17:.12;vec2 e=(p-c)/r;float l=length(e);
      if(l<1.){gem=1.;n=e*.9;col=vec3(.97,.97,1.);}}}
  else if(X>1.5&&X<2.5){float e=1.-smoothstep(.05,.05+px*1.5,d);gold=max(gold,e);}
  else if(X>2.5&&X<3.5){float t=smoothstep(L*.6,L*.82,y+.25*q*q);vec2 gp=p*16.;vec2 id=floor(gp);float h=h1(id+sd*3.);
      float m=(1.-smoothstep(.25,.45,length(fract(gp)-.5)))*step(.35,h);col=mix(col,mix(vec3(1.,.93,.75),vec3(.85,.88,1.),h),m*t);plain=min(plain,1.-t*.6);}
  else if(X>3.5&&X<4.5){float lr=length(vec2(p.x*1.05,p.y+.15));col=mix(col,mix(col,vec3(1.),.22),1.-smoothstep(.6,.62,lr));gold=max(gold,(1.-smoothstep(.02,.045,abs(lr-.62)))*step(.04,p.y));}
  float nz=sqrt(max(.05,1.-dot(n,n)));
  vec3 N=normalize(vec3(cr*n.x+sr*n.y,-sr*n.x+cr*n.y,nz));
  vec2 r=2.*N.z*N.xy-li*vec2(.55,.4);
  if(B>0.)r=mix(r,2.*nz*n-li*vec2(.55,.4),.6); // en la mano: el reflejo sigue a la uña, así siempre se ve el brillo
  float diff=clamp(dot(N,normalize(vec3(-.45+li.x*.4,.6+li.y*.3,.8))),0.,1.);
  float s1=box(r,vec2(-.58,.2),vec2(.15,.5),B>0.?.07:.035)*gain;
  float s2=box(r,vec2(.86,.05),vec2(.06,.62),.05)*gain;
  if(gem<.5){float kk=1.-smoothstep(.02,.35,k);s1*=kk;s2*=kk;}
  float fr=pow(1.-N.z,4.);
  float lum=dot(col,vec3(.3,.59,.11));
  vec3 o=col*(.6+.48*diff);
  float gr=h1(floor(gl_FragCoord.xy/max(1.,R.x/170.)));
  if(gem>.5){
    vec3 ir=.5+.5*cos(6.28*(N.z*.9+vec3(0.,.33,.67)));
    o=col*(.66+.42*diff)+ir*.1+s1*.6+fr*.2;
  }else if(F<.5||F>3.5){
    if(F>3.5){vec2 gp=mat2(.8,.6,-.6,.8)*p*13.;vec2 id=floor(gp);float h=h1(id+sd),h2=h1(id+9.7);vec2 fp=fract(gp)-.5+(vec2(h2,h)-.5)*.5;
      vec2 tl=vec2(h,h2)*2.-1.;float sp=pow(clamp(1.-length(N.xy+tl*.75-vec2(-.2,.3)-li*.5),0.,1.),3.);
      float m=(1.-smoothstep(.3,.5,length(fp)));
      vec3 tint=mix(col,vec3(1.,.95,.86),.35+.4*h);
      o=mix(o,col*.75,.35*plain);o+=plain*m*tint*(sp*2.6+.16*h2);}
    o=mix(o,spc,s1*(.78-.1*lum));o=mix(o,spc,s2*.34);o+=fr*.22*(col+.25);
  }else if(F<1.5){
    o=col*(.72+.34*diff);float b=box(r,vec2(-.5,.25),vec2(.05,.35),.55);o=mix(o,vec3(1.),b*.2);o+=fr*.12;
    o+=(gr-.5)*.025;
  }else if(F<2.5){
    float l=q*.75+(y/L-.5)*1.15-clamp(li.x,-.35,.35)*.9-.02+.1*sin(y*1.2+sd);
    float b=exp(-l*l*13.),b2=exp(-l*l*2.2);
    vec3 br=mix(col,vec3(1.),.42);
    vec3 ce=col*.2+col*b2*.55+br*b*.85;
    ce+=(gr>.8?1.:0.)*br*(b*.5+b2*.16)*h1(gl_FragCoord.xy*.07+sd);
    o=mix(o,ce,plain);
    o=mix(o,spc,s1*.62);o=mix(o,spc,s2*.3);o+=fr*.2*col;
  }else{
    float v=r.y*.9+r.x*.35+.12*sin(r.x*5.+y*.5);
    float m=.28+.5*smoothstep(-.5,.1,v)-.42*smoothstep(.1,.3,v)+.5*smoothstep(.32,.75,v);
    m+=.45*smoothstep(.35,.0,abs(r.x+.6));m-=.25*smoothstep(.3,0.,abs(r.x-.35));
    vec3 ir=.5+.5*cos(6.28*(v*.55+r.x*.35+vec3(0.,.33,.67)));
    vec3 me=mix(col,vec3(1.),.3)*(m*1.15)+ir*.13*m;
    o=mix(o,me,plain);o=mix(o,spc,s1*.7);o+=fr*.35*(col+.3);
  }
  if(gold>0.){vec3 au=vec3(1.,.8,.42)*(.55+.6*smoothstep(-.3,.5,r.y+r.x*.4))+s1*.6;o=mix(o,au,gold);}
  o*=1.-.3*pow(abs(q),5.)*(1.-gem);
  if(B>0.){
    o*=1.+clamp(dot(grd,vec2(q,(y-B*.5)/max(B,1.)))*.6,-.22,.22);
    float sk=(1.-smoothstep(.0,.1,d))*(1.-smoothstep(.15,.6,y));o=mix(o,o*.75,sk*.6); // la cutícula tapa apenas la base
    float rim=1.-smoothstep(.0,.045,d);                       // grosor del producto en el contorno
    o=mix(o,o*.8,rim*.55*smoothstep(.2,.6,y));
    float fe=(1.-smoothstep(.0,.03,d))*smoothstep(L-.45,L-.12,y)*step(B*1.1,L); // borde libre: grosor del gel solo en la punta
    o=mix(o,mix(o,vec3(1.),.22)+.03,fe*.6*(1.-gem));
    o=mix(o,o*.9+.06*spc,(1.-smoothstep(.0,.5,y))*.35);     // en la base, el gel deja ver un poco la uña natural
    o+=(h1(gl_FragCoord.xy+sd)-.5)*.035;
  }
  o=clamp(o*amb,0.,1.);
  gl_FragColor=vec4(o*cov+shc*sh*(1.-cov),cov+sh*(1.-cov));
}`;

  const GW = 640, GH = 2048;
  let gl = null, cv = null, u = {};
  function init() {
    try {
      cv = document.createElement('canvas'); cv.width = GW; cv.height = GH;
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
      if (!gl) return;
      const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
      const pr = gl.createProgram();
      gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error('link');
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p');
      gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
      for (const n of ['R', 'li', 'L', 'S', 'F', 'A', 'sd', 'rot', 'c1', 'c2', 'shk', 'amb', 'B', 'soft', 'gain', 'grd', 'X', 'spc']) u[n] = gl.getUniformLocation(pr, n);
      cv.addEventListener('webglcontextlost', () => { gl = null; });
    } catch (e) { console.warn('Uñas sin WebGL:', e.message); gl = null; }
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const ART_N = ARTS.length;

  /* Misma silueta que el shader, para iconos y para equipos sin WebGL */
  function half(y, L, s) {
    if (y <= 0 || y >= L) return 0;
    const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
    const b = Math.min(1, y / 1.05), U = T => Math.min(1, Math.max(0, (y - L + T) / T));
    const w = Math.sqrt(1 - Math.pow(1 - b, 2.3)) * (.93 + .07 * ss(.6, 2.2, y));
    const cap = (v, r) => { const t = Math.min(1, Math.max(0, (y - L + r) / r)); return v - r + r * Math.sqrt(1 - t * t); };
    if (s === 0) return w * Math.sqrt(1 - Math.pow(U(1.6), 2.2));
    if (s === 1) return w * Math.pow(1 - Math.pow(U(Math.min(L * .66, 3.6)), 1.75), .72);
    if (s === 2) return cap(w * (1 - .05 * y / L), .2);
    if (s === 3) return cap(w * (1 - .5 * Math.pow(U(Math.min(L * .7, 4.2)), 1.25)), .13);
    return w * Math.pow(1 - Math.pow(U(Math.min(L * .74, 4.8)), 1.35), .9);
  }
  function outline(shape, L, k = 1) {
    const s = SHAPES.indexOf(shape), a = [], b = [], N = 60;
    for (let i = 0; i <= N; i++) {
      const t = (1 - Math.cos(Math.PI * i / N)) / 2, y = t * L, w = half(y, L, s);
      a.push([w * k, (L - y) * k]); b.unshift([-w * k, (L - y) * k]);
    }
    return 'M' + a.concat(b).map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z';
  }

  /* d: {shape,L,finish,art,c1,c2,seed}. unit: px por media uña. Dibuja con la cutícula en (x,y) */
  function draw(ctx, d, x, y, unit, rot = 0, li = [0, 0], ar = null) {
    let W = 2 * (1 + PAD) * unit, H = (d.L + 2 * PAD) * unit;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (ar) ctx.scale(1, ar.sy); // dedo inclinado: la uña se ve más corta
    if (gl) {
      const k = Math.min(1, GW / W, GH / H), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
      gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
      gl.uniform2f(u.R, w, h); gl.uniform2f(u.li, li[0], li[1]); gl.uniform1f(u.L, d.L);
      gl.uniform1f(u.S, SHAPES.indexOf(d.shape)); gl.uniform1f(u.F, FINISHES.indexOf(d.finish));
      gl.uniform1f(u.A, ARTS.indexOf(d.art)); gl.uniform1f(u.sd, d.seed || 0); gl.uniform1f(u.rot, rot);
      gl.uniform3fv(u.c1, rgb(d.c1)); gl.uniform3fv(u.c2, rgb(d.c2 || '#f6ead9'));
      gl.uniform1f(u.shk, ar ? .22 : .34); gl.uniform3fv(u.amb, ar ? ar.amb : [1, 1, 1]);
      gl.uniform1f(u.B, ar ? ar.B : 0); gl.uniform1f(u.soft, ar ? ar.soft : 0); gl.uniform1f(u.gain, ar ? ar.gain : 1); gl.uniform1f(u.X, Math.max(0, EXTRAS.indexOf(d.extra || 'nada'))); gl.uniform3fv(u.spc, ar && ar.spc ? ar.spc : [1, 1, 1]); gl.uniform2fv(u.grd, ar ? ar.gr : [0, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const e = 2, kx = W / w, ky = H / h; // sin el borde, para no jalar píxeles vecinos
      ctx.drawImage(cv, e, GH - h + e, w - 2 * e, h - 2 * e, -W / 2 + e * kx, -H + PAD * unit + e * ky, W - 2 * e * kx, H - 2 * e * ky);
    } else {
      ctx.translate(0, -d.L * unit);
      const p = new Path2D(outline(d.shape, d.L, unit));
      ctx.shadowColor = 'rgba(40,0,15,.3)'; ctx.shadowBlur = unit * .3; ctx.shadowOffsetY = unit * .15;
      ctx.fillStyle = d.c1; ctx.fill(p); ctx.shadowColor = 'transparent'; ctx.clip(p);
      if (d.art !== 'liso' && d.art !== 'francesa') { ctx.fillStyle = d.c2; ctx.globalAlpha = .6; ctx.beginPath(); ctx.arc(0, d.L * unit * .5, unit * .5, 0, 7); ctx.fill(); }
      ctx.globalAlpha = .55; ctx.fillStyle = '#fff'; ctx.beginPath();
      ctx.ellipse(-unit * .4, d.L * unit * .5, unit * .1, d.L * unit * .28, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function fit(canvas) {
    const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, w, h); return [ctx, w, h];
  }

  /* Cinco uñas acomodadas como una mano: pulgar a la izquierda, meñique a la derecha */
  const HAND = [[-4.75, 1.5, 1.1, -.3], [-2.35, .3, .94, -.12], [0, 0, 1, 0], [2.3, .22, .94, .1], [4.45, 1.05, .78, .22]];
  function drawSet(canvas, d, li) { // d.n: diseño de cada uña, del pulgar al meñique
    const [ctx, w, h] = fit(canvas); if (!w || !h) return;
    const lf = 6.1 + .32 * d.L, rt = 5.9 + .17 * d.L, un = Math.min(w / (lf + rt), h / (d.L + 3)),
      base = h / 2 + (d.L * .5 - .6) * un, cx = w / 2 + (lf - rt) / 2 * un;
    HAND.forEach(([x, dy, s, rot], i) => {
      draw(ctx, { ...d, ...d.n[i], seed: i + 1 }, cx + x * un, base + dy * un, un * s, rot, li);
    });
  }
  init();
  return { draw, drawSet, outline, fit, PAD, ARTS, get gl() { return !!gl; } };
})();
