import{Bo as e,Bt as t,Lr as n,Lt as r,Mr as i,Pr as a,Qa as o,Ut as s,ai as c,bo as l,cn as u,ji as d,jt as f,oi as p,qn as m,sn as h,sr as g,to as _,yo as v}from"./world-B2XPoUv3.js";import{a as y}from"./builders-CWdjJrDf.js";var b=`"Bricolage Grotesque", Inter, system-ui, sans-serif`,x={a:`#0891b2`,b:`#db2777`,good:`#22c55e`,warn:`#f59e0b`,bad:`#ef4444`,ink:`#dbe4f3`,dim:`#8fa0ba`},S=`
  varying vec3 vN, vV, vC;
  varying float vY;
  uniform vec3 uColor;
  void main() {
    vec4 p = vec4(position, 1.0);
    vec3 n = normal;
    vC = uColor;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      n = mat3(instanceMatrix) * n;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vC *= instanceColor;
    #endif
    vec4 w = modelMatrix * p;
    vec4 v = viewMatrix * w;
    vY = w.y;
    vN = normalize(normalMatrix * n);
    vV = normalize(-v.xyz);
    gl_Position = projectionMatrix * v;
  }`,C=`
  varying vec3 vN, vV, vC;
  varying float vY;
  uniform float uTime, uOpacity, uRim, uScan;
  void main() {
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    float rim = pow(1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0), 2.2);
    float lit = 0.42 + 0.5 * max(dot(n, normalize(vec3(0.35, 0.8, 0.5))), 0.0);
    float scan = 1.0 - uScan * (0.5 + 0.5 * sin(vY * 26.0 - uTime * 2.4));
    gl_FragColor = vec4(vC * (lit + rim * uRim) * scan, uOpacity * (uOpacity < 1.0 ? 0.55 + 0.45 * rim : 1.0));
  }`,w=class{constructor({reduced:e=!1,detail:t=1,narrow:n=!1}={}){this.narrow=n,this.reduced=e,this.detail=t,this.root=new m,this.time={value:0},this.refresh=()=>{}}stage(){let e=new m;return e.visible=!1,this.root.add(e),e}holo(e,{k:t=1,opacity:n=1,rim:r=.9,scan:i=.1,side:a=0}={}){return new _({vertexShader:S,fragmentShader:C,uniforms:{uColor:{value:y(e,t)},uTime:this.time,uOpacity:{value:n},uRim:{value:r},uScan:{value:i}},transparent:n<1,depthWrite:n>=1,blending:n<1?2:1,side:a})}flat(e,{k:t=1,opacity:n=1,side:r=0}={}){return new p({color:y(e,t),transparent:n<1,opacity:n,depthWrite:n>=1,side:r})}mesh(e,t,n=this.root){let r=new c(e,t);return n.add(r),r}instances(e,t,n,r=this.root,i=`#ffffff`){let a=new g(e,t,n),o=new s(i);for(let e=0;e<n;e++)a.setColorAt(e,o);return a.frustumCulled=!1,r.add(a),a}tube(t,n,r,i=this.root,o=4){let s=new h;for(let e=1;e<t.length;e++)s.add(new a(t[e-1],t[e]));return this.mesh(new e(s,(t.length-1)*o,n,6),r,i)}lines(e,t,{opacity:r=.5,k:a=1}={},o=this.root){let s=new n(new f().setFromPoints(e),new i({color:y(t,a),transparent:!0,opacity:r,depthWrite:!1}));return o.add(s),s}label(e,{size:t=.42,color:n=x.ink,weight:i=700,align:a=`center`,plate:s=!1}={},c=this.root){let u=document.createElement(`canvas`),d=u.getContext(`2d`),f=new r(u);f.colorSpace=o,f.anisotropy=4;let p=new v(new l({map:f,transparent:!0,depthWrite:!1,depthTest:!1}));return p.renderOrder=5,p.center.x={left:0,center:.5,right:1}[a],p.set=(e,r=n)=>{let o=`${e}|${r}`;if(p.key===o)return p;p.key=o;let c=String(e).split(`
`),l=e=>`${e?500:i} ${e?37.44:48}px ${b}`,m=s?26:8,h=0;c.forEach((e,t)=>{d.font=l(t),h=Math.max(h,d.measureText(e).width)});let g=Math.ceil(h+m*2),_=Math.ceil(c.length*48*1.24+m*1.2);u.width!==g||u.height!==_?(f.dispose(),u.width=g,u.height=_):d.clearRect(0,0,g,_),s&&(d.fillStyle=`rgba(7, 11, 28, 0.92)`,d.strokeStyle=r,d.lineWidth=3,d.beginPath(),d.roundRect(3,3,g-6,_-6,16),d.fill(),d.stroke()),d.textBaseline=`middle`,d.textAlign=a,c.forEach((e,t)=>{d.font=l(t),d.fillStyle=t?x.dim:s?x.ink:r,d.fillText(e,{left:m,center:g/2,right:g-m}[a],m*.6+48*1.24*(t+.5))}),f.needsUpdate=!0;let v=(this.narrow?1.35:1)*t;return p.scale.set(g/48*v,_/48*v,1),p},c.add(p),p.set(e)}board(e,t,n,i,a=this.root){let s=document.createElement(`canvas`);s.width=Math.round(e*n),s.height=Math.round(t*n);let c=s.getContext(`2d`),l=new r(s);l.colorSpace=o,l.anisotropy=8;let u=this.mesh(new d(e,t),new p({map:l,transparent:!0,side:2}),a);return u.redraw=()=>{c.clearRect(0,0,s.width,s.height),i(c,s.width,s.height),l.needsUpdate=!0},u.redraw(),u}floorText(e,{width:t=1.7,height:n=.5,align:r=`left`,turn:i=!1}={},a=this.root){let o=this.board(t,n,90,(t,n,i)=>{t.font=`600 ${i*.68}px ${b}`,t.fillStyle=x.ink,t.textBaseline=`middle`,t.textAlign=r,t.fillText(e,{left:2,right:n-2,center:n/2}[r],i/2,n-4)},a);return o.rotation.set(-Math.PI/2,0,i?-Math.PI/2:0),o.material.depthWrite=!1,o}dispose(){let e=new Set,t=t=>{t?.dispose&&!e.has(t)&&(e.add(t),t.dispose())};return this.root.traverse(e=>{e.isSprite||t(e.geometry);for(let n of[].concat(e.material??[])){for(let e of Object.values(n))e?.isTexture&&t(e);t(n)}e.isInstancedMesh&&t(e)}),this.root.removeFromParent(),this.root.clear(),e.size}};function T(e,n){let r=new _({transparent:!0,depthWrite:!1,blending:2,uniforms:{uColor:{value:new s(n)},uTime:e.time,uCalm:{value:+!!e.reduced}},vertexShader:`
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,fragmentShader:`
      varying vec2 vP;
      uniform vec3 uColor;
      uniform float uTime, uCalm;
      float line(float v, float w) {
        float d = abs(fract(v - 0.5) - 0.5) / fwidth(v);
        return 1.0 - smoothstep(w, w + 1.0, d);
      }
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        float edge = 1.0 - smoothstep(0.0, 2.5, abs(r - 0.965) / fwidth(r));
        float rings = line(r * 8.0, 0.4) * 0.22;
        float spokes = line(atan(vP.y, vP.x) / 6.28318 * 24.0, 0.4) * 0.12 * smoothstep(0.12, 0.3, r);
        float sweep = (1.0 - uCalm) * 0.18 * pow(fract((atan(vP.y, vP.x) / 6.28318) - uTime * 0.05), 14.0);
        float a = edge * 0.9 + (rings + spokes + sweep) * (1.0 - r * 0.6) + 0.05 * (1.0 - r);
        gl_FragColor = vec4(uColor * 1.4, a);
      }`}),i=e.mesh(new t(1,96),r);i.rotation.x=-Math.PI/2,i.position.y=-.02;let a=new _({transparent:!0,depthWrite:!1,side:2,blending:2,uniforms:{uColor:{value:new s(n)}},vertexShader:`varying float vH; void main() { vH = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`varying float vH; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 0.13 * pow(clamp(1.0 - vH, 0.0, 1.0), 2.5)); }`});return e.mesh(new u(1,1,1,72,1,!0).translate(0,.5,0).rotateX(Math.PI/2),a,i).scale.set(.965,.965,.7),i}export{x as n,T as r,w as t};