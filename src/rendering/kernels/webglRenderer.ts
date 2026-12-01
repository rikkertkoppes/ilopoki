import type { ShadedGeometry } from '../../engine/kernels/surfaceShading';
import { shadedGeometry } from '../../engine/kernels/surfaceShading';
import type { Rows, Triangles, Vector } from '../../engine/types';
import type { RenderCurve, RenderMesh } from '../types';

type Batch =
    | { index: WebGLBuffer; type: number; count: number; vertices?: never }
    | { vertices: WebGLBuffer; count: number; index?: never; type?: never };
interface ResidentMesh {
    vertices: WebGLBuffer;
    faces: Batch;
    lines: Batch | null;
    data: ShadedGeometry;
}
interface Surface {
    entry: ResidentMesh;
    token: number;
    selected: boolean;
    color?: Vector;
    glazed?: boolean;
    offset?: Vector;
}
interface View {
    W: number;
    H: number;
    s: number;
    sx: number;
    sy: number;
    se: number;
    ce: number;
    pan: Vector;
    extent: number;
    focus: Vector;
    wire: boolean;
}

// Camera movement only changes uniforms. Positions, normals and indices stay resident.
const vertex = `
attribute vec3 position;
attribute vec3 normal;
uniform vec3 center, rightAxis, upAxis, eyeAxis;
uniform vec3 scale;
uniform vec2 offset;
varying mediump float light;
varying mediump vec3 viewNormal;
void main() {
  vec3 p = position - center;
  gl_Position = vec4(dot(p,rightAxis)*scale.x + offset.x,
                     dot(p,upAxis)*scale.y + offset.y,
                     -dot(p,eyeAxis)*scale.z, 1.0);
  gl_PointSize = 6.0;
  viewNormal=vec3(dot(normal,rightAxis),dot(normal,upAxis),dot(normal,eyeAxis));
  light = dot(normal, -0.58*rightAxis + 0.62*vec3(-rightAxis.y,rightAxis.x,0.) + vec3(0.,0.,0.52));
}`;
const fragment = `
precision mediump float;
uniform vec3 color;
uniform float shaded, opacity, glazed;
varying mediump float light;
varying mediump vec3 viewNormal;
void main(){
  float brightness = gl_FrontFacing ? 0.84+0.23*light : 0.48+0.12*light;
  vec3 rgb=color*mix(1.,brightness,shaded);
  if(glazed>0.5 && shaded>0.5){
    vec3 n=normalize(viewNormal);
    if(n.z<0.)n=-n;
    vec3 reflected=reflect(vec3(0.,0.,-1.),n);
    // Two studio strip lights produce narrow white reflections in the glaze.
    vec2 a=(reflected.xy-vec2(-.52,.28))*vec2(6.5,1.7);
    vec2 b=(reflected.xy-vec2(.67,.18))*vec2(9.,2.4);
    float spec=exp(-dot(a,a))+.65*exp(-dot(b,b));
    float rim=.13*pow(1.-clamp(n.z,0.,1.),4.);
    rgb=mix(color*(.48+.49*max(0.,light)),vec3(1.),clamp(rim+spec*smoothstep(0.,.4,reflected.z),0.,.97));
  }
  gl_FragColor=vec4(rgb,opacity);
}`;

