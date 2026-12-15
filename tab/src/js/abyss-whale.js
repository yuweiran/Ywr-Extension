// 座头鲸：以躯干、胸鳍、尾叶、背鳍的截面放样建模，顶点着色器驱动游姿。
(() => {
  const host = document.querySelector(".abyss-scene > .abyss-life");
  const whale = host.querySelector(".abyss-whale");
  const tau = Math.PI * 2;

  // 沿控制点插值，端点处使用单侧差分。
  function profile(points, t) {
    const u = t * (points.length - 1);
    const i = Math.min(Math.floor(u), points.length - 2);
    const f = u - i;
    return points[i].map((b, k) => {
      const c = points[i + 1][k];
      const p = (c - (points[i - 1]?.[k] ?? b)) / 2;
      const q = ((points[i + 2]?.[k] ?? c) - b) / 2;
      return b + f * (p + f * (3 * (c - b) - 2 * p - q + f * (2 * (b - c) + p + q)));
    });
  }

  function whaleMesh() {
    const vertices = [], indices = [];
    function loft(part, rows, sides, sample) {
      const base = vertices.length / 9;
      const stride = sides + 1;
      for (let i = 0; i <= rows; i++) {
        const u = i / rows;
        const section = sample(u);
        for (let j = 0; j <= sides; j++) {
          const a = j / sides * tau;
          const [x, y, z] = section(Math.cos(a), Math.sin(a));
          vertices.push(x, y, z, 0, 0, 0, u, a, part);
          if (i && j) {
            const k = base + i * stride + j;
            indices.push(k-stride-1, k-1, k, k-stride-1, k, k-stride);
          }
        }
      }
      // 环形截面首尾取同一法线，接缝处也能连续反射水面光。
      for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= sides; j++) {
          const k = (base + stride * i + j) * 9;
          const prev = k - (i ? stride * 9 : 0), next = k + (i < rows ? stride * 9 : 0);
          const left = k - (j ? 9 : (1 - sides) * 9), right = k + (j < sides ? 9 : (1 - sides) * 9);
          const ax = vertices[next]-vertices[prev], ay = vertices[next+1]-vertices[prev+1], az = vertices[next+2]-vertices[prev+2];
          const bx = vertices[right]-vertices[left], by = vertices[right+1]-vertices[left+1], bz = vertices[right+2]-vertices[left+2];
          vertices[k+3] = ay*bz - az*by;
          vertices[k+4] = az*bx - ax*bz;
          vertices[k+5] = ax*by - ay*bx;
        }
      }
    }

    // 纵向位置、脊柱高度、半高、半宽。吻部密集采样以保留唇缘结节。
    const body = [
      [-4.45,.03,.06,.1], [-4,.02,.22,.16], [-3.35,0,.29,.25], [-2.55,.03,.41,.38],
      [-1.8,.07,.55,.54], [-1,.08,.72,.72], [-.3,.05,.88,.85], [.5,.02,.98,.95],
      [1.35,0,1,.97], [2,-.03,.93,.92], [2.85,-.09,.78,.84], [3.5,-.12,.62,.74],
      [4,-.12,.49,.61], [4.38,-.12,.36,.46], [4.6,-.12,.23,.31], [4.72,-.12,.09,.14],
      [4.74,-.12,.002,.003],
    ];
    loft(0, 96, 48, u => {
      const [x, y, h, w] = profile(body, u);
      return (c, s) => {
        const lip = c + .16 * (x - 3.25);
        const nodule = x > 2.55 ? .065 * Math.max(0, Math.sin(22*x)) ** 3
          * Math.exp(-45 * (Math.abs(lip) - .23) ** 2) : 0;
        return [x, y - c * (h + nodule), s * (w + nodule)];
      };
    });

    for (const side of [-1, 1]) {
      // 长胸鳍前缘的结节、后缘的波纹和逐渐收窄的鳍尖。
      const flipper = [
        [1.53,-.16,.72,.16], [1.49,-.55,1.13,.29], [1.1,-1.16,1.57,.39],
        [.45,-1.72,1.86,.39], [-.25,-2.12,2.03,.31], [-.93,-2.31,2.13,.2],
        [-1.53,-2.38,2.2,.005],
      ];
      loft(1, 60, 20, u => {
        const [x, y, z, r] = profile(flipper, u);
        const arc = 1.03 * Math.sin(u * 1.63);
        return (c, s) => {
          const a = r * c * (1 + (c > 0 ? .15 : .05) * Math.max(0, Math.sin(u * 65)) ** 2);
          const b = r * s * .32 * side;
          return [x + a*Math.cos(arc), y*(side > 0 ? 1 : .72) - a*Math.sin(arc) + b*.68,
            side*(z*(side > 0 ? 1 : 1.34) - b*.74)];
        };
      });
      // 两片尾叶分别建模，根部交叠，后缘留出 V 形缺刻。
      const fluke = [
        [-4.33,0,.01,.33], [-4.28,.01,.22,.55], [-4.26,.06,.61,.56],
        [-4.39,.13,1.05,.45], [-4.62,.2,1.44,.29], [-5.11,.27,1.75,.004],
      ];
      loft(2, 36, 16, u => {
        const [x, y, z, r] = profile(fluke, u);
        return (c, s) => [x + r*c*(1 + .026*Math.sin(54*u)), y + side*r*s*.2, z*side];
      });
    }
    const dorsal = [[-1.78,.46,.72], [-1.85,.65,.45], [-2,.8,.2], [-2.26,1,.004]];
    loft(3, 18, 14, u => {
      const [x, y, r] = profile(dorsal, u);
      return (c, s) => [x + r*c, y, r*s*.18];
    });
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
  }

  const vertex = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 param;
    uniform float time;
    uniform vec2 look, scale;
    out vec3 local, world, facing, uv;

    mat2 turn(float a) {
      return mat2(cos(a),sin(a),-sin(a),cos(a));
    }

    vec3 swim(vec3 p) {
      float beat = time * 1.16;
      float flipper = float(param.z == 1.);
      float tail = smoothstep(.0,4.25,-p.x) * (1.-flipper);
      if (flipper > .5) {
        float side = sign(p.z);
        vec2 shoulder = vec2(-.16,.72*side);
        float flap = .13*sin(.74*time + side*.5 - param.x);
        p.yz = shoulder + turn(side*flap)*(p.yz - shoulder);
      }
      // 尾柄上下摆动，尾叶的俯仰比尾柄稍滞后。
      float wave = beat - .42 * tail;
      p.yz = turn(-.38 - .49*tail + .055*sin(.49*time) + look.y*.09)*p.yz;
      p.y += tail*(.92+.84*sin(wave)) + max(-p.x-4.,0.)*(.2-.56*cos(wave));
      p.x += tail*.22*sin(wave);
      p.xz = turn(.37 + .035*sin(.47*time) + look.x*.085)*p.xz;
      p.xy = turn(.285 + .028*sin(beat-.7) + look.y*.033)*p.xy;
      p.xy += vec2(.17,.075)*sin(time*.28) + look*vec2(.11,.065);
      return p;
    }

    void main() {
      uv = param;
      local = position;
      world = swim(position);
      // 由两条变形后的切线恢复表面法线，摆尾时高光始终贴合曲面。
      vec3 n = normalize(normal);
      vec3 t = normalize(cross(n, abs(n.y)>.98 ? vec3(1,0,0) : vec3(0,1,0)));
      facing = normalize(cross(swim(position+t*.01)-world,swim(position+cross(n,t)*.01)-world));
      float w = 1.-world.z/16.;
      gl_Position = vec4((world.xy+vec2(-.23,.32))*scale, -world.z*.1, w);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec3 local, world, facing, uv;
    uniform float time;
    uniform sampler2D grain;
    out vec4 color;

    float noise(vec2 p) { return texture(grain,p/128.).r; }
    float spot(vec2 p, float strength) { return exp(-strength*dot(p,p)); }

    // 水面折射出的光斑。相邻移动波源之间的等距线最亮。
    float caustic(vec2 p) {
      p += .16*sin(p.yx*2.8+time*.51);
      vec2 d = vec2(8.);
      for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) {
        vec2 cell = vec2(i,j);
        vec2 phase = texture(grain,(floor(p)+cell+.5)/128.).rg * 6.28;
        vec2 q = cell + .5 + .41*sin(phase + time*.63) - fract(p);
        float r = dot(q,q);
        d = min(d,vec2(r,max(r,d.x)));
      }
      return exp(-14.*(d.y-d.x));
    }

    void main() {
      vec3 N = normalize(facing);
      vec3 V = normalize(vec3(0,0,16)-world);
      if (dot(N,V)<0.) N = -N;
      vec2 tex = local.xy + local.z*vec2(.23,.8);
      float fine = noise(tex*88.);
      float pattern = .48*noise(tex*4.) + .32*noise(tex*16.) + .2*fine;
      float pale = 0., marking = 1., eye = 0., glint = 0.;
      float x = local.x;
      if (uv.z < .5) {
        float a = acos(cos(uv.y));
        float lip = 1.56 + .20*(x-3.25) - .12*exp(-5.*pow(abs(x-2.34),2.));
        float chin = lip-a;
        float jaw = smoothstep(1.98,2.35,x);
        float white = mix(1.06+.24*sin(.93*x) - a + .7*(pattern-.5),chin-.085,jaw);
        pale = smoothstep(-.045,.045,white) * smoothstep(-3.9,-.4,x);
        // 下颌到腹部延伸的纵褶，沿吻端自然收拢。
        float grooves = a*(58.-6.*smoothstep(1.,4.7,x));
        float fold = pow(.5+.5*cos(grooves),5.);
        float strength = smoothstep(-.3,1.5,x) * (1.-smoothstep(4.12,4.65,x))
          * (1.-smoothstep(2.,5.,fwidth(grooves)));
        marking *= 1.-pale*strength*(.49*fold+.065*cos(grooves+1.6));
        marking *= 1.-jaw*.84*exp(-430.*chin*chin);
        marking += .35*jaw*exp(-480.*(chin-.09)*(chin-.09));
        // 嘴角后的眼睑与眼睛，胸鳍基部投影。
        vec2 e = vec2((x-1.98)*.76,a-1.34);
        marking *= 1.-.48*spot(e,35.);
        marking += .55*exp(-1900.*pow(abs(length(e)-.078),2.));
        eye = 1.-smoothstep(.042,.072,length(e));
        glint = spot(e-vec2(.022,.022),2100.);
        marking *= 1.-.66*spot(vec2(x-1.33,a-1.04),5.);
      } else if (uv.z < 1.5) {
        pale = smoothstep(.18,.46,cos(uv.y)+.48*uv.x+.86*(pattern-.5));
        pale = max(pale,smoothstep(.71,.98,uv.x));
        marking *= .65+.35*smoothstep(.05,.44,uv.x);
      } else if (uv.z < 2.5) {
        pale = smoothstep(.58,.85,uv.x+(pattern-.5)) * .52;
      }

      // 深蓝斑驳鲸背、奶白腹面与细小浅色斑点。
      vec3 skin = mix(vec3(.018,.079,.15),vec3(.83,.97,.97),pale);
      skin += (1.-pale)*(.27*pattern*pattern+.56*smoothstep(.72,.86,pattern))*vec3(.57,.83,.92);
      skin *= (.86+.28*pattern)*marking;
      vec3 L = normalize(vec3(.24,1.,.26));
      float sun = max(0.,dot(N,L));
      float edge = pow(1.-max(0.,dot(N,V)),3.);
      vec3 lit = skin*(vec3(.36,.65,.79)+sun*vec3(.62,.48,.39));
      float rays = caustic((world.xz+world.y*vec2(-.24,-.33))*2.3);
      lit += vec3(.08,.61,.76)*sun*sun*(.33+.77*rays);
      lit += vec3(.51,.91,.98)*pow(max(0.,dot(N,normalize(L+V))),28.)*(.37+.25*fine);
      lit += vec3(.38,.96,1.)*edge*(.3+.72*sun);
      lit = mix(lit,vec3(.004,.014,.025),eye) + glint;
      float mist = 1.-smoothstep(-3.,1.5,world.z);
      color = vec4(mix(lit,vec3(.03,.29,.39),.48*mist),1.);
    }`;

  function createProgram(gl, vertexSource, fragmentSource) {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  }

  function start() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha:true, antialias:true, powerPreference:"low-power" });
    if (!gl) return;
    const events = new AbortController();
    const options = { signal:events.signal, passive:true };
    let frame, observer;
    function dispose() {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      events.abort();
      host.classList.remove("is-ready");
      canvas.remove();
      if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    try {
      canvas.addEventListener("webglcontextlost", dispose, options);
      const program = createProgram(gl, vertex, fragment);
      const time = gl.getUniformLocation(program,"time");
      const look = gl.getUniformLocation(program,"look");
      const scale = gl.getUniformLocation(program,"scale");
      const { vertices, indices } = whaleMesh();
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      for (let i=0; i<3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
      }
      const grain = new Uint8Array(128*128*2);
      let seed = 7231;
      for (let i=0; i<grain.length; i++) {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        grain[i] = seed >>> 24;
      }
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,128,128,0,gl.RG,gl.UNSIGNED_BYTE,grain);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      const drawJellyfish = $abyssJellyfish(gl, createProgram);

      let x = 0, y = 0, targetX = 0, targetY = 0, last = -100, elapsed = 0;
      let left, bottom, width, height;
      window.addEventListener("pointermove", event => {
        targetX = event.clientX / innerWidth * 2 - 1;
        targetY = 1 - event.clientY / innerHeight * 2;
      }, options);
      document.addEventListener("pointerleave", () => { targetX = targetY = 0; }, options);
      function fit() {
        const { clientWidth: w, clientHeight: h } = host;
        if (!w || !h) return;
        const dpr = Math.min(Math.max(1.4, devicePixelRatio), 2304 / w, 960 / h);
        if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
        if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
        // 鲸鱼继续使用原有的取景范围，水母与它共享画布、时钟和 WebGL 上下文。
        left = Math.round(whale.offsetLeft * dpr);
        width = Math.round(whale.offsetWidth * dpr);
        height = Math.round(whale.offsetHeight * dpr);
        bottom = canvas.height - Math.round(whale.offsetTop * dpr) - height;
        const aspect = width / height;
        const zoom = Math.min(1 / 5.6, 1 / (3.03 * aspect));
        gl.useProgram(program);
        gl.uniform2f(scale, zoom, zoom * aspect);
      }
      function draw(now) {
        frame = requestAnimationFrame(draw);
        if (now-last < 40) return;
        elapsed += Math.min(100,now-last) / 1000;
        last = now;
        x += (targetX-x)*.16;
        y += (targetY-y)*.16;
        gl.viewport(left, bottom, width, height);
        gl.enable(gl.DEPTH_TEST);
        gl.useProgram(program);
        gl.uniform1f(time,elapsed);
        gl.uniform2f(look,x,y);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        drawJellyfish(elapsed, x, y);
      }
      host.appendChild(canvas);
      fit();
      observer = new ResizeObserver(fit);
      observer.observe(host);
      observer.observe(whale);
      draw(performance.now());
      host.classList.add("is-ready");
    } catch (error) {
      dispose();
      console.warn("深海鲸落已使用静态预览",error);
    }
    return dispose;
  }

  ThemeSwitcher.registerScene("abyss", start);
})();
