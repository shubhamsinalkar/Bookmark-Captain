import { paintCard, paintWithFont } from './paint-card';
import { SAVES } from './saves';

/** Every card's picture lives in one square texture, four tiles across. */
const TILES = 4;
const TILE = 512;
export const CARD_WIDTH = 440 / TILE;
export const CARD_HEIGHT = 480 / TILE;

/** The camera's lens: larger is more zoomed in. */
export const LENS = 1.55;

/** One card to draw. */
export interface CardInstance {
  x: number;
  y: number;
  /** Distance from the camera. */
  depth: number;
  tiltX: number;
  tiltY: number;
  roll: number;
  size: number;
  /** Which picture, an index into `SAVES`. */
  tile: number;
  /** 0 is invisible, 1 fully lit. */
  light: number;
  blur: number;
}
const FLOATS = 10;

const VERTEX = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 rotation;
layout(location=2) in vec4 look; // size, tile, light, blur
uniform vec2 screen;
uniform float lens;
out vec2 uv;
flat out vec2 cell;
out float light;
out float blur;
out float sheen;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 v = vec3((q - .5) * look.x, 0.);
  float a = rotation.x, b = rotation.y, c = rotation.z;
  v.xy = mat2(cos(c), sin(c), -sin(c), cos(c)) * v.xy;
  v = vec3(v.x * cos(b) + v.z * sin(b), v.y, -v.x * sin(b) + v.z * cos(b));
  v = vec3(v.x, v.y * cos(a) - v.z * sin(a), v.y * sin(a) + v.z * cos(a));
  v += position;
  gl_Position = vec4(v.x * lens * screen.y / screen.x, -v.y * lens, 0., max(v.z, .01));
  uv = q;
  cell = vec2(mod(look.y, 4.), floor(look.y / 4.));
  light = look.z;
  blur = look.w;
  sheen = .9 + .14 * cos(b * 1.6 + .4) * cos(a * 1.6);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D cards;
in vec2 uv;
flat in vec2 cell;
in float light, blur, sheen;
out vec4 color;
void main() {
  vec2 at = (cell + clamp(uv, .012, .988)) / 4.;
  // Smaller mip levels are blurrier copies: a cheap, film-like depth of field.
  vec4 c = blur > .05 ? textureLod(cards, at, blur) : texture(cards, at);
  if (blur > 1.) {
    float e = exp2(blur) / 2048.;
    c = (c + textureLod(cards, at + vec2(e, 0), blur) + textureLod(cards, at - vec2(e, 0), blur)
      + textureLod(cards, at + vec2(0, e), blur) + textureLod(cards, at - vec2(0, e), blur)) / 5.;
  }
  vec3 fog = vec3(.075, .052, .17);
  color = vec4(mix(fog * c.a, c.rgb * sheen, clamp(light, 0., 1.)), c.a) * smoothstep(0., .25, light);
}`;

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Could not create a shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'Could not link the card shader');
  }
  return program;
}

function paintAtlas(font: string): HTMLCanvasElement {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = TILE * TILES;
  const c = atlas.getContext('2d');
  if (!c) return atlas;
  const width = CARD_WIDTH * TILE;
  const height = CARD_HEIGHT * TILE;
  SAVES.forEach((save, i) => {
    const x = (i % TILES) * TILE + (TILE - width) / 2;
    const y = Math.floor(i / TILES) * TILE + (TILE - height) / 2;
    paintCard(c, save, x, y, width, height, font);
  });
  return atlas;
}

export interface CardLayer {
  /** Cards must come farthest first: later ones are painted over earlier ones. */
  draw: (cards: CardInstance[], width: number, height: number) => void;
  dispose: () => void;
}

/** Draws up to `capacity` cards in 3D with one draw call. Null when the browser has no WebGL 2. */
export function createCardLayer(canvas: HTMLCanvasElement, capacity: number): CardLayer | null {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  if (!gl || gl.isContextLost()) return null;

  const program = createProgram(gl);
  const screen = gl.getUniformLocation(program, 'screen');
  const lens = gl.getUniformLocation(program, 'lens');

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const cancelPaint = paintWithFont(canvas, (font) => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintAtlas(font));
    gl.generateMipmap(gl.TEXTURE_2D);
  });

  const data = new Float32Array(capacity * FLOATS);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const [location, floats, offset] of [
    [0, 3, 0],
    [1, 3, 12],
    [2, 4, 24],
  ] as const) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, floats, gl.FLOAT, false, FLOATS * 4, offset);
    gl.vertexAttribDivisor(location, 1);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(cards, width, height) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (cards.length === 0) return;
      cards.forEach((card, i) => {
        const { x, y, depth, tiltX, tiltY, roll, size, tile, light, blur } = card;
        data.set([x, y, depth, tiltX, tiltY, roll, size, tile, light, blur], i * FLOATS);
      });
      gl.useProgram(program);
      gl.uniform2f(screen, width, height);
      gl.uniform1f(lens, LENS);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, cards.length * FLOATS));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cards.length);
    },
    dispose() {
      cancelPaint();
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
}
