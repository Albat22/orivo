/** A thin layer over WebGL2: programs with cached uniforms, vertex layouts and textures. */
export type GL = WebGL2RenderingContext;

export class Program {
  p: WebGLProgram;
  private u = new Map<string, WebGLUniformLocation | null>();
  private units = new Map<string, number>();
  constructor(public gl: GL, vs: string, fs: string, attribs: string[]) {
    const head = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;\n';
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, head + src);
      gl.compileShader(s);
      return s;
    };
    const p = (this.p = gl.createProgram()!), v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f);
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error([gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'));
    gl.deleteShader(v); gl.deleteShader(f);
  }
  loc(n: string) {
    if (!this.u.has(n)) this.u.set(n, this.gl.getUniformLocation(this.p, n));
    return this.u.get(n)!;
  }
  use() { this.gl.useProgram(this.p); return this; }
  f(n: string, v: number) { this.gl.uniform1f(this.loc(n), v); return this; }
  i(n: string, v: number) { this.gl.uniform1i(this.loc(n), v); return this; }
  v2(n: string, a: number, b: number) { this.gl.uniform2f(this.loc(n), a, b); return this; }
  v3(n: string, a: ArrayLike<number>) { this.gl.uniform3f(this.loc(n), a[0], a[1], a[2]); return this; }
  v4(n: string, a: ArrayLike<number>) { this.gl.uniform4f(this.loc(n), a[0], a[1], a[2], a[3]); return this; }
  m4(n: string, m: Float32Array) { this.gl.uniformMatrix4fv(this.loc(n), false, m); return this; }
  tex(n: string, t: WebGLTexture | null, target: number = this.gl.TEXTURE_2D) {
    const gl = this.gl;
    let unit = this.units.get(n);
    if (unit === undefined) { unit = this.units.size; this.units.set(n, unit); gl.uniform1i(this.loc(n), unit); }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
    return this;
  }
}

export interface Attr { size: number; offset?: number; stride?: number; div?: number; buf: WebGLBuffer; type?: number; norm?: boolean }
export function vao(gl: GL, attrs: Attr[], index?: WebGLBuffer): WebGLVertexArrayObject {
  const v = gl.createVertexArray()!;
  gl.bindVertexArray(v);
  attrs.forEach((a, i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, a.buf);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, a.size, a.type ?? gl.FLOAT, a.norm ?? false, a.stride ?? 0, a.offset ?? 0);
    if (a.div) gl.vertexAttribDivisor(i, a.div);
  });
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null);
  return v;
}
export function buffer(gl: GL, data: ArrayBufferView | number, usage: number = gl.STATIC_DRAW, target: number = gl.ARRAY_BUFFER): WebGLBuffer {
  const b = gl.createBuffer()!;
  gl.bindVertexArray(null);
  gl.bindBuffer(target, b);
  if (typeof data === 'number') gl.bufferData(target, data, usage);
  else gl.bufferData(target, data, usage);
  return b;
}
export interface TexOpt { w?: number; h?: number; data?: ArrayBufferView | null; src?: TexImageSource; format?: 'rgba8' | 'rgba32f'; linear?: boolean; mips?: boolean; repeatX?: boolean }
export function texture(gl: GL, o: TexOpt): WebGLTexture {
  const t = gl.createTexture()!, T = gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(T, t);
  const f32 = o.format === 'rgba32f', lin = o.linear !== false && !f32;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (o.src) gl.texImage2D(T, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, o.src);
  else gl.texImage2D(T, 0, f32 ? gl.RGBA32F : gl.RGBA8, o.w!, o.h!, 0, gl.RGBA, f32 ? gl.FLOAT : gl.UNSIGNED_BYTE, o.data ?? null);
  gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, o.repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (o.mips) {
    gl.generateMipmap(T);
    const e = gl.getExtension('EXT_texture_filter_anisotropic');
    if (e) gl.texParameterf(T, e.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  return t;
}
