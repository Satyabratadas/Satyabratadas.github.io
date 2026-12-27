import{A as e,D as t,Fn as n,Jn as r,Mt as i,O as a,Rn as o,Ro as s,U as c,Vt as l,W as u,Wt as d,ai as f,cr as p,io as m,is as h,jt as g,k as _,no as v,oi as y,si as b,u as x}from"./world-CCmJLlxJ.js";import{a as S,o as C,r as ee,t as w}from"./quest-TZRvcJsp.js";import{t as T}from"./flight-CvMgcM9F.js";var E=56,te=class{constructor(e){this.ends=w.map(t=>e[t.id].group.getWorldPosition(new h).add(D)),this.head=w.map(()=>0);let t=w.length*57*2,[n,r,a]=[new Float32Array(t*3),new Float32Array(t*3),new Float32Array(t*3)],o=[],s=0;w.forEach((e,t)=>{for(let e=0;e<=E;e++){let i=e/E;this.point(t,i,O),this.point(t,i+.004,k).sub(this.point(t,i-.004,A)).normalize();for(let e of[-1,1])O.toArray(n,s*3),k.toArray(r,s*3),a.set([t,i,e],s*3),s++;e<E&&o.push(s-2,s-1,s,s,s-1,s+1)}});let c=new i;c.setAttribute(`position`,new g(n,3)),c.setAttribute(`aAlong`,new g(r,3)),c.setAttribute(`aMark`,new g(a,3)),c.setIndex(o),this.mesh=new y(c,new v({uniforms:{uHead:{value:this.head}},transparent:!0,depthWrite:!1,side:2,blending:2,vertexShader:`
        attribute vec3 aAlong, aMark;
        uniform float uHead[ ${w.length} ];
        varying vec3 vRun; // the light's lead over this point, side, how far along
        void main() {
          vec4 seen = viewMatrix * vec4( position, 1.0 );
          vec3 across = normalize( cross( mat3( viewMatrix ) * aAlong, seen.xyz ) );
          seen.xyz += across * aMark.z * max( 0.6, - seen.z * 0.016 ); // never thinner than a few pixels
          vRun = vec3( uHead[ int( aMark.x + 0.5 ) ] - aMark.y, aMark.z, aMark.y );
          gl_Position = projectionMatrix * seen;
        }`,fragmentShader:`
        varying vec3 vRun;
        void main() {
          if ( vRun.x < 0.0 ) discard;
          float tail = exp( - vRun.x * 2.6 );
          float tip = exp( - vRun.x * 34.0 );
          float line = exp( - vRun.y * vRun.y * mix( 60.0, 9.0, tip ) ) + 0.16 * exp( - vRun.y * vRun.y * 5.0 );
          vec3 gold = mix( vec3( 1.0, 0.46, 0.10 ), vec3( 1.0, 0.86, 0.58 ), tip );
          gl_FragColor = vec4( gold * line * ( tail * 6.5 + tip * 14.0 ) * ( 1.0 - vRun.y * vRun.y ), 1.0 );
        }`})),this.mesh.frustumCulled=!1,this.mesh.visible=!1}point(e,t,n){return n.lerpVectors(this.ends[e],this.ends[(e+1)%this.ends.length],t),n.y+=60*t*(1-t),n}},D=new h(0,.8,0),O=new h,k=new h,A=new h,j={sun:new d(`#a48cff`),sunLevel:1.15,above:new d(`#7f86ff`),below:new d(`#22386a`),fog:new d(`#38348c`),environment:.24},ne=class{constructor({sun:e,sky:t,scene:n}){Object.assign(this,{sun:e,sky:t,scene:n}),this.day={sun:e.color.clone(),sunLevel:e.intensity,above:t.color.clone(),below:t.groundColor.clone(),fog:n.fog.color.clone(),environment:n.environmentIntensity},this.value=0}set(e){if(e===this.value)return;this.value=e;let{day:t,sun:n,sky:r,scene:i}=this,a=n=>t[n]+(j[n]-t[n])*e;S.uMood.value=e,n.color.lerpColors(t.sun,j.sun,e),n.intensity=a(`sunLevel`),r.color.lerpColors(t.above,j.above,e),r.groundColor.lerpColors(t.below,j.below,e),i.fog.color.lerpColors(t.fog,j.fog,e),i.environmentIntensity=a(`environment`)}},M=2.3,N=3.15,P=14,F=30*Math.PI/180,I=12.4,L={x:Math.sin(F)*I,y:2.4000000000000004,z:-Math.cos(F)*I,rot:Math.atan2(-Math.sin(F),Math.cos(F))},re=e=>1-(1-e)**3*Math.cos(e*4.4),ie=class{constructor({mat:e,strip:t,calm:n}){this.group=new r,this.group.position.set(L.x,L.y,L.z),this.group.rotation.y=L.rot,this.group.visible=!1,this.group.userData.dynamic=!0,this.uniforms={uTime:S.uTime,uNoise:S.uCloudMap,uOpen:{value:0},uFlash:{value:0},uCalm:{value:+!!n},uEye:{value:new h},uBeams:{value:w.map(e=>new d(e.color))}},this.#e(e),this.#t(t),this.#n(),this.light={x:0,y:L.y-.4,z:0,level:0,color:new d(`#7f7dff`)},this.group.updateMatrixWorld();let i=new h(0,0,1.5).applyMatrix4(this.group.matrixWorld);Object.assign(this.light,{x:i.x,z:i.z}),this.solids=[-1,1].map(e=>{let t=new h(e*2.72,0,0).applyMatrix4(this.group.matrixWorld);return{c:1,x:t.x,z:t.z,r:.45,y0:0,y1:-9}})}#e(e){let t=Math.PI/P-.012,r=new m;r.absarc(0,0,N,-t,t,!1),r.absarc(0,0,M,t,-t,!0);let i=new n(r,{depth:.6,bevelThickness:.06,bevelSize:.05,bevelSegments:2,curveSegments:5});i.translate(0,0,-.6/2),this.stones=new p(C(i,2),e.smooth,P),this.stones.castShadow=this.stones.receiveShadow=!0,this.stones.frustumCulled=!1,this.group.add(this.stones)}#t(e){let t=[],n=[],r=[];for(let e=0;e<P;e++){let i=Math.PI/2+(e+.5)/P*Math.PI*2;for(let a of[1,-1]){let o=(o,s)=>{let c=(o-.5)*.56*a,l=2.7249999999999996+(s-.5)*.56;t.push(Math.cos(i)*l+Math.sin(i)*c,Math.sin(i)*l-Math.cos(i)*c,a*.372),n.push((e+o)/16,s),r.push(e/P)};for(let[e,t]of[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])o(e,t)}}let a=new i;a.setAttribute(`position`,new o(t,3)),a.setAttribute(`uv`,new o(n,2)),a.setAttribute(`aOrder`,new o(r,1)),this.marks=new y(a,new v({uniforms:{uTime:S.uTime,uStrip:{value:e},uLit:this.lit={value:0}},transparent:!0,depthWrite:!1,side:2,blending:2,vertexShader:`
        attribute float aOrder;
        varying vec2 vUv;
        varying float vOrder;
        void main() {
          vUv = uv;
          vOrder = aOrder;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,fragmentShader:`
        uniform sampler2D uStrip;
        uniform float uTime, uLit;
        varying vec2 vUv;
        varying float vOrder;
        void main() {
          vec3 strip = texture2D( uStrip, vUv ).rgb;
          float lit = smoothstep( 0.0, 0.12, uLit * 1.12 - vOrder );
          float turn = pow( 0.5 + 0.5 * cos( ( vOrder - uTime * 0.07 ) * 6.2832 ), 8.0 );
          vec3 ink = mix( vec3( 1.0, 0.62, 0.22 ), vec3( 0.32, 0.80, 1.0 ), turn );
          gl_FragColor = vec4( ink * ( strip.r * ( 2.2 + 4.0 * turn ) + strip.b * 0.5 ) * lit, 1.0 );
        }`})),this.group.add(this.marks)}#n(){this.rim=new y(new s(2.32,.055,8,72),new b({color:`#000`})),this.pane=new y(new l(2.3299999999999996,72),new v({uniforms:this.uniforms,side:2,vertexShader:`
        varying vec3 vAt;
        void main() {
          vAt = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,fragmentShader:`
        uniform float uTime, uOpen, uFlash, uCalm;
        uniform vec3 uEye;
        uniform vec3 uBeams[ ${w.length} ];
        uniform sampler2D uNoise;
        varying vec3 vAt;
        const float SEA = - 7.5; // the island floats lower than the window, and some way behind it
        const vec2 ISLE = vec2( 0.0, 58.0 );

        float hash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }

        vec3 island( vec3 from, vec3 ray ) {
          float up = clamp( ray.y, - 1.0, 1.0 );
          vec3 sky = mix( vec3( 0.20, 0.07, 0.46 ), vec3( 0.012, 0.015, 0.09 ), smoothstep( - 0.10, 0.34, up ) );
          sky += vec3( 0.62, 0.14, 0.62 ) * exp( - abs( up + 0.05 ) * 15.0 );
          vec3 cell = ray * 90.0;
          float star = hash( floor( cell ) );
          sky += step( 0.985, star ) * smoothstep( 0.34, 0.0, length( fract( cell ) - 0.5 ) ) * 5.0 * smoothstep( 0.0, 0.2, up );
          vec3 col = sky;
          if ( ray.y < - 0.002 ) {
            float t = ( SEA - from.y ) / ray.y;
            vec2 at = from.xz + ray.xz * t - ISLE;
            float r = length( at );
            float far = exp( - t * 0.012 );
            vec2 g = abs( fract( at * 0.32 ) - 0.5 );
            vec2 wide = fwidth( at * 0.32 );
            vec2 lines = ( 1.0 - smoothstep( wide * 0.6, wide * 1.8 + 0.03, 0.5 - g ) ) * ( 1.0 - smoothstep( 0.2, 0.6, wide ) );
            vec3 ground = vec3( 0.035, 0.05, 0.13 ) + vec3( 0.10, 0.55, 0.95 ) * max( lines.x, lines.y ) * 0.9;
            for ( int i = 0; i < ${w.length}; i ++ ) {
              float a = float( i ) * ${(Math.PI/3).toFixed(5)};
              ground += uBeams[ i ] * 2.2 * exp( - length( at - vec2( sin( a ), cos( a ) ) * 17.0 ) * 0.55 );
            }
            vec3 below = mix( vec3( 0.05, 0.03, 0.16 ), sky, 1.0 - far );
            float shore = 1.0 - smoothstep( 27.0, 27.3 + fwidth( r ), r );
            col = mix( below, ground, shore );
            col += vec3( 0.20, 1.5, 2.2 ) * exp( - abs( r - 27.0 ) * 1.6 ) * 2.0;
          }
          float flat_ = length( ray.xz );
          vec2 dir = ray.xz / flat_;
          for ( int i = 0; i < ${w.length}; i ++ ) {
            float a = float( i ) * ${(Math.PI/3).toFixed(5)};
            vec2 to = ISLE + vec2( sin( a ), cos( a ) ) * 17.0 - from.xz;
            float along = dot( to, dir );
            float off = abs( to.x * dir.y - to.y * dir.x );
            float y = from.y + ray.y * along / flat_;
            col += uBeams[ i ] * ( exp( - off * off * 5.0 ) * 6.0 + exp( - off * 1.1 ) * 0.38 ) * smoothstep( SEA - 0.3, SEA + 0.2, y ) * exp( - ( y - SEA ) * 0.045 );
          }
          return col;
        }

        void main() {
          float r = length( vAt.xy ) / ${M.toFixed(2)};
          float a = atan( vAt.y, vAt.x );
          float move = uTime * ( 1.0 - uCalm * 0.85 );
          float ruffle = texture2D( uNoise, vec2( a * 0.4775, r * 0.35 - move * 0.05 ) ).g - 0.5;
          float edge = uOpen * 1.05 + ruffle * 0.5 * uOpen * ( 1.05 - uOpen );
          if ( r > edge || uOpen <= 0.0 ) discard;
          // a gentler parallax than a real window's keeps the island in view from the side as well
          vec3 ray = normalize( vAt - uEye * vec3( 0.35, 0.55, 1.0 ) );
          ray = vec3( ray.xy, abs( ray.z ) );
          // the air near the rim turns, and bends what is behind it
          float near = smoothstep( 0.45, 1.0, r / edge );
          float swirl = texture2D( uNoise, vec2( a * 0.3183 + r * 1.3 - move * 0.06, r * 0.7 - move * 0.09 ) ).g;
          ray = normalize( ray + vec3( - vAt.y, vAt.x, 0.0 ) * near * ( swirl - 0.35 ) * 0.22 );
          vec3 col = island( vAt, ray );
          vec3 rim = mix( vec3( 0.25, 0.85, 1.0 ), vec3( 0.78, 0.35, 1.0 ), 0.5 + 0.5 * sin( a * 2.0 + move * 0.7 ) );
          col += rim * ( near * near * near * smoothstep( 0.36, 0.72, swirl ) * 3.2 + exp( - ( edge - r ) * 26.0 ) * 6.0 );
          col += vec3( 0.8, 0.9, 1.0 ) * uFlash * ( 9.0 * exp( - r * 2.0 ) + 2.0 );
          gl_FragColor = vec4( col * 1.7, 1.0 );
        }`})),this.group.add(this.rim,this.pane)}rise(e){this.group.visible=e>0;for(let t=0;t<P;t++){let n=Math.PI/2+(t+.5)/P*Math.PI*2,r=(Math.sin(n)+1)/2*.5,i=re(a((e-r)/.5,0,1));R.makeRotationZ(n-(1-i)*1.9).setPosition(0,(i-1)*7.5,0),this.stones.setMatrixAt(t,R)}this.stones.instanceMatrix.needsUpdate=!0;for(let t of this.solids)t.y1=e>.5?5:-9}shine(e,t,n){this.lit.value=e,this.uniforms.uOpen.value=t,this.uniforms.uFlash.value=n,this.pane.visible=this.rim.visible=t>0,this.marks.visible=e>0,this.rim.material.color.copy(ae).multiplyScalar(t*(1+n*2)),this.light.level=t*(16+n*40)}get open(){return this.group.visible?this.uniforms.uOpen.value:0}look(e){this.group.visible&&this.group.worldToLocal(this.uniforms.uEye.value.copy(e.position))}holds(e){return this.open<.9?!1:(this.group.worldToLocal(z.copy(e)),Math.abs(z.z)<.55&&Math.abs(z.x)<2.1&&z.y<1.5)}},ae=ee(`#8fd8ff`,1.4),R=new f,z=new h,oe=[{theme:`Computer science`,school:`B.Tech`},{theme:`Data pipelines`,company:`SCI-BI`},{theme:`Mobile engineering`,company:`ARC`},{theme:`Artificial intelligence`,school:`M.S.`},{theme:`Real-time vision models`,company:`Evy`},{theme:`3D vision research`,company:`TEA Lab`}];function se(e,t){let n=[];for(let{theme:r,school:i,company:a}of oe){let o=i?e.find(e=>e.degree.startsWith(i)):t.find(e=>e.company.includes(a));o&&n.push({year:o.period.match(/\d{4}/)[0],theme:r,where:o.degree??o.company})}return n}var B=3.4,V=1.2,H=B+V*w.length,U=H+2.3,W=U+3.1,G=W+3.2,ce=400,K=.55,le=new d(`#ffb84d`).multiplyScalar(5),ue=new d(`#ffe3a8`).multiplyScalar(6),de=[new d(`#5fd8ff`).multiplyScalar(5),new d(`#b58cff`).multiplyScalar(5)],q={x:2,z:-7.2},J=class{constructor({ctx:e,scene:n,camera:i,sun:a,sky:o,inscriptions:s,nature:l,sound:d,emit:f,calm:p}){Object.assign(this,{ctx:e,scene:n,camera:i,inscriptions:s,nature:l,sound:d,emit:f,calm:p}),this.steps=se(c,u),this.mood=new ne({sun:a,sky:o,scene:n}),this.arcs=new te(e.templeFlames),this.portal=new ie({mat:e.mat,strip:s.uniforms.uStrip.value,calm:p});for(let t of this.portal.solids)e.collider.add(t);this.portal.rise(1);for(let e of this.portal.solids)e.y1=-9;this.group=new r,this.group.add(this.arcs.mesh,this.portal.group),this.effects=[this.arcs.mesh,this.portal.pane,this.portal.marks],this.restless=new t,this.trail=new t,this.dust=new t,this.standing=!1,this.dusk=0}get open(){return this.portal.open>.9}get place(){return L}get stand(){return q}get facing(){return Math.atan2(L.x-q.x,L.z-q.z)}captions(){return`
      <ol class="journey" style="--n:${this.steps.length}">${this.steps.map(e=>`<li><b>${e.year}</b><span>${e.theme}</span><small>${e.where}</small></li>`).join(``)}</ol>
      <p class="journey-end">The way to the island of light is open.</p>`}finale({cam:t,rest:n,focus:r,captions:i,done:o}){let s=(e,t,n)=>new h(e,t,n),c=s(L.x,L.y,L.z),l=new T([[0,s(6.8,2.2,9.6),s(0,5,0)],[2.6,s(10.5,3.6,14),s(0,8.6,0)],[5.4,s(16,33,66),s(0,4,0)],[8.2,s(-46,41,48),s(0,1,0)],[H+.6,s(-54,30,2),s(2,1,-3)],[U+.9,s(-13,8.5,6),c.clone().setY(1.6)],[W-.3,s(-4.6,3.1,-3),c.clone()],[G,n.eye,n.target]]),{inscriptions:u,arcs:d,portal:f,nature:p,sound:m,emit:g}=this,_=e=>t=>!t&&m.play(e);return this.#e(),new x({duration:G,cues:[[.1,_(`awaken`)],...w.flatMap((e,t)=>[[B+V*t,_(`leap`)],[B+V*(t+.8),()=>i.querySelectorAll(`.journey li`)[t]?.classList.add(`on`)]]),[H,_(`circuits`)],[H+2.4,()=>i.querySelector(`.journey`)?.classList.add(`gone`)],[U,_(`rumble`)],[W,_(`portal`)],[W+.5,()=>i.querySelector(`.journey-end`)?.classList.add(`on`)]],update:(n,i)=>{l.at(n,X,Z),t(X,Z),r.set(0,0,n>U?-5:0);let o=e(.2,3,n);u.fill.fill(o),u.road.fill(e(1.2,4.2,n)),this.ctx.obelisk.uBeam.value=e(1.6,3.4,n),d.mesh.visible=n>B&&n<H+1.6,w.forEach((e,t)=>d.head[t]=a((n-B)/V-t,0,1)+Math.max(0,(n-B)/V-t-1)*.4);let s=Math.floor((n-B)/V);if(i&&s>=0&&s<w.length)for(let e=this.trail.take(150,i);e>0;e--)d.point(s,a(d.head[s]-Math.random()*.05,0,1),Q),g(Q,$.set(Y(3),Y(3),Y(3)),e%3?le:ue,.7+Math.random()*.9,.1+Math.random()*.14,1.5,.6);S.uCircuit.value=n<H?0:1.5+((n-H)/3.4)**1.8*125,this.mood.set(e(H-.6,W-.4,n));let c=a((n-U)/(W-U-.1),0,1);f.rise(c);let m=n<W?0:Math.exp(-(n-W)*2.6);if(f.shine(e(W-1,W,n),1-(1-a((n-W)/1.3,0,1))**3,m),i&&c>0&&c<.95)for(let e=this.dust.take(9,i);e>0;e--)p.rubble(Q.set(L.x+Y(2),.35,L.z+Y(1.2)),2,.6);i&&m>.2&&this.#t(260*m,i)},done:e=>{this.restore(),o(e)}})}#e(){this.standing=!1,this.ctx.obelisk.beam.visible=!0}restore(){this.standing=!0,this.dusk=K,this.ctx.obelisk.beam.visible=!0,this.arcs.mesh.visible=!1,w.forEach((e,t)=>this.inscriptions.restore(t)),S.uCircuit.value=ce,this.mood.value===0&&this.mood.set(K),this.portal.rise(1),this.portal.shine(1,1,0)}forget(){this.standing=!1,this.dusk=0,this.mood.set(0),this.arcs.mesh.visible=!1,this.ctx.obelisk.beam.visible=!1,S.uCircuit.value=0,this.portal.rise(0),this.portal.shine(0,0,0)}leave({from:t,cam:n,done:r}){let i=(e,t,n)=>new h(e,t,n),a=i(Math.sin(L.rot),0,Math.cos(L.rot)),o=i(L.x,L.y-.1,L.z),s=new T([[0,t.eye,t.target],[.75,o.clone().addScaledVector(a,2.6),o.clone().addScaledVector(a,-3)],[1.25,o.clone().addScaledVector(a,.35),o.clone().addScaledVector(a,-6)]]);return this.sound.play(`pass`),new x({duration:1.25,update:t=>{s.at(t,X,Z),n(X,Z),this.portal.shine(1,1,e(.4,1.25,t))},done:r})}update(e){if(this.portal.look(this.camera),this.standing){if(this.mood.value!==this.dusk){let t=_(this.mood.value,this.dusk,.5,e);this.mood.set(Math.abs(t-this.dusk)<.002?this.dusk:t)}this.calm||this.#t(7,e)}}#t(e,t){for(let n=this.restless.take(e,t);n>0;n--){let t=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*2.1,i=Math.random()<.8?1:-1;Q.set(Math.cos(t)*r,Math.sin(t)*r,.1*i).applyMatrix4(this.portal.group.matrixWorld),$.set(Y(.8),.2+Math.random()*.7,i*(.6+Math.random()*(e>20?5:1.2))).transformDirection(this.portal.group.matrixWorld),$.multiplyScalar(.6+Math.random()*(e>20?5:1)),this.emit(Q,$,de[n%2],1+Math.random()*1.4,.02+Math.random()*.035,-.1,.9)}}},Y=e=>(Math.random()-.5)*2*e,X=new h,Z=new h,Q=new h,$=new h;export{J as Passage};