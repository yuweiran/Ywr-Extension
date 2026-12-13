/**
 * 星环深空。仅绘制行星附近的一块透明画布。
 * 正交投影下直接计算视线与球体、环平面的交点，静态远景交给 CSS。
 */
(() => {
  const scene = document.querySelector(".orbit-scene");
  const planet = scene.querySelector(".orbit-planet");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let stop;

  const vertex = `#version 300 es
    out vec2 point;
    void main() {
      // 单个三角形覆盖整个画布，坐标以球半径为单位
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(p, 0., 1.);
      point = p * vec2(2.5, 1.5);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec2 point;
    uniform sampler2D clouds;
    uniform vec2 look;
    uniform float time;
    out vec4 color;
    const float PI = 3.14159265;
    const vec3 ice = vec3(.35, .67, 1.);
    const vec3 iris = vec3(.64, .42, 1.);

    // 环带间隙和细纹。像素覆盖多个细纹时衰减，避免移动时闪烁。
    float rings(float r, float pixel) {
      float line = .5 + .26*sin(r*97.) + .17*sin(r*47.) + .12*sin(r*24.);
      float fine = (.14*sin(r*368.) + .12*sin(r*614.)) * (1.-smoothstep(.002,.014,pixel));
      float band = smoothstep(1.23,1.55,r) * (1.-smoothstep(1.85,2.19,r));
      band *= .24 + .76*smoothstep(.012,.026,abs(r-1.81));
      return band*(.55 + .39*line + fine)
        + .41*exp(-abs(r-2.125)*140.) + .25*exp(-abs(r-1.32)*110.);
    }

    void main() {
      float tilt = .47 + .04*look.x + .018*sin(time*.24);
      vec2 p = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt))*point;
      float slope = .20 + look.y*.035 + .015*sin(time*.33);
      vec3 axis = vec3(0., sqrt(1.-slope*slope), slope);
      vec3 light = normalize(vec3(-.83,.61,-.15));
      float d = length(p);
      float aa = fwidth(d);
      float depth = sqrt(max(0., 1.-d*d));
      vec3 normal = vec3(p, depth);
      vec3 hit = vec3(p, -p.y*axis.y/axis.z);
      float radius = length(hit);
      float width = fwidth(radius);
      float facing = clamp(.5 + dot(light.xy,p)*.5,0.,1.);
      vec3 tint = mix(iris, ice, smoothstep(-.46,.85, -p.x));
      float haze = exp(-max(d-1.,0.)*9.)*(.13+.56*facing);
      haze += exp(-abs(d-1.)*65.)*.75*facing;
      vec4 result = vec4(tint*haze,haze);

      if (d < 1.+aa) {
        vec3 local = vec3(p.x,dot(normal,axis),depth*axis.y-p.y*axis.z);
        vec2 uv = vec2(atan(local.z,local.x)/(2.*PI) + time*.009 + look.x*.026,
                       asin(clamp(local.y,-1.,1.))/PI+.5);
        vec3 albedo = texture(clouds, uv).rgb;
        float diffuse = dot(normal, light);
        float rim = 1.-depth;
        // 正面大气散射、背面反射光和星环投影
        float ray = -local.y/dot(light,axis);
        float shadow = ray > 0. ? rings(length(normal+ray*light),.02) : 0.;
        vec3 globe = albedo*(.08+.84*pow(max(0.,diffuse+.13),.82))*(1.-.6*shadow);
        globe += vec3(.035,.04,.115)*(.55+.45*local.y);
        globe += tint*(.12+.44*facing)*pow(rim,2.);
        globe += vec3(.73,.85,1.)*pow(rim,6.)*facing;
        globe += vec3(.33,.11,.42)*pow(max(.0,-p.y),3.);
        result = mix(result,vec4(globe,1.),1.-smoothstep(1.-aa,1.+aa,d));
      }
      // 前半环遮挡球体，后半环落入球体的影锥
      if (radius < 2.32 && radius > 1.12 && (d >= 1. || hit.z > depth)) {
        float shadow = dot(hit,light)<0. ? smoothstep(.85,1.14,length(cross(hit,light))) : 1.;
        float a = clamp(rings(radius,width),0.,1.);
        vec3 dust = mix(vec3(.43,.57,1.),vec3(1.,.77,.99),.5+.5*sin(radius*17.));
        dust = (dust + .25*a + vec3(.05,.11,.15)*(-p.x)) * (.27+.8*shadow);
        result = mix(result,vec4(dust,1.),a);
      }
      color = result;
    }`;

  const createProgram = (gl) => {
    const program = gl.createProgram();
    const attach = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    };
    attach(gl.VERTEX_SHADER, vertex);
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    return program;
  };

  function start() {
    const canvas = document.createElement("canvas");
    const map = new Image();
    let gl, frame, resize;
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };

    function dispose() {
      events.abort();
      map.onload = null;
      cancelAnimationFrame(frame);
      resize?.disconnect();
      canvas.remove();
      scene.style.removeProperty("--dx");
      scene.style.removeProperty("--dy");
      if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }

    map.onload = () => {
      try {
        gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
        if (!gl) return;
        canvas.addEventListener("webglcontextlost", dispose, options);
        const program = createProgram(gl);
        const time = gl.getUniformLocation(program, "time");
        const look = gl.getUniformLocation(program, "look");
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, map);
        gl.generateMipmap(gl.TEXTURE_2D);
        // 限制高分屏的像素开销，同时给星环细纹保留一定的超采样。
        const fit = () => {
          const width = Math.min(1200, Math.round(planet.clientWidth * Math.max(1.5, devicePixelRatio)));
          if (width === canvas.width && canvas.height === Math.round(width * .6)) return;
          canvas.width = width;
          canvas.height = Math.round(width * .6);
          gl.viewport(0, 0, width, canvas.height);
        };
        fit();
        resize = new ResizeObserver(fit);
        resize.observe(planet);

        let x = 0, y = 0, targetX = 0, targetY = 0, last = -100, elapsed = 0;
        window.addEventListener("pointermove", (event) => {
          targetX = event.clientX / innerWidth * 2 - 1;
          targetY = event.clientY / innerHeight * 2 - 1;
        }, options);
        document.addEventListener("pointerleave", () => { targetX = targetY = 0; }, options);

        const draw = (now) => {
          frame = requestAnimationFrame(draw);
          const moving = Math.abs(x-targetX) + Math.abs(y-targetY) > .002;
          if (now-last < (moving ? 32 : 80)) return;
          elapsed += Math.min(100, now-last) / 1000;
          last = now;
          if (moving) {
            x += (targetX-x)*.15;
            y += (targetY-y)*.15;
            scene.style.setProperty("--dx", (x*10).toFixed(2) + "px");
            scene.style.setProperty("--dy", (y*8).toFixed(2) + "px");
          }
          gl.uniform1f(time, elapsed);
          gl.uniform2f(look,x,y);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        planet.appendChild(canvas);
        draw(performance.now());
      } catch (error) {
        dispose();
        console.warn("星环场景已使用静态预览", error);
      }
    };
    map.src = "./src/img/orbit-clouds.webp";
    return dispose;
  }

  // 只为前台可见的星空分配上下文，避免多个新标签页占用显存。
  function sync() {
    const enabled = !document.hidden && document.documentElement.dataset.theme === "orbit"
      && !document.body.classList.contains("has-wallpaper") && !reduced.matches;
    if (enabled && !stop) stop = start();
    if (!enabled && stop) {
      stop();
      stop = null;
    }
  }

  // 首屏先显示静态行星，纹理加载不阻塞页面原有的 onload。
  window.addEventListener("load", () => {
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    observer.observe(document.body, { attributeFilter: ["class"] });
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
  }, { once: true });
})();