export function createRenderer(
    canvas: HTMLCanvasElement,
    redraw: () => void,
): {
    upload(
        mesh: RenderMesh[],
        curves: RenderCurve[],
        selection: number[],
    ): void;
    draw(
        w: number,
        h: number,
        dpr: number,
        scale: number,
        sx: number,
        sy: number,
        se: number,
        ce: number,
        focus: number[],
        pan: number[],
        extent: number,
        wire: boolean,
    ): boolean;
    pick(x: number, y: number): number | null;
    dispose(): void;
} | null {
    const context = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        depth: true,
        stencil: false,
    });
    if (!context) return null;
    const gl = context;
    let program: WebGLProgram,
        uniforms: Record<string, WebGLUniformLocation | null>,
        pos: number,
        norm: number,
        surfaces: Surface[] = [],
        profiles: {
            vertices: WebGLBuffer;
            count: number;
            token: number;
            selected: boolean;
        }[] = [],
        available = false;
    let scene: [RenderMesh[], RenderCurve[], number[]] | null = null,
        view: View,
        mask: {
            frame: WebGLFramebuffer;
            color: WebGLTexture;
            depth: WebGLRenderbuffer;
            w: number;
            h: number;
        } | null = null,
        screenProgram: WebGLProgram,
        screenPos: number,
        screenQuad: WebGLBuffer | null,
        screenStep: WebGLUniformLocation | null,
        uintIndices: OES_element_index_uint | null;
    const resident = new Map<Rows | Triangles, ResidentMesh>();
    const tokens = new Map<number, number>(),
        owner: (number | null)[] = [null],
        profileIds = new Set<number>(),
        geometryCache = new WeakMap<Rows | Triangles, ShadedGeometry>();
    let freshMask: false | string = false;

    function compileProgram(vsrc: string, fsrc: string) {
        const output = gl.createProgram();
        if (!output) throw new Error('Could not allocate WebGL program.');
        for (const [type, src] of [
            [gl.VERTEX_SHADER, vsrc],
            [gl.FRAGMENT_SHADER, fsrc],
        ] as const) {
            const shader = gl.createShader(type);
            if (!shader) throw new Error('Could not allocate WebGL shader.');
            gl.shaderSource(shader, src);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
                throw Error(
                    gl.getShaderInfoLog(shader) ?? 'Shader compilation failed.',
                );
            gl.attachShader(output, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(output);
        if (!gl.getProgramParameter(output, gl.LINK_STATUS))
            throw Error(
                gl.getProgramInfoLog(output) ?? 'Program linking failed.',
            );
        return output;
    }

    function initialize() {
        program = compileProgram(vertex, fragment);
        screenProgram = compileProgram(
            'attribute vec2 xy;varying vec2 uv;void main(){uv=xy*.5+.5;gl_Position=vec4(xy,0.,1.);}',
            `precision mediump float;varying vec2 uv;uniform sampler2D ids;uniform vec2 stepUV;
      void main(){
        vec4 c=texture2D(ids,uv);
        if(c.a>.75)discard;
        float selected=0.;
        for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
          selected=max(selected,texture2D(ids,uv+vec2(float(x),float(y))*stepUV).a);
        if(selected<.75)discard;
        gl_FragColor=vec4(1.,.53,.14,1.);
      }`,
        );
        screenPos = gl.getAttribLocation(screenProgram, 'xy');
        screenStep = gl.getUniformLocation(screenProgram, 'stepUV');
        screenQuad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, screenQuad);
        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 3, -1, -1, 3]),
            gl.STATIC_DRAW,
        );
        gl.useProgram(program);
        pos = gl.getAttribLocation(program, 'position');
        norm = gl.getAttribLocation(program, 'normal');
        uniforms = Object.fromEntries(
            [
                'center',
                'rightAxis',
                'upAxis',
                'eyeAxis',
                'scale',
                'offset',
                'color',
                'shaded',
                'glazed',
                'opacity',
            ].map((k) => [k, gl.getUniformLocation(program, k)]),
        );
        uintIndices = gl.getExtension('OES_element_index_uint');
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.frontFace(gl.CW);
        available = true;
        mask = null;
        freshMask = false;
    }

    function buffer(
        data: Float32Array | Uint16Array | Uint32Array,
        target: number = gl.ARRAY_BUFFER,
    ) {
        const b = gl.createBuffer();
        if (!b) throw new Error('Could not allocate WebGL buffer.');
        gl.bindBuffer(target, b);
        gl.bufferData(target, data, gl.STATIC_DRAW);
        return b;
    }

    function token(id: number) {
        if (id === undefined || id === null) return 0;
        if (!tokens.has(id)) {
            tokens.set(id, owner.length);
            owner.push(id);
        }
        return tokens.get(id)!;
    }

    function indexed(vertices: Float32Array, indices: Uint32Array) {
        if (vertices.length / 6 <= 65535 || uintIndices) {
            const narrow = vertices.length / 6 <= 65535;
            const index = buffer(
                narrow ? new Uint16Array(indices) : indices,
                gl.ELEMENT_ARRAY_BUFFER,
            );
            return {
                index,
                type: narrow ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
                count: indices.length,
            };
        }
        const data = new Float32Array(indices.length * 6);
        indices.forEach((id, i) =>
            data.set(vertices.subarray(id * 6, id * 6 + 6), i * 6),
        );
        return { vertices: buffer(data), count: indices.length };
    }

    function upload(mesh: RenderMesh[], curves: RenderCurve[], sel: number[]) {
        scene = [mesh, curves, sel];
        if (!available) return;
        for (const p of profiles) gl.deleteBuffer(p.vertices);
        const keep = new Set(mesh.map((m) => m.triangles ?? m.rows));
        for (const [source, m] of resident) {
            if (keep.has(source)) continue;
            for (const b of [
                m.vertices,
                m.faces.vertices,
                m.faces.index,
                m.lines?.vertices,
                m.lines?.index,
            ])
                if (b) gl.deleteBuffer(b);
            resident.delete(source);
        }
        surfaces = [];
        profiles = [];
        profileIds.clear();
        tokens.clear();
        owner.length = 1;
        freshMask = false;
        for (const m of mesh) {
            const source = m.triangles ?? m.rows;
            if (!source) continue;
            let entry = resident.get(source);
            if (!entry) {
                let data = geometryCache.get(source);
                if (!data) {
                    data = shadedGeometry(m.rows, m.triangles);
                    geometryCache.set(source, data);
                }
                entry = {
                    vertices: buffer(data.vertices),
                    faces: indexed(data.vertices, data.indices),
                    data,
                    lines: null,
                };
                resident.set(source, entry);
            }
            const id = m.id;
            surfaces.push({
                entry,
                token: token(id),
                selected: m.selected ?? sel.includes(id),
                color: m.color,
                glazed: m.glazed,
                offset: m.offset,
            });
        }
        for (const { n, pts } of curves) {
            profileIds.add(n.id);
            profiles.push({
                vertices: buffer(new Float32Array(pts.flat())),
                count: pts.length,
                token: token(n.id),
                selected: sel.includes(n.id),
            });
        }
        profiles.sort((a, b) => Number(a.selected) - Number(b.selected));
    }

    function setupCamera() {
        const { W, H, s, sx, sy, se, ce, pan, extent } = view;
        gl.useProgram(program);
        gl.uniform3f(uniforms.rightAxis, sx, sy, 0);
        gl.uniform3f(uniforms.upAxis, sy * se, -sx * se, ce);
        gl.uniform3f(uniforms.eyeAxis, -sy * ce, sx * ce, se);
        gl.uniform3f(uniforms.scale, (2 * s) / W, (2 * s) / H, 1 / extent);
        gl.uniform2f(
            uniforms.offset,
            (2 * pan[0]) / W,
            0.06 - (2 * pan[1]) / H,
        );
        gl.enableVertexAttribArray(pos);
        gl.enableVertexAttribArray(norm);
    }

    function identityColor(item: { token: number; selected: boolean }) {
        const id = item.token;
        gl.uniform3f(
            uniforms.color,
            (id & 255) / 255,
            ((id >>> 8) & 255) / 255,
            ((id >>> 16) & 255) / 255,
        );
        gl.uniform1f(uniforms.opacity, item.selected ? 1 : 0.5);
    }

    function primitive(
        mesh: { vertices: WebGLBuffer },
        batch: Batch,
        mode: number,
    ) {
        gl.bindBuffer(gl.ARRAY_BUFFER, batch.vertices ?? mesh.vertices);
        gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(norm, 3, gl.FLOAT, false, 24, 12);
        if (batch.index) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, batch.index);
            gl.drawElements(mode, batch.count, batch.type, 0);
        } else gl.drawArrays(mode, 0, batch.count);
    }

    function render(pass: string) {
        const idPass = pass !== 'scene';
        setupCamera();
        const { focus, wire } = view;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2, 2);
        gl.uniform1f(uniforms.opacity, 1);
        for (const m of surfaces) {
            if (pass === 'outline' && !m.selected) continue;
            gl.uniform3fv(
                uniforms.center,
                m.offset ? focus.map((v, k) => v - m.offset![k]) : focus,
            );
            gl.uniform1f(uniforms.shaded, idPass || wire ? 0 : 1);
            gl.uniform1f(uniforms.glazed, m.glazed && !idPass && !wire ? 1 : 0);
            if (idPass) identityColor(m);
            else
                gl.uniform3fv(
                    uniforms.color,
                    wire
                        ? [0.875, 0.87, 0.82]
                        : (m.color ?? [0.757, 0.478, 0.329]),
                );
            const entry = m.entry;
            primitive(entry, entry.faces, gl.TRIANGLES);
            if (!idPass && wire) {
                if (!entry.lines) {
                    let indices = entry.data.wire;
                    if (!indices) {
                        const faces = entry.data.indices;
                        indices = new Uint32Array(faces.length * 2);
                        for (let i = 0; i < faces.length; i += 3)
                            indices.set(
                                [
                                    faces[i],
                                    faces[i + 1],
                                    faces[i + 1],
                                    faces[i + 2],
                                    faces[i + 2],
                                    faces[i],
                                ],
                                i * 2,
                            );
                    }
                    entry.lines = indexed(entry.data.vertices, indices);
                }
                gl.uniform3f(uniforms.color, 0.51, 0.54, 0.47);
                primitive(entry, entry.lines, gl.LINES);
            }
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.disableVertexAttribArray(norm);
        gl.vertexAttrib3f(norm, 0, 0, 0);
        gl.uniform1f(uniforms.shaded, 0);
        gl.uniform3fv(uniforms.center, focus);
        if (pass === 'outline') return;
        if (wire) gl.disable(gl.DEPTH_TEST);
        for (const p of profiles) {
            gl.bindBuffer(gl.ARRAY_BUFFER, p.vertices);
            gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
            if (idPass) identityColor(p);
            else
                gl.uniform3fv(
                    uniforms.color,
                    p.selected
                        ? [0.47, 0.29, 0.2]
                        : wire
                          ? [0, 0.46, 0.5]
                          : [0.33, 0.4, 0.31],
                );
            gl.drawArrays(gl.LINE_STRIP, 0, p.count);
            if (!idPass && p.selected) {
                gl.uniform3f(uniforms.color, 1, 0.94, 0.8);
                for (let i = 0; i < 4; i++)
                    gl.drawArrays(gl.POINTS, Math.floor((i * p.count) / 4), 1);
            }
        }
        gl.enable(gl.DEPTH_TEST);
    }

    function ensureMask(purpose = 'pick') {
        if (!mask) {
            const frame = gl.createFramebuffer(),
                color = gl.createTexture(),
                depth = gl.createRenderbuffer();
            if (!frame || !color || !depth) return false;
            mask = { frame, color, depth, w: 0, h: 0 };
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, mask.frame);
        const w = Math.max(1, Math.round(view.W)),
            h = Math.max(1, Math.round(view.H));
        if (mask.w !== w || mask.h !== h) {
            gl.bindTexture(gl.TEXTURE_2D, mask.color);
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGBA,
                w,
                h,
                0,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                null,
            );
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texParameteri(
                gl.TEXTURE_2D,
                gl.TEXTURE_WRAP_S,
                gl.CLAMP_TO_EDGE,
            );
            gl.texParameteri(
                gl.TEXTURE_2D,
                gl.TEXTURE_WRAP_T,
                gl.CLAMP_TO_EDGE,
            );
            gl.bindRenderbuffer(gl.RENDERBUFFER, mask.depth);
            gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
            gl.framebufferTexture2D(
                gl.FRAMEBUFFER,
                gl.COLOR_ATTACHMENT0,
                gl.TEXTURE_2D,
                mask.color,
                0,
            );
            gl.framebufferRenderbuffer(
                gl.FRAMEBUFFER,
                gl.DEPTH_ATTACHMENT,
                gl.RENDERBUFFER,
                mask.depth,
            );
            if (
                gl.checkFramebufferStatus(gl.FRAMEBUFFER) !==
                gl.FRAMEBUFFER_COMPLETE
            ) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                return false;
            }
            mask.w = w;
            mask.h = h;
            freshMask = false;
        }
        if (freshMask !== purpose) {
            gl.viewport(0, 0, w, h);
            gl.disable(gl.DITHER);
            render(purpose);
            gl.enable(gl.DITHER);
            freshMask = purpose;
        }
        return true;
    }

    function restoreWindow() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function outline() {
        if (!mask) return;
        restoreWindow();
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(screenProgram);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, mask.color);
        gl.uniform2f(screenStep, 1.5 / mask.w, 1.5 / mask.h);
        gl.disableVertexAttribArray(pos);
        gl.disableVertexAttribArray(norm);
        gl.enableVertexAttribArray(screenPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, screenQuad);
        gl.vertexAttribPointer(screenPos, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.disableVertexAttribArray(screenPos);
        gl.enable(gl.DEPTH_TEST);
    }

    function draw(
        W: number,
        H: number,
        d: number,
        s: number,
        sx: number,
        sy: number,
        se: number,
        ce: number,
        focus: number[],
        pan: number[],
        extent: number,
        wire: boolean,
    ) {
        if (!available) return false;
        view = { W, H, s, sx, sy, se, ce, focus, pan, extent, wire };
        freshMask = false;
        const w = Math.round(W * d),
            h = Math.round(H * d);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        restoreWindow();
        render('scene');
        if (surfaces.some((m) => m.selected) && ensureMask('outline'))
            outline();
        return true;
    }

    function pick(x: number, y: number) {
        if (
            !available ||
            !view ||
            x < 0 ||
            x >= view.W ||
            y < 0 ||
            y >= view.H ||
            !ensureMask() ||
            !mask
        )
            return null;
        const px = Math.floor((x * mask.w) / view.W),
            py = mask.h - 1 - Math.floor((y * mask.h) / view.H);
        const xmin = Math.max(0, px - 3),
            ymin = Math.max(0, py - 3);
        const width = Math.min(px + 4, mask.w) - xmin,
            height = Math.min(py + 4, mask.h) - ymin;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(
            xmin,
            ymin,
            width,
            height,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
        );
        restoreWindow();
        let nearest = Infinity,
            curve = null,
            center = null;
        for (let i = 0; i < width * height; i++) {
            const k = i * 4,
                id =
                    owner[
                        pixels[k] + 256 * pixels[k + 1] + 65536 * pixels[k + 2]
                    ];
            const dx = xmin + (i % width) - px,
                dy = ymin + Math.floor(i / width) - py,
                dist = dx * dx + dy * dy;
            if (!dist) center = id;
            if (
                dist <= 9 &&
                dist < nearest &&
                id !== null &&
                profileIds.has(id)
            ) {
                nearest = dist;
                curve = id;
            }
        }
        return curve ?? center ?? null;
    }

    try {
        initialize();
    } catch (e) {
        console.warn('Viewport initialization', e);
        return null;
    }

    const lost = (e: Event) => {
        e.preventDefault();
        available = false;
        redraw();
    };

    canvas.addEventListener('webglcontextlost', lost);

    const restored = () => {
        resident.clear();
        profiles = [];
        initialize();
        if (scene) upload(...scene);
        redraw();
    };

    canvas.addEventListener('webglcontextrestored', restored);
    return {
        upload,
        draw,
        pick,
        dispose() {
            canvas.removeEventListener('webglcontextlost', lost);
            canvas.removeEventListener('webglcontextrestored', restored);
            upload([], [], []);
            gl.deleteProgram(program);
            gl.deleteProgram(screenProgram);
            gl.deleteBuffer(screenQuad);
            if (mask) {
                gl.deleteTexture(mask.color);
                gl.deleteRenderbuffer(mask.depth);
                gl.deleteFramebuffer(mask.frame);
            }
            resident.clear();
            profiles = [];
            scene = null;
        },
    };
}
