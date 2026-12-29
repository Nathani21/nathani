// Draws the character with WebGL2: soft key light with shadows, clay-like skin, fuzzy hair, cloth.
// No animation decisions here; it draws whatever bones and mouth shape it is given.

import { lookAt, mul, ortho, perspective } from './mat4';
import type { Vec3 } from './mat4';
import { MOUTH_VERTICES, mouthIndices, writeMouth } from './mouth';
import { BONE_COUNT, EYE, LENS, MAT, MOUTH_Y, STRIDE } from './sculpt';
import type { Model } from './sculpt';
import type { Drawable } from './character';

/** What the canvas shows, in model units at the character's depth */
export const VIEW = { width: 5.2, height: 4.45, centerY: -0.52, distance: 13 } as const;
const LIGHT: Vec3 = [-0.52, 0.72, 0.86];
const SHELLS = 11;

const SKINNING = `
uniform mat4 uBones[${BONE_COUNT}];
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aMat;
layout(location=3) in vec3 aBones;
mat4 skin(){ return uBones[int(aBones.x)]*(1.-aBones.z)+uBones[int(aBones.y)]*aBones.z; }
`;

const VERT = `#version 300 es
precision highp float;
${SKINNING}
uniform mat4 uCamera, uShadow;
uniform float uShell;
uniform vec4 uMouth; // wide, open, smile, smirk
out vec3 vRest, vWorld, vNormal, vRaw;
out vec4 vLight;
flat out int vMat;
out float vAo;
void main(){
  mat4 m = skin();
  vec3 p = aPos;
  int mat = int(aMat.x + .5);
  bool lips = mat == ${MAT.lips} || mat == ${MAT.mouth};
  if((mat == ${MAT.skin} || lips) && aBones.x == 1. && p.z > .2){
    // Cheeks lift when smiling, and carry the corners of the mouth with them
    float lift = clamp(uMouth.z * 9., 0., 1.);
    vec2 c = vec2(abs(p.x) - .5, p.y + .36);
    p += vec3(sign(p.x) * .03, .035, .075) * lift * exp(-dot(c, c) * 14.);
    // The chin drops when the mouth opens; the lips already include that
    if(!lips) p.y -= uMouth.y * .34 * (1. - smoothstep(-.95, -.62, p.y)) * smoothstep(.0, .5, p.z);
  }
  if(uShell > 0.){
    // Fuzz on the curls, shorter toward the hairline (aBones.z)
    p += (aNormal + vec3(0., .25, 0.) * uShell) * uShell * .03 * aBones.z;
  }
  vRest = aPos;
  vRaw = aNormal;
  vec4 w = m * vec4(p, 1.);
  vWorld = w.xyz;
  vNormal = mat3(m) * aNormal;
  vLight = uShadow * vec4(w.xyz + normalize(vNormal) * .03, 1.);
  vMat = mat;
  vAo = aMat.y;
  gl_Position = uCamera * w;
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vRest, vWorld, vNormal, vRaw;
in vec4 vLight;
flat in int vMat;
in float vAo;
uniform sampler2DShadow uShadowMap;
uniform vec3 uEye, uLight;
uniform vec2 uGaze;
uniform vec4 uMouth;
uniform float uShell;
out vec4 color;

float hash(vec3 p){ p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
float shadow(float soft){
  vec3 p = vLight.xyz * .5 + .5;
  if(p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return 1.;
  float s = 0.;
  for(int i = -2; i <= 2; i++) for(int j = -2; j <= 2; j++) s += texture(uShadowMap, vec3(p.xy + vec2(i, j) * soft, p.z - .003));
  return s / 25.;
}
/** A thin line at x = at, antialiased */
float line(float x, float at, float w){ float d = abs(x - at) - w, a = fwidth(x) * .75 + 1e-5; return 1. - smoothstep(-a, a, d); }

/** Fills a shape given its distance, antialiased */
float ink(float d){ float a = fwidth(d) * .75 + 1e-5; return 1. - smoothstep(-a, a, d); }
float bar(vec2 p, vec2 c, vec2 h){ vec2 q = abs(p - c) - h; return max(q.x, q.y); }
float stroke(vec2 p, vec2 a, vec2 b, float w){ p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)) - w; }

void main(){
  vec3 N = normalize(vNormal), V = normalize(uEye - vWorld), L = normalize(uLight);
  // Seen from behind (inside a cuff). Not right at the outline, where a bent elbow would flicker.
  if(!gl_FrontFacing && dot(N, V) < -.3) N = -N;
  vec3 albedo = vec3(.5), wrap = vec3(.12);
  float rough = .6, spec = .25, sheen = 0., ao = vAo, sh = 1., glow = 0.;

  if(vMat == ${MAT.skin} || vMat == ${MAT.lid}){
    albedo = lin(vec3(.545, .375, .285));
    float grain = noise(vRest * 9.) - .5;
    albedo *= 1. + grain * .09;
    if(vMat == ${MAT.lid}){
      // Shaded lids with a dark lash line along the edge
      albedo *= .86;
      albedo = mix(albedo, vec3(.012, .008, .007), 1. - smoothstep(.012, .03, vRest.y - ${EYE.y}));
      if(vRest.y < ${EYE.y}) albedo = lin(vec3(.47, .315, .24));
    }
    else if(vRest.y > -1.1 && vRest.z > .4){
      // A touch more colour on the nose and cheeks
      float blush = exp(-dot(vRest.xy - vec2(0., -.23), vRest.xy - vec2(0., -.23)) * 26.) * .7
        + exp(-dot(vec2(abs(vRest.x) - .5, vRest.y + .3), vec2(abs(vRest.x) - .5, vRest.y + .3)) * 11.) * .55;
      albedo = mix(albedo, albedo * vec3(1.16, .9, .84), blush);
    }
    wrap = vec3(.5, .3, .22); rough = .58; spec = .3;
  } else if(vMat == ${MAT.eye}){
    vec3 c = vec3(sign(vRest.x) * ${EYE.x}, ${EYE.y}, ${EYE.z});
    vec3 d = normalize(vRest - c);
    // Both eyes turn in very slightly, which gives him a focused look
    float gx = uGaze.x - sign(vRest.x) * .1, gy = uGaze.y;
    vec3 g = vec3(sin(gx) * cos(gy), sin(gy), cos(gx) * cos(gy));
    float a = acos(clamp(dot(d, g), -1., 1.)), e = fwidth(a) + 1e-5;
    // Dark brown iris, lighter toward the bottom, with a darker rim
    vec3 iris = mix(vec3(.05, .022, .011), vec3(.15, .066, .028), smoothstep(-.05, .2, dot(d - g, vec3(.35, -1., 0.))));
    iris *= .85 + .3 * noise(vec3(atan(d.y - g.y, d.x - g.x) * 7., a * 6., 1.));
    iris = mix(iris, vec3(.012, .007, .005), smoothstep(.36, .45, a));
    albedo = mix(vec3(.76, .73, .69), iris, 1. - smoothstep(.45 - e, .45 + e, a));
    albedo = mix(albedo, vec3(.004), 1. - smoothstep(.25 - e, .25 + e, a));
    vec3 h = normalize(g + vec3(-.17, .2, 0.));
    glow = (1. - smoothstep(.085 - e, .085 + e, acos(clamp(dot(d, h), -1., 1.)))) * .95;
    vec3 h2 = normalize(g + vec3(.2, -.2, 0.));
    glow += (1. - smoothstep(.04 - e, .04 + e, acos(clamp(dot(d, h2), -1., 1.)))) * .35;
    ao *= mix(1., .62, smoothstep(.02, .24, vRest.y - ${EYE.y}));
    wrap = vec3(.45); rough = .16; spec = .5;
  } else if(vMat == ${MAT.hair}){
    vec3 p = vRest * 78.;
    vec3 cell = floor(p + noise(vRest * 30.) * 1.5);
    float r = hash(cell), h = uShell;
    if(h > 0. && (r < h * .9 + .08 || length(fract(p + noise(vRest * 30.) * 1.5) - .5) > .92 - h * .42)) discard;
    albedo = mix(.25, 1., vAo) * mix(lin(vec3(.085, .066, .06)), lin(vec3(.25, .19, .165)), h * .75 + r * .1);
    ao *= mix(.75, 1., h);
    N = normalize(N + (vec3(hash(cell + 3.), hash(cell + 7.), hash(cell + 11.)) - .5) * .4);
    rough = .7; spec = .16; wrap = vec3(.35); sheen = .22;
  } else if(vMat == ${MAT.brow}){
    // Short hairs that sweep outward
    float hairs = noise(vec3(abs(vRest.x) * 26. + vRest.y * 60., vRest.y * 95. - abs(vRest.x) * 45., vRest.z * 20.));
    albedo = lin(vec3(.17, .12, .1)) * (.45 + 1.1 * hairs);
    N = normalize(N + vec3(0., hairs - .5, 0.) * .9);
    rough = .8; spec = .1; sheen = .15; wrap = vec3(.3);
  } else if(vMat == ${MAT.jacket} || vMat == ${MAT.rib} || vMat == ${MAT.sleeve}){
    // Varsity jacket, all black: wool body, leather sleeves, ribbing with white stripes, snaps and an N
    vec3 wool = lin(vec3(.15, .15, .165)), white = lin(vec3(.92, .92, .91));
    if(vMat == ${MAT.jacket}){
      albedo = wool * (.88 + .24 * noise(vRest * 70.));
      if(vRest.z > 0.){
        // The front edge, with a row of snaps beside it
        albedo *= 1. - .75 * line(vRest.x, 0., .006);
        float snap = length(vec2(vRest.x - .075, mod(vRest.y + .2, .34) - .17)) - .032;
        albedo = mix(albedo, white, ink(snap));
        vec2 n = (vRest.xy - vec2(.76, -2.27)) / .13;
        float letter = min(min(bar(n, vec2(-.62, 0.), vec2(.2, 1.)), bar(n, vec2(.62, 0.), vec2(.2, 1.))), stroke(n, vec2(-.6, .82), vec2(.6, -.82), .2));
        letter = max(letter, abs(n.y) - 1.);
        albedo = mix(albedo, lin(vec3(.70, .10, .08)), ink(letter - .16));
        albedo = mix(albedo, white, ink(letter));
      }
      rough = .9; spec = .05; sheen = .45; wrap = vec3(.2);
      N = normalize(N + (vec3(noise(vRest * 60.), noise(vRest * 60. + 9.), .5) - .5) * .3);
    } else if(vMat == ${MAT.sleeve} && vRest.y > -1.48){
      // Leather is smoother than wool, so it catches the light
      albedo = wool * (.94 + .12 * noise(vRest * 25.));
      float grain = noise(vRest * 55.);
      N = normalize(N + (vec3(grain, noise(vRest * 55. + 9.), .5) - .5) * .06);
      rough = .66; spec = .22; wrap = vec3(.28);
    } else {
      float t = vMat == ${MAT.rib} ? atan(vRest.x, vRest.z + .14) * 26. : atan(vRest.x, vRest.z) * 12.;
      float h = vMat == ${MAT.rib} ? vRest.y + 1.54 + .3 * (vRest.z + .14) - .045 : vRest.y + 1.56;
      albedo = mix(wool, white, line(abs(h), .035, .012));
      albedo *= .8 + .3 * smoothstep(-.4, .6, sin(t * 2.));
      rough = .9; spec = .05; sheen = .3; wrap = vec3(.2);
    }
    N = normalize(N + (vec3(noise(vRest * 4.5), noise(vRest * 4.5 + 9.), .5) - .5) * .24);
  } else if(vMat == ${MAT.frame}){
    albedo = vec3(.012, .012, .014); rough = .22; spec = .75;
  } else if(vMat == ${MAT.metal}){
    albedo = vec3(.42, .43, .45); rough = .25; spec = 1.6;
  } else if(vMat == ${MAT.lips}){
    // The upper lip is a little darker
    albedo = lin(mix(vec3(.535, .325, .285), vec3(.45, .275, .24), smoothstep(-.02, .03, vRest.y - ${MOUTH_Y.toFixed(2)}))) * (.92 + .16 * noise(vRest * vec3(60., 12., 12.)));
    albedo = mix(albedo * vec3(.72, .66, .66), albedo, smoothstep(-.3, .8, vRaw.z));
    rough = .38; spec = .42; wrap = vec3(.45, .25, .2);
  } else if(vMat == ${MAT.mouth}){
    float s = vRaw.x, fromTop = vRaw.y, fromLow = vRaw.z;
    albedo = mix(lin(vec3(.36, .19, .17)), vec3(.028, .008, .008), smoothstep(.01, .05, uMouth.y));
    float e = fwidth(fromTop) + 1e-5;
    float tongue = smoothstep(.0, .02, uMouth.y * .34 - fromLow + .012 * cos(s * 6.) - abs(s) * .045);
    albedo = mix(albedo, lin(vec3(.62, .27, .26)), tongue * smoothstep(.04, .08, uMouth.y) * smoothstep(.18, .26, uMouth.x));
    float row = .082 * (1. - .35 * s * s), teeth = (1. - smoothstep(row - e, row + e, fromTop)) * (1. - smoothstep(.8, .92, abs(s)));
    float gaps = 1. - .22 * line(abs(fract(s * uMouth.x / .088 + .5) - .5) * .088, 0., .0022) ;
    // An "o" shows no teeth
    teeth *= smoothstep(.15, .22, uMouth.x) * smoothstep(.015, .04, uMouth.y);
    albedo = mix(albedo, vec3(.8, .77, .7) * gaps, teeth);
    ao = mix(1., mix(.75, 1., smoothstep(.0, .05, fromTop)) * smoothstep(-.01, .035, min(fromTop, fromLow + .015)), smoothstep(.01, .05, uMouth.y));
    N = normalize(N * 0. + V + vec3(0., .25, .25)); rough = .3; spec = .3; sh = 1.;
    
  }

  // Shadows on cloth are wider and fainter: on black, a sharp one just looks like a stain
  bool cloth = vMat >= ${MAT.sleeve};
  if(vMat != ${MAT.mouth}) sh = shadow(cloth ? .009 : .0034);
  if(cloth) sh = mix(1., sh, .55);
  float nl = dot(N, L), nv = max(dot(N, V), 0.);
  vec3 diffuse = clamp((nl + wrap) / (1. + wrap), 0., 1.);
  // Shadow edges warm up on skin, where light bleeds through
  vec3 soft = mix(vec3(sh), pow(vec3(max(sh, .001)), vec3(.55, .9, 1.)), step(.4, wrap.r));
  vec3 aoTint = pow(vec3(clamp(ao, 0.03, 1.)), mix(vec3(1.1), vec3(.75, 1.05, 1.15), step(.4, wrap.r)));
  vec3 ambient = mix(vec3(.42, .37, .36), vec3(.70, .72, .76), N.y * .5 + .5) * aoTint;
  float fill = max(dot(N, normalize(vec3(.85, .1, .6))), 0.);
  vec3 lit = albedo * (diffuse * soft * vec3(1.42, 1.36, 1.28) * mix(1., ao, .35) + ambient * .56 + fill * vec3(.24, .25, .30) * ao);

  vec3 H = normalize(L + V);
  float m = 2. / (rough * rough * rough * rough) - 1.;
  float fres = .04 + .96 * pow(1. - max(dot(H, V), 0.), 5.);
  lit += spec * fres * (m + 8.) * .11 * pow(max(dot(N, H), 0.), m) * max(nl, 0.) * sh * 1.6;
  // Two softboxes reflected in shiny things
  vec3 R = reflect(-V, N);
  float box = smoothstep(.72, .92, dot(R, normalize(vec3(-.6, .75, .5)))) + .5 * smoothstep(.80, .95, dot(R, normalize(vec3(.9, .35, .35))));
  lit += box * spec * (1. - rough) * (.10 + .5 * pow(1. - nv, 4.)) * mix(ao, 1., .3);
  // Rim light keeps him readable on the dark page
  float rim = pow(1. - nv, 3.2) * smoothstep(-.35, .6, N.y + abs(N.x) * .5);
  lit += rim * (albedo * .9 + .035) * mix(ao, 1., .3) * (wrap.r == .1 ? .25 : 1.1);
  lit += sheen * pow(1. - nv, 2.5) * albedo * 1.6;
  lit += glow;

  lit = lit * (1. + lit * .12) / (1. + lit * .30);
  color = vec4(pow(clamp(lit, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

const SHADOW_VERT = `#version 300 es
precision highp float;
${SKINNING}
uniform mat4 uShadow;
void main(){ gl_Position = uShadow * skin() * vec4(aPos, 1.); }`;
const SHADOW_FRAG = `#version 300 es
precision mediump float;
void main(){}`;

const LENS_VERT = `#version 300 es
precision highp float;
uniform mat4 uCamera, uHead;
layout(location=0) in vec2 aCorner;
uniform float uSide;
out vec2 vAt;
void main(){
  vAt = aCorner * vec2(${LENS.hx}, ${LENS.hy});
  float x = uSide * ${LENS.x} + vAt.x;
  gl_Position = uCamera * uHead * vec4(x, ${LENS.y} + vAt.y, 1.05 - .2 * x * x, 1.);
}`;
const LENS_FRAG = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uTurn;
out vec4 color;
void main(){
  vec2 q = abs(vAt) - vec2(${LENS.hx}, ${LENS.hy}) + ${LENS.r};
  if(length(max(q, 0.)) - ${LENS.r} > 0.) discard;
  // A diagonal glare that slides as the head turns
  float d = vAt.x + vAt.y * .75 + .1 + uTurn.x * .5;
  float a = (1. - smoothstep(.045, .055, abs(d))) * .17 + (1. - smoothstep(.010, .016, abs(d - .1))) * .13;
  a = a * smoothstep(-.25, .15, vAt.y) + .025;
  color = vec4(vec3(a), a);
}`;

