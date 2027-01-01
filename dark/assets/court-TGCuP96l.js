import{A as a,C,D,E,Ea as i,L as e,M as o,O as s,Oa as I,P,S,T,_ as f,ao as l,b,d,f as g,g as t,ga as A,h,io as N,ir as M,j,k,ka as _,m,p,qt as O,rr as n,u,v,w,x,y,z as r}from"./index-D4hI0Da6.js";import{a as F,c,i as L,n as R,o as z,r as B,s as V,t as H}from"./wilds-BDfCpIT_.js";var U=f.spring+f.rise;function W(e,t,n,r,i){let a=Math.floor((i-r)/.15);for(let i=0;i<a;i++)e.box(t,r+i*.15,n,.075,.185,.026,V.Iron,{turn:i%2?Math.PI/2:0,bevel:.012,shade:1.1})}function G(e,t,n){let{spring:r}=f,{half:i,sill:a,top:o}=S;for(let s=0;s<t;s++){let t=(s+.5)*u;n?(e.within(t,a,-.3,0,()=>R(e,u,r-a+.06,i*2+.1,o-a+.06,.6)),e.face([[t-u/2,0,0],[t+u/2,0,0],[t+u/2,a,0],[t-u/2,a,0]],V.Stone,0,.92),e.box(t,a-.09,-.22,i*2+.44,.13,.62,V.Stone,{bevel:.04,shade:1.15}),e.face([[t-i-.1,a,-.42],[t+i+.1,a,-.42],[t+i+.1,o+.1,-.42],[t-i-.1,o+.1,-.42]],V.Gem)):(e.within(t,0,-.14,0,()=>R(e,u,r+.06,u-1.7,r-.55,.28)),e.face([[t-u/2,0,-.3],[t+u/2,0,-.3],[t+u/2,r,-.3],[t-u/2,r,-.3]],V.Stone,0,.72),e.box(t,0,-.02,u-1.8,.44,.42,V.Stone,{bevel:.035,rough:.008,shade:.95}))}}function K(e,t,n,r){let{spring:i}=f;e.within(t,0,n,0,()=>e.lathe([[.44,0],[.44,.15],[.36,.22],[.27,.32],[.27,i-.42],[.32,i-.36],[.32,i-.28],[.44,i-.05],[.44,i+.06],[0,i+.06]],r?13:9,V.Stone,.98))}function q(e,t,n){let r=f.half*2+.3,i=g.half+.14;for(let i of n)e.within(0,0,t+i,0,()=>R(e,r,U+.1,g.half*2,g.high,.5));let[a,o]=[t+Math.max(...n)+.25,t+Math.min(...n)-.25];for(let t of[-1,1])e.face(t<0?[[-i,0,a],[-i,0,o],[-i,g.high+.3,o],[-i,g.high+.3,a]]:[[i,0,o],[i,0,a],[i,g.high+.3,a],[i,g.high+.3,o]],V.Stone,0,.35);W(e,-2.75,a+.12,0,U-.8),e.box(-2.75,.9,a+.16,.42,.62,.3,V.Iron,{bevel:.03,taper:.1}),e.box(2.68,2.55,a+.1,.34,.34,.26,V.Iron,{bevel:.03}),W(e,3.24,a+.22,2.75,U-.9)}function J(e,t){e.within(h,0,t,0,()=>{e.box(0,0,0,.62,.2,.74,V.Stone,{bevel:.04,rough:.01}),e.box(0,.2,0,.4,.42,.52,V.Stone,{bevel:.035,taper:.08,shade:1.1});for(let t of[-1,1])e.box(t*.11,.6,0,.05,.2,.22,V.Iron,{bevel:.014});e.within(0,.72,0,Math.PI/2,()=>e.lathe([[.045,-.17],[.045,.17]],8,V.Iron),Math.PI/2)})}function Y(e,t,n,r){let i=Math.max(1,Math.round((n-r)/6));for(let a=0;a<i;a++){let[o,s]=[n+(r-n)*a/i,n+(r-n)*(a+1)/i];e.face([[-t,0,o],[t,0,o],[t,0,s],[-t,0,s]],V.Paving)}}function X(e,t,n,r){let i=Math.round((t-n)/u);e.within(-f.half,0,t,Math.PI/2,()=>G(e,i,!0)),e.within(f.half,0,n,-Math.PI/2,()=>G(e,i,!1));let a=Array.from({length:i+1},(e,n)=>t-n*u);F(e,f.half,f.spring,f.rise,t,n,a,.42);for(let t of a)for(let n of[-1,1])K(e,n*(f.half-.06),t,r);Y(e,f.half+.1,t,n)}var Z=[2,4,6,7,9,11].map(e=>e/b.sides*Math.PI*2);function Q(e,t,n=!1){let r=new z(t?233:229,e),i=g.half*2+.22,a=g.high+.2,o=t?9:7;for(let e=0;e<o;e++){let s=(e/(o-1)-.5)*(i-.14);t?r.box(s,.26,0,.052,a-.26,.052,V.Iron,{bevel:.013}):r.box(s,.26,0,.13,a-.26,.09,V.Wood,{bevel:.018,shade:.9+.3*r.rand()}),n||r.within(s,.28,0,Math.PI/4,()=>r.lathe([[0,-.28],[t?.045:.082,.02],[t?.045:.082,.1],[0,.1]],4,V.Iron,1.2))}if(n){r.box(0,.18,0,i,.25,.2,V.Wood,{bevel:.022,shade:.8});for(let e of[.2,.36])for(let t of[-1,1])r.box(0,e,t*.104,i,.05,.016,V.Iron,{bevel:.006,shade:1.1});r.tube([[-i/2+.1,v,0],[i/2-.1,v,0]],()=>.024,8,V.Iron,0,1.3);for(let e of[-1.5,-.78,0,.78,1.5])r.box(e,.004,0,.05,.19,.03,V.Iron,{bevel:.008,shade:1.1})}let s=t?5:6;for(let I=0;I<s;I++){let P=.36+I/(s-1)*(a-.26-.35);for(let e of t?[0]:[-1,1])(!n||I>0)&&r.box(0,P,e*.062,i,t?.06:.11,.034,V.Iron,{bevel:.012,shade:1.1});if(!t&&e)for(let e=0;e<o;e++)for(let t of[-1,1])r.within((e/(o-1)-.5)*(i-.14),P+.055,t*.08,0,()=>r.ball(4,6,V.Iron,e=>e.clone().multiplyScalar(.026)))}return r.build()}m.z;var ee=`
varying vec3 vAt, vN, vHere, vLie;
varying vec4 vPaint;
attribute vec4 paint;
attribute vec3 mark;
uniform vec3 uFrom;
void main() {
    vec3 at = (modelMatrix * vec4(position, 1.0)).xyz, facing = normalize(mat3(modelMatrix) * normal);
    // The picture on a thing goes with it, the light does not.
    vHere = position; vAt = at; vLie = at - uFrom; vN = facing; vPaint = paint;
    ${n}
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,te=`
varying vec3 vAt, vN, vHere, vLie;
varying vec4 vPaint;
uniform vec4 uLamps[7];
uniform float uBurn[7];
const vec3 MOON_IN = vec3(${new N(...t).normalize().toArray().map(e=>e.toFixed(4)).join(`, `)});
${e}
${r}
/** Gold in rgb, and in w how much of it there is. */
vec4 gold(vec3 n, float brush) {
    vec3 sum = vec3(0.0);
    float most = 0.0;
    for (int i = 0; i < 7; i++) {
        if (uBurn[i] < 0.01) continue;
        vec3 to = uLamps[i].xyz - vAt;
        float far = length(to), d = far / uLamps[i].w;
        if (d > 1.0) continue;
        float fall = (1.0 - d) * (1.0 - d) / (0.26 + d * d * 2.6);
        float rings = floor(fall * 5.0 + (brush - 0.5) * 1.5 + 0.5) / 5.0;
        float lit = max(mix(fall, rings, 0.72), 0.0) * (0.12 + 0.88 * smoothstep(-0.12, 0.45, dot(n, to / far) + (brush - 0.5) * 0.5)) * uBurn[i];
        sum += mix(vec3(0.62, 0.105, 0.075), vec3(1.55, 0.86, 0.34), smoothstep(0.06, 0.80, lit)) * lit;
        most += lit;
    }
    return vec4(sum, most);
}
/** How much of the moon comes in at a window and falls on this place. */
float falls(vec3 p) {
    if (p.x < ${(-f.half+.05).toFixed(2)} || p.z < ${(f.to+4).toFixed(1)}) return 0.0;
    vec3 hit = p + MOON_IN * ((${(-f.half).toFixed(2)} - p.x) / MOON_IN.x);
    if (hit.z > ${f.from.toFixed(1)}) return 0.0;
    vec2 w = vec2(mod(hit.z, ${u.toFixed(1)}) - ${(u/2).toFixed(2)}, hit.y);
    // Two lights under one pointed head, with a bar between them.
    float top = ${S.top.toFixed(2)} - w.x * w.x * 2.1;
    float pane = min(min(${S.half.toFixed(2)} - abs(w.x), abs(w.x) - 0.045), min(min(w.y - ${S.sill.toFixed(2)}, top - w.y), abs(w.y - 3.10) - 0.03));
    return smoothstep(-0.012, 0.028, pane);
}
void main() {
    float kind = floor(vPaint.x + 0.5), edge = vPaint.y, seed = vPaint.z;
    vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), a = abs(n), here = vHere;
    float dist = distance(vAt, cameraPosition);
    if (kind == 6.0) {
        gl_FragColor = vec4(0.0006, 0.0005, 0.0018, 0.0);
        return;
    }
    vec2 q = a.y > max(a.x, a.z) ? here.xz : a.x > a.z ? here.zy : here.xy;
    vec3 rock = texture2D(tRock, q / 1.9 + seed * 7.3).rgb, broad = texture2D(tRock, q / 6.1 + seed * 2.1).rgb;
    float brush = rock.b, ink = 1.0, rim = 1.0 - abs(dot(n, v)), gloss = 0.0, line = 0.0;
    if (kind == 4.0) {
        // Glass, with the night behind it.
        float high = (vLie.y - ${S.sill.toFixed(2)}) / ${(S.top-S.sill).toFixed(2)};
        vec2 w = vec2(mod(vLie.z, ${u.toFixed(1)}) - ${(u/2).toFixed(2)}, vLie.y);
        vec3 night = mix(vec3(0.20, 0.17, 0.62), vec3(0.075, 0.055, 0.30), smoothstep(0.15, 0.85, high + (broad.r - 0.5) * 0.8));
        night = mix(night, vec3(0.62, 0.60, 1.35), smoothstep(0.55, 0.62, broad.r * 0.7 + rock.r * 0.3) * 0.6);
        // Panes laid as a net of petals.
        float lead = abs(flowerPetals((w - vec2(0.0, 2.6)) / 0.36)) * 0.36;
        lead = min(lead, min(abs(w.x) - 0.03, abs(w.y - 3.10) - 0.02));
        night *= mix(0.05, 1.0, smoothstep(0.012, 0.024, lead));
        gl_FragColor = vec4(night * vPaint.w * exp(-max(dist - 14.0, 0.0) * 0.012), 0.5);
        return;
    }
    vec3 paint = vec3(0.0), glow = vec3(0.0);
    if (kind == 0.0) {
        paint = mix(vec3(0.150, 0.142, 0.182), vec3(0.196, 0.176, 0.188), step(0.5, seed)) * mix(0.42, 1.0, smoothstep(0.42, 0.48, rock.r)) * (1.0 + 0.40 * smoothstep(0.55, 0.60, broad.r));
        paint *= 1.0 - 0.42 * smoothstep(0.56, 0.62, texture2D(tRock, vec2(q.x / 2.6, q.y / 7.0) + seed).r) * (1.0 - a.y);
        if (a.y < 0.5 && edge < 0.5) {
            float course = here.y / 0.55, k = floor(course), off = fract(q.x / 1.18 + k * 0.618 + 0.08 * sin(k * 5.0));
            float joint = abs(fract(course) - 0.5);
            line = max(smoothstep(0.478, 0.490, joint + (brush - 0.5) * 0.014), smoothstep(0.012, 0.006, min(off, 1.0 - off) + (brush - 0.5) * 0.008));
            paint *= 1.0 - 0.78 * line * smoothstep(24.0, 10.0, dist);
        }
        paint *= 1.0 - 0.7 * smoothstep(0.25, 0.6, rock.g);
    } else if (kind == 12.0) {
        paint = vec3(0.170, 0.158, 0.184) * mix(0.46, 1.0, smoothstep(0.42, 0.48, rock.r)) * (0.75 + 0.5 * smoothstep(0.45, 0.6, broad.r));
        vec2 cell = vec2(vLie.x / 0.98 + 0.5 * mod(floor(vLie.z / 0.74), 2.0), vLie.z / 0.74), f = abs(fract(cell) - 0.5);
        float joint = max(smoothstep(0.476, 0.490, f.x), smoothstep(0.468, 0.486, f.y)), tone = fract(sin(dot(floor(cell), vec2(12.9, 78.2))) * 437.5), brass = 0.0;
        vec2 p = vLie.xz - vec2(${b.x.toFixed(1)}, ${b.z.toFixed(1)});
        float r = length(p);
        if (r < ${(b.radius-.4).toFixed(1)}) {
            // In the round room one star of eight, a point for each of him, in rings that go with the golden ratio.
            float star = starLines(p / 6.6, 8.0, 3.0) * 6.6, rings = min(min(abs(r - 6.6), abs(r - 6.85)), min(abs(r - 2.52), abs(r - 4.08)));
            brass = 1.0 - smoothstep(0.020, 0.038, min(r > 6.6 ? 1.0 : star, rings));
            joint *= step(6.9, r);
            tone = r < 6.6 ? mix(0.35, 0.62, step(0.5, fract(floor(r / 0.8) * 0.5 + 0.25))) : tone;
        } else if (abs(vLie.x) < 1.09 && vLie.z > ${(f.to+3).toFixed(1)}) {
            // Down the middle a chain of rounds with brass let into them, as in the great hall of Highwick.
            float round_ = vLie.z / 2.18;
            vec2 c = vec2(vLie.x, (fract(round_) - 0.5) * 2.18) / 1.02;
            float ring = 1.0 - length(c), star = step(0.5, fract(floor(round_) * 0.5 + 0.25));
            float drawn = ring < 0.0 ? 1.0 : mix(flowerOfLife(c), starLines(c, 8.0, 3.0), star);
            drawn = min(min(drawn, abs(ring)), min(abs(ring - 0.07), (1.09 - abs(vLie.x)) / 1.02));
            brass = 1.0 - smoothstep(0.018, 0.036, drawn);
            tone = ring < 0.0 ? 0.25 : 0.62;
            joint = 0.0;
        }
        // Far off it would only flicker.
        brass *= smoothstep(26.0, 10.0, dist);
        paint *= (0.62 + 0.62 * tone) * (1.0 - 0.80 * joint * smoothstep(26.0, 10.0, dist));
        paint = mix(paint, vec3(0.62, 0.36, 0.11) * (0.7 + 0.5 * brush), brass * step(0.34, rock.r + 0.1));
        gloss = 0.25 + 0.6 * brass;
        edge = 0.0;
        ink = 0.25;
    } else if (kind == 1.0) {
        paint = mix(vec3(0.058, 0.056, 0.086), vec3(0.15, 0.066, 0.046), smoothstep(0.52, 0.60, rock.r));
        gloss = 0.7;
    } else if (kind == 2.0) {
        vec3 grain = texture2D(tRock, vec2(q.x * 1.6, q.y * 0.35) + seed).rgb;
        paint = mix(vec3(0.040, 0.025, 0.024), vec3(0.175, 0.098, 0.062), smoothstep(0.44, 0.56, grain.r)) * (1.0 - 0.7 * grain.g);
    } else {
        // Gold and bronze are drawn: black, one deep tone, and a hard bright shape where they look at the light.
        vec3 r = reflect(-v, n);
        float look = r.y * 0.6 + 0.35 * sin(r.x * 5.0 + seed * 9.0) * r.z + (brush - 0.5) * 0.17;
        vec3 deep = kind == 3.0 ? vec3(0.42, 0.170, 0.022) : vec3(0.20, 0.100, 0.030), pale = kind == 3.0 ? vec3(1.9, 1.10, 0.24) : vec3(0.80, 0.54, 0.20);
        paint = mix(mix(deep * 0.12, deep, smoothstep(-0.32, -0.26, look)), pale, smoothstep(0.10, 0.16, look));
        glow = vec3(1.4, 1.1, 0.7) * smoothstep(0.62, 0.66, look + 0.18 * edge);
        ink = 0.4;
    }
    paint *= vPaint.w;
    vec4 light = gold(n, brush);
    float shadow = getShadowMask();
    float moon = falls(vLie) * shadow * smoothstep(0.02, 0.10, dot(n, MOON_IN) + (brush - 0.5) * 0.10);
    vec3 along = texture2D(tRock, vec2(dot(here, vec3(0.19, 0.17, 0.15)) + seed * 5.0, seed)).rgb;
    float worn = edge * smoothstep(0.40, 0.52, along.r * 0.62 + brush * 0.38) * (0.35 + 1.2 * smoothstep(0.40, 0.62, along.b));
    // Enough to read the hall by where no lamp reaches: a cold light from the windows, and the faces that look up have more of it.
    vec3 col = paint * mix(vec3(0.052, 0.045, 0.112), vec3(0.132, 0.118, 0.244), smoothstep(-0.3, 0.9, n.y * 0.55 + n.x * 0.45 + (brush - 0.5) * 0.5));
    col += paint * light.rgb * 1.35;
    col += paint * vec3(1.05, 1.12, 2.25) * moon;
    // He carries one himself.
    col += lamps((viewMatrix * vec4(vAt, 1.0)).xyz, normalize((viewMatrix * vec4(n, 0.0)).xyz), paint, brush) * 0.9;
    col += vec3(1.0, 0.62, 0.30) * worn * min(light.w * 0.34, 0.55) * vPaint.w + vec3(0.050, 0.048, 0.125) * worn * vPaint.w;
    col += glow * min(light.w * 1.2 + 0.04, 1.0);
    // Iron and polished stone keep a cold edge, so that a gate is seen against the dark behind it.
    col += (vec3(0.075, 0.070, 0.19) + light.rgb * 0.30) * gloss * smoothstep(0.62, 0.72, rim + (brush - 0.5) * 0.4);
    float gone = 1.0 - exp(-max(dist - 8.0, 0.0) * 0.020);
    col = mix(col, vec3(0.0065, 0.0050, 0.0200), gone);
    gl_FragColor = vec4(col, ink * smoothstep(34.0, 16.0, dist));
}`,ne=class{lamps=Array.from({length:7},()=>new l(0,-1e4,0,1));burn=Array.from({length:7},()=>0);material;constructor(e,t){this.material=M(e,{uLamps:{value:this.lamps},uBurn:{value:this.burn},uFrom:{value:t}},ee,te)}},re=.55,[$,ie]=[.21,.17],ae=class{group=new A;solid=[];gates=[new j(a),new j(k)];grille=0;tall=1.98;age=56;shone=0;paint;parts=[];hangs;behind;wheels;arms;lamps=[];before=0;constructor(e,t,n,r){this.group.position.set(d.x,0,d.z),this.group.visible=!1,this.paint=new ne(e,this.group.position);let i=(e,t=0,n=0,r=0)=>{let i=new _(e,this.paint.material);return i.position.set(t,n,r),i.receiveShadow=!0,this.group.add(i),i},a=(e,t,n)=>{this.parts.push({mesh:i(e),z0:t,z1:n})};a(function(e){let t=new z(211,e);X(t,0,p[0].at,e),Y(t,f.half,f.from+.4,0),t.within(0,0,f.from,Math.PI,()=>{R(t,f.half*2+.3,U+.1,2.5,3.5,.5);for(let e=0;e<8;e++)t.box(-1.12+e*.32,0,-.18,.305,3.45,.1,V.Wood,{bevel:.012,rough:.004,shade:.85+.3*t.rand()});for(let e of[.55,1.75,2.75])t.box(0,e,-.1,2.46,.11,.05,V.Iron,{bevel:.014});t.box(0,1.28,-.06,2.7,.16,.12,V.Wood,{bevel:.02,shade:1.3})});for(let e of[-1,1])t.face(e<0?[[-f.half,0,f.from],[-f.half,0,0],[-f.half,U,0],[-f.half,U,f.from]]:[[f.half,0,0],[f.half,0,f.from],[f.half,U,f.from],[f.half,U,0]],V.Stone,0,.6);t.face([[-f.half,U,0],[f.half,U,0],[f.half,U,f.from],[-f.half,U,f.from]],V.Stone,0,.3);for(let e of[...C,...x.filter(e=>e.z>p[0].at)])B(t,e.x,0,e.z,e.side);return J(t,p[0].lever),L(t,y[0]),q(t,p[0].at,[.5,-.5]),t.build()}(r),f.from,p[0].at),a(function(e){let t=new z(223,e),n=p[0].at,r=n-u*6;X(t,n,r,e);for(let e of x.filter(e=>e.z<n))B(t,e.x,0,e.z,e.side);J(t,p[1].lever),L(t,y[1]),q(t,p[1].at,[.5,-.51,-1.53]);let[i,a]=[p[1].at-1.7,b.z+b.radius-.4],{half:o,high:s}=g;return Y(t,o+.1,r,a),t.face([[-o,0,i],[-o,0,a],[-o,s,a],[-o,s,i]],V.Stone,0,.7),t.face([[o,0,a],[o,0,i],[o,s,i],[o,s,a]],V.Stone,0,.7),t.face([[-o,s,i],[-o,s,a],[o,s,a],[o,s,i]],V.Stone,0,.4),t.build()}(r),p[0].at,b.z+b.radius),a(function(e){let t=new z(227,e),{radius:n,sides:r,tall:i}=b,a=2*n*Math.tan(Math.PI/r),o=[5.4,3.95,3.05];return t.within(b.x,0,b.z,0,()=>{let e=n/Math.cos(Math.PI/r)+.9;for(let s=0;s<r;s++){let[I,P]=[s/r*Math.PI*2,(s+1)/r*Math.PI*2];for(let[r,i]of[[0,n*.6],[n*.6,e]]){let e=[[Math.sin(I)*r,0,Math.cos(I)*r],[Math.sin(I)*i,0,Math.cos(I)*i],[Math.sin(P)*i,0,Math.cos(P)*i],[Math.sin(P)*r,0,Math.cos(P)*r]];t.face(r===0?e.slice(0,3):e,V.Paving)}t.within(Math.sin(I)*n,0,Math.cos(I)*n,I+Math.PI,()=>{let e=0;o.forEach((n,r)=>{let i=1-r*.2,o=s===0&&r===0;t.within(0,e,0,0,()=>{R(t,a+.05,n,o?g.half*2:a-1.5,o?g.high:n-.8,.5,i),o||t.face([[-a/2,0,-.62],[a/2,0,-.62],[a/2,n,-.62],[-a/2,n,-.62]],V.Stone,0,.5*i)}),e+=n,t.box(0,e-.24,-.02,a+.1,.24,.42,V.Stone,{bevel:.05,shade:1.1-r*.2})})}),t.face([[0,i,0],[Math.sin(P)*13,i,Math.cos(P)*13],[Math.sin(I)*13,i,Math.cos(I)*13]],V.Stone,0,.25)}for(let e of Z)t.within(Math.sin(e)*(n-.24),0,Math.cos(e)*(n-.24),e+Math.PI/2,()=>B(t,0,0,0,-1))}),L(t,y[2]),t.within(b.bell.x,0,b.bell.z,.5,()=>{for(let e of[-1,1])t.box(e*.42,0,0,.12,2.15,.12,V.Wood,{bevel:.016});t.box(0,2.1,0,1.16,.13,.15,V.Wood,{bevel:.02}),t.lathe([[.02,1.99],[.02,2.12]],6,V.Iron),t.lathe([[.235,1.46],[.245,1.48],[.2,1.6],[.165,1.78],[.135,1.92],[.06,1.99],[0,2]],17,V.Bronze),t.lathe([[0,1.44],[.035,1.46],[.035,1.51],[.012,1.56],[.012,1.9]],7,V.Iron)}),t.build()}(r),b.z+b.radius,b.z-b.radius);let o=function(e){let t=new z(239,e),n=Array.from({length:35},(e,t)=>[Math.cos(t/34*Math.PI*2)*.56,Math.sin(t/34*Math.PI*2)*.56,0]);t.tube(n,()=>.045,6,V.Iron,0,1.2);for(let e=0;e<8;e++){let n=e/8*Math.PI*2;t.bar([0,0,0],[Math.cos(n)*.55,Math.sin(n)*.55,0],.055,.04,V.Wood),t.bar([Math.cos(n+.2)*.58,Math.sin(n+.2)*.58,0],[Math.cos(n+.2)*.68,Math.sin(n+.2)*.68,0],.05,.05,V.Iron,.3)}return t.within(0,0,0,0,()=>t.lathe([[0,-.09],[.1,-.09],[.1,.09],[0,.09]],10,V.Iron,1.2),Math.PI/2),t.build()}(r),s=function(e){let t=new z(241,e);return t.bar([0,-.12,0],[0,.78,0],.052,.052,V.Iron,.2,.013),t.within(0,.78,0,0,()=>t.ball(6,9,V.Bronze,e=>e.clone().multiplyScalar(.062))),t.build()}(r);this.hangs=p.map(({at:e},t)=>i(Q(r,!1,t===1),0,0,e)),this.behind=i(Q(r,!0),0,0,m.z),this.wheels=p.map(({at:e})=>i(o,2.68,2.72,e+1.02)),this.arms=p.map(({lever:e})=>i(s,h,.72,e));let P=(e,n,r,i,a,o)=>{let s=new N(d.x+e,n,d.z+r);this.lamps.push({at:s,fire:t.add(s,i,0,!1),reach:a,lit:o,glow:+!!o})},S=H.high+.1;for(let e of C)P(e.x-e.side*.16,S,e.z,ie,5.6,!1);for(let e of x)P(e.x-e.side*.16,S,e.z,$,8.4,!0);for(let e of Z)P(b.x+Math.sin(e)*(b.radius-.4),S,b.z+Math.cos(e)*(b.radius-.4),$,9.5,!0);for(let{lever:e}of p)this.solid.push({x:d.x+h,z:d.z+e,r:.34});for(let{x:e,z:t}of y)this.solid.push({x:d.x+e,z:d.z+t,r:.28});this.solid.push({x:d.x+b.bell.x,z:d.z+b.bell.z,r:.45});for(let{mesh:{geometry:e}}of this.parts){let t=e.boundingSphere;if(!t)continue;let r=null,i=e.getAttribute(`paint`);n.add(()=>r??=new O(e,1,e=>c(i.getX(e)),1/0,t.center),new I().setPosition(t.center.x+d.x,t.center.y,t.center.z+d.z),t.radius)}this.show(0)}rests=y.map(({x:e,z:t})=>new N(d.x+e,1.36,d.z+t));held=null;holds=w;height(){return 0}within(e,t,n){let r=s(e-d.x,t-d.z,n);return this.gates.forEach((e,t)=>{e.bars(this.tall)&&(r.z=D(r.z,(p[t]??p[0]).at,n,Math.min(1,(this.tall-e.up)/.45)))}),this.grille<this.tall&&(r.z=r.z<m.z?D(r.z,m.z,n):Math.max(r.z,p[1].at+.01)),{x:r.x+d.x,z:r.z+d.z}}open(e,t,n){return E(e-d.x,t,n-d.z)}reset(){for(let e of this.gates)e.reset();this.grille=0}show(e){this.gates.forEach((t,n)=>{let[r,i,a]=[this.hangs[n],this.wheels[n],this.arms[n]];if(!r||!i||!a)return;r.position.y=t.up,i.rotation.z=-t.up/.56;let o=t.state===`shut`?re:-.55;a.rotation.x+=(o-a.rotation.x)*(e===0?1:1-Math.exp(-e*(o<0?12:2.5)))}),this.behind.position.y=Math.min(o,this.grille)}update(e,t,n){let r=Math.min(.1,Math.max(0,e-this.before)),a=t.z-d.z;this.before=e,this.show(r);for(let{mesh:e,z0:t,z1:n}of this.parts)e.visible=a<t+40&&a>n-60;P.forEach(({age:e},t)=>{let n=this.lamps[t];n&&(n.lit=e===this.age)});let o=[];for(let e of this.lamps)e.glow+=(+!!e.lit-e.glow)*(1-Math.exp(-r*5)),e.fire.lit=e.glow>.25,e.glow>.01&&o.push({lamp:e,d:Math.hypot(e.at.x-t.x,e.at.z-t.z)});o.sort((e,t)=>e.d-t.d);let{lamps:s,burn:I}=this.paint,S=o[7]?.d??60;for(let t=0;t<7;t++){let n=o[t];I[t]=n?n.lamp.glow*(.96+.05*Math.sin(e*8.3+n.lamp.at.z*2.1)+.03*Math.sin(e*19+n.lamp.at.x))*i.smoothstep(S-n.d,0,5):0,n&&s[t]?.set(n.lamp.at.x,n.lamp.at.y+.1,n.lamp.at.z,n.lamp.reach)}this.shone=Math.max(T(t.x-d.x,1.3,a),.6*T(t.x-d.x,.6,a));let f=o[0];if(!f)return;if(this.held){n.position.copy(this.held).sub(this.group.position),n.intensity=5.2;return}let l=f.lamp.glow*i.smoothstep(f.lamp.reach+.5-f.d,0,5);n.position.copy(f.lamp.at).sub(this.group.position),n.position.y+=.4,n.intensity=5.2*l}leave(){for(let e of this.lamps)e.fire.lit=!1}};export{ae as Court};