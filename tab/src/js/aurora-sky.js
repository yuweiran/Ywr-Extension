// 极光永夜：沿磁力线展开三层折叠光幕。每根光柱只在端点计算运动和亮度。
(() => {
  const host = document.querySelector(".aurora-scene > .aurora-sky");
  const columns = 2048;
  const vertex = `#version 300 es
    uniform float time;
    uniform vec2 look;
    out float altitude, filaments, glow, tint, distanceFactor;

    float hash(float x) {
      x = fract(x*.1031);
      x *= x+33.33;
      return fract(x*(x+x));
    }
    float noise(float x) {
      float u = fract(x);
      return mix(hash(floor(x)), hash(floor(x)+1.), u*u*(3.-2.*u));
    }

    void main() {
      float layer = float(gl_InstanceID);
      float seed = 17.51 * layer;
      float u = float(gl_VertexID/2) / ${columns}.;
      float t = time*(.16+.045*layer);
      float s = 1.32*u-.16;
      float a = 6.283*s + 2.1*layer + .25*sin(t+seed);
      float fold = 3.15*a + .96*sin(1.71*a-t) + .55*sin(2.14*a+.53*t);
      float curl = 2.31*fold + .4*sin(28.*s+t) - t;
      float drape = .014*cos(3.2*a-t) + .005*cos(8.*a+.48*t);
      // 带状截面在深度方向起伏，重叠的褶皱会比单层更亮。
      float x = s + drape + .019*sin(a-t) + .012*look.x*(layer+.4);
      float z = 1. + .29*sin(a*1.29+t*.34) + .235*sin(fold) + .069*sin(curl);
      float base = .61 - (.17+.084*layer)/z + .012*look.y*(layer+.35);
      altitude = (gl_VertexID & 1) == 0 ? -.25 : 1.1;
      float height = altitude * (.325 + .073*layer) / z;
      vec2 point = vec2(x + (.62-x)*(.36-base+height)*.39, base-height);
      gl_Position = vec4((point*2.-1.)*vec2(1.,-1.)*z,0.,z);

      // 不同尺度的光柱沿幕面缓慢漂移，束状亮纹上叠加细丝。
      float flow = s + .011*sin(17.*s+t) + .004*cos(53.*s-t) + seed;
      float cluster = noise(21.*flow-.55*t);
      float rays = .47*noise(65.*flow+t) + .32*noise(217.*flow-1.4*t)
                 + .21*noise(650.*flow+1.7*t);
      filaments = .22+.62*cluster+1.56*rays*rays;
      tint = noise(7.*flow+t*.22);
      distanceFactor = layer*.5;
      glow = .34 + .43*noise(10.*flow+t*.57) + .28*cluster;
      if (gl_InstanceID == 0) glow *= .56;
      if (gl_InstanceID == 1) glow *= .35+.75*smoothstep(.25,.73,x);
      if (gl_InstanceID == 2) glow *= 1.-.68*smoothstep(.29,.75,x);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in float altitude, filaments, glow, tint, distanceFactor;
    uniform vec2 pixel;
    out vec4 color;

    void main() {
      vec2 p = gl_FragCoord.xy * pixel;
      float h = max(0.,altitude);
      float edge = smoothstep(-.045,.048,altitude);
      float ray = edge * exp(-3.05*h) * (1.-smoothstep(.48,1.07,h));
      float halo = exp(-56.*altitude*altitude) * smoothstep(-.25,-.13,altitude);
      vec3 mint = mix(vec3(.08,.91,.91),vec3(.29,1.,.52),tint);
      vec3 violet = mix(vec3(.32,.42,1.),vec3(.9,.4,1.),tint);
      vec3 light = mix(mint,violet,smoothstep(.10,.57,h+.33*(1.-distanceFactor)));
      vec3 radiance = light * (filaments*ray + .36*halo);
      radiance += violet * (1.15 * filaments * h * ray + .15*halo*(1.-distanceFactor));
      // 留出中央时钟的暗部空间，光幕下缘柔和融入林线。
      float horizon = .44+.24*smoothstep(.21,.37,abs(p.x-.5));
      float sky = smoothstep(horizon,horizon+.17,p.y) * (.12+.88*smoothstep(.02,.215,abs(p.x-.5)));
      sky *= smoothstep(.055,.245,p.x) * (1.-smoothstep(.84,1.,p.x));
      vec3 rgb = radiance * glow * sky;
      color = vec4(rgb,max(max(rgb.r,rgb.g),rgb.b));
    }`;

  function start() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      alpha: true, antialias: false, depth: false, powerPreference: "low-power",
    });
    if (!gl) return;
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    let frame, resize;
    function dispose() {
      events.abort();
      cancelAnimationFrame(frame);
      resize?.disconnect();
      canvas.remove();
      host.classList.remove("is-ready");
      if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    try {
      canvas.addEventListener("webglcontextlost", dispose, options);
      const program = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      const time = gl.getUniformLocation(program, "time");
      const look = gl.getUniformLocation(program, "look");
      const pixel = gl.getUniformLocation(program, "pixel");

      function fit() {
        const { clientWidth: w, clientHeight: h } = host;
        if (!w || !h) return;
        const dpr = Math.min(devicePixelRatio, 1600 / w, 560 / h);
        const width = Math.round(w*dpr), height = Math.round(h*dpr);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(pixel, 1/canvas.width, 1/canvas.height);
      }
      let x = 0, y = 0, targetX = 0, targetY = 0, last = -100, elapsed = 0;
      window.addEventListener("pointermove", event => {
        targetX = event.clientX/innerWidth*2-1;
        targetY = event.clientY/innerHeight*2-1;
      }, options);
      document.addEventListener("pointerleave", () => { targetX = targetY = 0; }, options);
      function draw(now) {
        frame = requestAnimationFrame(draw);
        const moving = Math.abs(x-targetX) + Math.abs(y-targetY) > .002;
        if (now-last < (moving ? 32 : 65)) return;
        elapsed += Math.min(100, now-last) / 1000;
        last = now;
        x += (targetX-x)*.13;
        y += (targetY-y)*.13;
        gl.uniform1f(time, elapsed);
        gl.uniform2f(look, x, y);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (columns+1)*2, 3);
      }
      host.appendChild(canvas);
      fit();
      resize = new ResizeObserver(fit);
      resize.observe(host);
      draw(performance.now());
      host.classList.add("is-ready");
    } catch (error) {
      dispose();
      console.warn("极光永夜已使用静态预览", error);
    }
    return dispose;
  }

  ThemeSwitcher.registerScene("aurora", start);
})();