function program(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type);
    if (!s) throw new Error('Could not create a shader');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader error');
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'Link error');
  return p;
}

function uniforms(gl: WebGL2RenderingContext, p: WebGLProgram): (name: string) => WebGLUniformLocation | null {
  const cache = new Map<string, WebGLUniformLocation | null>();
  return (name) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    return cache.get(name) ?? null;
  };
}

export type Renderer = { draw: (d: Drawable) => void; resize: (width: number, height: number) => void };

/** Returns null when the browser has no WebGL2, so the page can keep its flat illustration */
export function createRenderer(canvas: HTMLCanvasElement, model: Model): Renderer | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const main = program(gl, VERT, FRAG);
  const shade = program(gl, SHADOW_VERT, SHADOW_FRAG);
  const lens = program(gl, LENS_VERT, LENS_FRAG);
  const [u, us, ul] = [uniforms(gl, main), uniforms(gl, shade), uniforms(gl, lens)];

  // The mouth lives at the end of the same buffers and is rewritten every frame
  const bodyVertices = model.vertices.length / STRIDE;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, (bodyVertices + MOUTH_VERTICES) * STRIDE * 4, gl.DYNAMIC_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, model.vertices);
  [[3, 0], [3, 3], [2, 6], [3, 8]].forEach(([size, at], i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, at * 4);
  });
  const mouth = mouthIndices(bodyVertices);
  const indices = new Uint32Array(model.indices.length + mouth.length);
  indices.set(model.indices);
  indices.set(mouth, model.indices.length);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const mouthData = new Float32Array(MOUTH_VERTICES * STRIDE);

  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  // A strip of segments, so each lens can follow the curve of the frame
  const strip: number[] = [];
  for (let i = 0; i <= 12; i++) strip.push(i / 6 - 1, -1, i / 6 - 1, 1);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const SIZE = 1024;
  const depth = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
  for (const [k, v] of [
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const eye: Vec3 = [0, VIEW.centerY + 0.25, VIEW.distance];
  const at: Vec3 = [0, VIEW.centerY, 0];
  const camera = mul(perspective(2 * Math.atan(VIEW.height / 2 / VIEW.distance), VIEW.width / VIEW.height, 4, 24), lookAt(eye, at));
  const sun: Vec3 = [LIGHT[0] * 6, LIGHT[1] * 6 - 0.8, LIGHT[2] * 6];
  const shadow = mul(ortho(2.9, 1, 14), lookAt(sun, [0, -0.8, 0]));
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    resize(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    },
    draw(d) {
      writeMouth(mouthData, d.mouth, model.face);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, bodyVertices * STRIDE * 4, mouthData);

      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shade);
      gl.uniformMatrix4fv(us('uBones'), false, d.bones);
      gl.uniformMatrix4fv(us('uShadow'), false, shadow);
      gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_INT, 0);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(main);
      gl.uniformMatrix4fv(u('uBones'), false, d.bones);
      gl.uniformMatrix4fv(u('uCamera'), false, camera);
      gl.uniformMatrix4fv(u('uShadow'), false, shadow);
      gl.uniform3fv(u('uEye'), eye);
      gl.uniform3fv(u('uLight'), LIGHT);
      gl.uniform2fv(u('uGaze'), d.gaze);
      gl.uniform4f(u('uMouth'), d.mouth.wide, d.mouth.open, d.mouth.smile, d.mouth.smirk);
      gl.uniform1f(u('uShell'), 0);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
      for (let i = 1; i <= SHELLS; i++) {
        gl.uniform1f(u('uShell'), i / SHELLS);
        gl.drawElements(gl.TRIANGLES, model.hair.count, gl.UNSIGNED_INT, model.hair.start * 4);
      }

      gl.useProgram(lens);
      gl.bindVertexArray(quad);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.uniformMatrix4fv(ul('uCamera'), false, camera);
      gl.uniformMatrix4fv(ul('uHead'), false, d.bones.subarray(16, 32));
      gl.uniform2f(ul('uTurn'), d.bones[24], d.bones[25]);
      for (const side of [-1, 1]) {
        gl.uniform1f(ul('uSide'), side);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 26);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
