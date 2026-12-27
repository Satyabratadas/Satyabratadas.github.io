import{A as e,Ei as t,G as n,Ln as r,O as i,Ut as a,Wi as o,ai as s,ar as c,cn as l,ii as u,ir as d,jn as f,k as p,oi as m,qa as h,qn as g,rs as _,sr as v,ti as y,to as b,u as ee}from"./world-CjfNC7zo.js";import{a as te}from"./builders-CAhx2gL_.js";import{t as ne}from"./flight-CvMgcM9F.js";var x=[3,4,3,2],S=4.5,C=3.1,w=5.1;function T(e=x){let t=[],n=[],r=[];return e.forEach((i,a)=>{let o=[];for(let n=0;n<i;n++)o.push(t.length),t.push([(a-(e.length-1)/2)*S,((i-1)/2-n)*C]);for(let e of r)for(let t of o)n.push([e,t]);r=o}),{nodes:t,edges:n}}var E=(e,t,n,r,i,a)=>Array.from({length:41},(o,s)=>{let c=(i+(a-i)*s/40)*Math.PI/180;return[e+Math.cos(c)*n,t+Math.sin(c)*r]}),D={s:[...E(0,.5,.56,.5,28,270),...E(0,-.5,.56,.5,90,-152)],d:[[-.5,-1],[-.5,1],...E(-.5,0,1.06,1,90,-90)]},O={s:-.86,d:.78};function k(e){let t=D[e].map(([t,n])=>[(t+O[e])*w,n*w]),n=[0];for(let e=1;e<t.length;e++)n.push(n[e-1]+Math.hypot(t[e][0]-t[e-1][0],t[e][1]-t[e-1][1]));let r=n.at(-1);return{length:r,at(e){let i=Math.max(0,Math.min(1,e))*r,a=1;for(;a<t.length-1&&n[a]<i;)a++;let o=(i-n[a-1])/(n[a]-n[a-1]||1);return[0,1].map(e=>t[a-1][e]+(t[a][e]-t[a-1][e])*o)}}}function A({nodes:e,edges:t}=T()){let[n,r]=[k(`s`),k(`d`)],i=Math.round(t.length*n.length/(n.length+r.length)),a=(e,t,i,a)=>{let o=e<t?n:r,[s,c]=e<t?[e,t]:[e-t,i-t];return o.at(s/(a||e<t?c-+(e<t):c))},o=(e,t)=>e.map((e,t)=>t).sort((e,n)=>t(e)-t(n)||e-n),s=[];o(e,t=>e[t][0]).forEach((t,n)=>s[t]=a(n,e.length/2,e.length,!0));let c=[];return o(t,n=>e[t[n][0]][0]+e[t[n][1]][0]).forEach((e,a)=>{let[o,s,l]=a<i?[n,a,i]:[r,a-i,t.length-i];c[e]=[o.at(s/l),o.at((s+1)/l)]}),{nodes:s,edges:c}}var j=15,re=class{constructor(e,n){this.sites=e,this.group=new g,this.group.position.y=n,this.group.userData.dynamic=!0,this.net=T(),this.letters=A(this.net),this.uniforms={uTime:{value:0},uDraw:{value:0},uMorph:{value:0},uGlow:{value:1}},this.nodes=new v(new t(.45,0),new m({color:`#fff`}),e.length),e.forEach((e,t)=>this.nodes.setColorAt(t,te(t%2?`#22d3ee`:`#e879f9`,2.2))),this.links=new s(this.#e(),new b({uniforms:this.uniforms,transparent:!0,depthWrite:!1,side:2,blending:2,vertexShader:`
        attribute vec4 aNet, aLetter; // both ends, as [x, y, x, y]
        attribute vec2 aWhen; // when it is drawn, and when it moves on
        uniform float uDraw, uMorph;
        varying vec2 vAt;
        varying vec3 vMix;
        void main() {
          float m = smoothstep( 0.0, 1.0, clamp( uMorph * 1.6 - aWhen.y * 0.6, 0.0, 1.0 ) );
          float drawn = clamp( uDraw * 3.0 - aWhen.x, 0.0, 1.0 );
          // they swing through the depth of the picture on the way, not straight through each other
          float out_ = sin( m * 3.14159 ) * ( aWhen.y - 0.5 ) * 11.0;
          vec3 a = vec3( mix( aNet.xy, aLetter.xy, m ), out_ );
          vec3 b = vec3( mix( aNet.zw, aLetter.zw, m ), out_ );
          b = mix( a, b, drawn );
          vec4 va = modelViewMatrix * vec4( a, 1.0 );
          vec4 vb = modelViewMatrix * vec4( b, 1.0 );
          vec4 seen = mix( va, vb, position.x );
          vec2 dir = normalize( vb.xy - va.xy + vec2( 1e-5, 0.0 ) );
          float wide = max( mix( 0.16, 0.62, m ), - seen.z * mix( 0.004, 0.009, m ) );
          seen.xy += vec2( - dir.y, dir.x ) * position.y * wide + dir * ( position.x * 2.0 - 1.0 ) * wide * 0.3 * m;
          vAt = vec2( position.x, position.y );
          vMix = vec3( m, drawn, ( mix( a.x, b.x, position.x ) + 9.0 ) / 18.0 );
          gl_Position = projectionMatrix * seen;
        }`,fragmentShader:`
        uniform float uTime, uGlow;
        varying vec2 vAt;
        varying vec3 vMix;
        void main() {
          if ( vMix.y <= 0.0 ) discard;
          float across = vAt.y * vAt.y;
          float line = exp( - across * mix( 7.0, 11.0, vMix.x ) ) * ( 1.0 - across );
          // signals run through the network from its first layer to its last
          float run = fract( uTime * 0.75 ) * 1.25;
          float signal = exp( - pow( ( vAt.x - run ) * 5.0, 2.0 ) ) * ( 1.0 - vMix.x );
          vec3 ink = mix( vec3( 0.04, 0.62, 1.0 ), vec3( 0.95, 0.20, 0.92 ), clamp( vMix.z, 0.0, 1.0 ) );
          float core = exp( - across * 60.0 ) * vMix.x;
          gl_FragColor = vec4( ( ink * ( 0.55 + 0.85 * vMix.x + 3.0 * signal ) + ink * core * 1.1 ) * line * uGlow, 1.0 );
        }`})),this.nodes.frustumCulled=this.links.frustumCulled=!1,this.group.add(this.nodes,this.links)}#e(){let{nodes:e,edges:t}=this.net,n=new c;n.setAttribute(`position`,new r([0,-1,0,1,-1,0,1,1,0,0,1,0],3)),n.setIndex([0,1,2,0,2,3]),n.instanceCount=t.length;let i=Math.min(...e.map(e=>e[0])),a=t=>Math.round((e[t][0]-i)/4.5),o=(e,n)=>new d(new Float32Array(t.flatMap(n)),e);return n.setAttribute(`aNet`,o(4,([t,n])=>[...e[t],...e[n]])),n.setAttribute(`aLetter`,o(4,(e,t)=>this.letters.edges[t].flat())),n.setAttribute(`aWhen`,o(2,([e],n)=>[a(e),n*7%t.length/t.length])),n}pose({rise:t,gather:n,draw:r,morph:a},o){this.group.updateMatrixWorld(),this.uniforms.uDraw.value=r,this.uniforms.uMorph.value=a,this.uniforms.uTime.value=o,this.links.visible=r>0,this.sites.forEach((r,s)=>{M.set(r.x,1.3+j*t+Math.sin(o*2+s)*.2,r.z),this.group.worldToLocal(M);let c=e(0,1,i(n*1.5-s/this.sites.length*.5,0,1)),l=e(0,1,i(a*1.4-s/this.sites.length*.4,0,1)),[u,d]=this.net.nodes[s],[f,p]=this.letters.nodes[s];N.set(u+(f-u)*l,d+(p-d)*l,0),P.lerpVectors(M,N,c);let m=(1-c)*c*2.4;P.set(P.x*Math.cos(m)-P.z*Math.sin(m),P.y,P.x*Math.sin(m)+P.z*Math.cos(m));let h=(1+Math.min(1,t*2)*.7+c*.35)*(1-l*.62);F.setFromEuler(I.set(0,o*2+s,0)),this.nodes.setMatrixAt(s,L.compose(P,F,ie.setScalar(t>0?h:0)))}),this.nodes.instanceMatrix.needsUpdate=!0}where(e,t){return this.nodes.getMatrixAt(e,L),this.group.localToWorld(t.setFromMatrixPosition(L))}},M=new _,N=new _,P=new _,ie=new _,F=new o,I=new f,L=new u,R=70,z=class{constructor(e){this.uniforms={uTime:{value:0},uRise:{value:0},uLevel:{value:0},uBeat:{value:0}};let t=new l(1.05,1.05,R,20,1,!0).translate(0,R/2,0),n=new h(0,6,40).rotateX(-Math.PI/2).translate(0,.12,0);this.group=new g,this.group.userData.dynamic=!0,this.group.visible=!1;for(let[r,i]of[[t,V],[n,H]]){let t=new v(r,new b({uniforms:this.uniforms,transparent:!0,depthWrite:!1,blending:2,vertexShader:`
          varying vec3 vAt, vSeen, vOut, vInk;
          void main() {
            vAt = position;
            vInk = instanceColor;
            vec4 seen = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
            vSeen = seen.xyz;
            vOut = normalMatrix * normal;
            gl_Position = projectionMatrix * seen;
          }`,fragmentShader:i}),e.length);e.forEach((e,n)=>{t.setMatrixAt(n,U.makeTranslation(e.x,0,e.z)),t.setColorAt(n,W.set(n%2?`#22d3ee`:`#e879f9`))}),t.frustumCulled=!1,this.group.add(t)}}set(e,t,n,r){this.group.visible=t>.002,Object.entries({uRise:e,uLevel:t,uBeat:n,uTime:r}).forEach(([e,t])=>this.uniforms[e].value=t)}},B=`uniform float uTime, uRise, uLevel, uBeat;
varying vec3 vAt, vSeen, vOut, vInk;
`,V=`${B}
  void main() {
    float top = uRise * ${R.toFixed(1)};
    if ( vAt.y > top ) discard;
    float through = pow( abs( dot( normalize( vSeen ), normalize( vOut ) ) ), 2.2 );
    float rings = 0.72 + 0.28 * sin( vAt.y * 1.4 - uTime * 9.0 );
    float tip = exp( - ( top - vAt.y ) * 0.35 ) * step( uRise, 0.999 );
    float fade = pow( 1.0 - vAt.y / ${R.toFixed(1)}, 1.5 );
    gl_FragColor = vec4( ( vInk * rings * ( 0.75 + 1.5 * uBeat ) * fade + vec3( 1.0 ) * tip * 1.6 ) * through * uLevel, 1.0 );
  }`,H=`${B}
  void main() {
    float r = length( vAt.xz ) / 6.0;
    float ring = exp( - pow( ( r - ( 1.0 - uBeat ) ) * 11.0, 2.0 ) ) * uBeat * ( 1.0 - r );
    gl_FragColor = vec4( vInk * ( ring * 3.2 + exp( - r * 8.0 ) * 1.2 ) * uLevel * min( 1.0, uRise * 6.0 ), 1.0 );
  }`,U=new u,W=new a,G=class{constructor({icon:e,other:t,stay:r,again:i}){this.el=document.createElement(`section`),this.el.id=`reward`,this.el.hidden=!0,this.el.setAttribute(`role`,`dialog`),this.el.setAttribute(`aria-modal`,`true`),this.el.setAttribute(`aria-labelledby`,`reward-title`),this.el.innerHTML=`
      <div class="reward-card" tabindex="-1">
        <p class="reward-count"></p>
        <h2 id="reward-title">You've explored the systems I've built. <em>Let's build something together.</em></h2>
        <div class="reward-actions">
          <a class="first" href="${n.resume}" target="_blank" rel="noopener">${e(`resume`)}<span>View Resume</span></a>
          <a href="${n.linkedin}" target="_blank" rel="noopener">${e(`linkedin`)}<span>Connect on LinkedIn</span></a>
          <button type="button" data-do="other">${e(`spark`)}<span>Explore the Other World</span></button>
          <button type="button" data-do="stay">${e(`pointer`)}<span>Continue Exploring</span></button>
        </div>
        <button type="button" class="reward-again" data-do="again">Watch again</button>
      </div>`,document.body.append(this.el),this.card=this.el.querySelector(`.reward-card`);let a={other:t,stay:r,again:i};this.el.addEventListener(`click`,e=>a[e.target.closest(`[data-do]`)?.dataset.do]?.()),this.el.addEventListener(`keydown`,e=>{if(e.key!==`Tab`)return;let t=[...this.el.querySelectorAll(`a, button`)].filter(e=>e.getClientRects().length);(e.shiftKey?[t[0],this.card]:[t.at(-1)]).includes(document.activeElement)&&(e.preventDefault(),(e.shiftKey?t.at(-1):t[0]).focus())})}open(e){this.el.querySelector(`.reward-count`).textContent=e,this.el.hidden=!1,this.card.focus({preventScroll:!0})}close(){this.el.hidden=!0}},K=27,q=1.15,J=6.3,Y=8.7,X=11,Z=12.6,ae=class{constructor({scene:e,camera:t,shards:n,sound:r,particles:i,calm:a,icon:o,actions:s}){Object.assign(this,{camera:t,sound:r,particles:i,calm:a}),this.pillars=new z(n),this.shards=new re(n,K),this.group=new g,this.group.add(this.pillars.group,this.shards.group),this.reward=new G({icon:o,...s}),this.standing=!1,this.time=0,this.view={angle:0,far:34,drop:.2},this.scene=e,this.pillars.set(1,1,1,0),this.shards.pose({rise:1,gather:1,draw:1,morph:.5},0)}sequence({cam:t,from:n,formed:r,done:a}){let o=(e,t,n)=>new _(e,t,n),s=Math.atan2(n.eye.x,n.eye.z),c=(e,t,n)=>o(Math.sin(s+e)*t,n,Math.cos(s+e)*t),{camera:l,pillars:u,shards:d,sound:f,particles:p}=this,m=2*Math.tan(y.degToRad(l.fov/2))*l.aspect,h=l.aspect<.8;this.view={angle:s+2,far:Math.max(33,17/m),drop:h?.29:.2};let g=new ne([[0,n.eye,n.target],[2.7,c(.35,82,50),o(0,6,0)],[5.6,c(1.15,66,38),o(0,15,0)],[8.4,c(1.8,this.view.far+12,29),o(0,24,0)],[Z,...this.#e(0)]]);this.standing=!1,d.group.rotation.y=this.view.angle,d.uniforms.uGlow.value=1;let v=e=>t=>!t&&f.play(e),b=(e,t)=>n=>{if(!n)for(let n=0;n<d.sites.length;n++)p.burst(d.where(n,oe),n%2?`#67e8f9`:`#f0abfc`,e,t)};return new ee({duration:Z,cues:[[.15,v(`pillars`)],[2.3,b(9,6)],[3.4,v(`gather`)],[J,v(`network`)],[Y,v(`morph`)],[X,e=>{f.play(`initials`),b(16,9)(e),r()}]],update:n=>{g.at(n,Q,$),t(Q,$);let r=Math.exp(-(n%q/q)*3.4);u.set(e(.2,2.1,n),e(.1,.8,n)*(1-e(6.4,8.6,n)),r,n),d.pose({rise:e(1.4,3.6,n),gather:i((n-3.3)/3,0,1),draw:i((n-J)/1.7,0,1),morph:i((n-Y)/2.3000000000000007,0,1)},n),d.uniforms.uGlow.value=1+1.2*Math.exp(-Math.abs(n-X)*3),this.time=n},done:e=>{this.restore(),a(e)}})}#e(e){let{angle:t,far:n,drop:r}=this.view,i=t+e;return[new _(Math.sin(i)*n,23,Math.cos(i)*n),new _(0,K-n*r,0)]}hold(e){let[t,n]=this.#e(this.calm?0:Math.sin(this.time*.22)*.05);e(t,n)}restore(){this.standing=!0,this.pillars.set(1,0,0,0),this.shards.pose({rise:1,gather:1,draw:1,morph:1},this.time)}hide(){this.standing=!1,this.pillars.set(0,0,0,0),this.shards.pose({rise:0,gather:0,draw:0,morph:0},0)}update(e,t){if(!this.standing)return;this.calm||(this.time+=e),this.shards.pose({rise:1,gather:1,draw:1,morph:1},this.time);let{group:n,uniforms:r}=this.shards;if(r.uGlow.value=p(r.uGlow.value,t?.7:1,1.5,e),!t)return;let i=Math.atan2(this.camera.position.x,this.camera.position.z)-n.rotation.y;n.rotation.y+=Math.atan2(Math.sin(i),Math.cos(i))*(1-Math.exp(-1.6*e))}},oe=new _,Q=new _,$=new _;export{ae as Completion};