// 末世余烬：从背包下方沿布料经线向左积分，每段保留弧长，阵风传至破边时再卷起。
(() => {
  const city = document.querySelector(".wasteland-city");
  const image = city.querySelector("img");
  // 2172 × 724 全景中只有这块区域需要绘制，留出布条上下翻卷的空间。
  const left = 142, top = 266, width = 210, height = 224;
  const columns = 44, rows = 58;

  function cloth() {
    const vertices = new Float32Array((columns+1)*(rows+1)*5);
    const triangles = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const n = j*(columns+1)+i;
        vertices[5*n] = 338-i*4;
        vertices[5*n+1] = 282+j*3+i*1.2;
        if (i && j) {
          const prev = n-columns-1;
          triangles.push(prev-1, prev, n, prev-1, n, n-1);
        }
      }
    }

    function update(t) {
      const { sin, cos } = Math;
      const gust = .64+.23*sin(1.47*t)+.13*sin(2.17*t+.4);
      const length = Math.hypot(4,1.2), rest = Math.atan(.3);
      for (let j=0; j<=rows; j++) {
        const start = j*(columns+1)*5, root = vertices[start+1];
        let x = 338, y = root, z = 0;
        // 上层狭长布条受风更快。下摆的折痕和碎边各自有少许相位差。
        const strip = (root-338)/23;
        const delay = .46*Math.tanh(strip)+.13*sin(strip*1.65);
        for (let i=0; i<=columns; i++) {
          const k = start+i*5;
          if (i) {
            const d = (i-.5)*4;
            const free = Math.min(1, Math.max(0,(d-10)/145));
            const wave = 4.38*t - d*.048 + delay;
            const curl = 7.6*t - d*.092 - strip;
            const breeze = sin(2.04*t-d*.012+.4*delay);
            const bend = rest + free*(gust*(.67*sin(wave)+.20*breeze)
                         + free*.23*cos(curl) - .115);
            const twist = free*(.32*cos(wave)+.13*sin(curl+strip*2.5));
            const step = length*cos(twist);
            x -= step*cos(bend);
            y += step*sin(bend);
            z += length*sin(twist);
          }
          vertices[k+2] = x;
          vertices[k+3] = y;
          vertices[k+4] = z;
        }
      }
    }
    return {vertices, indices:new Uint16Array(triangles), update};
  }

  const vertex = `#version 300 es
    layout(location=0) in vec2 texel;
    layout(location=1) in vec3 position;
    uniform bool fabric;
    out vec2 uv;
    out vec3 surface;
    void main() {
      uv = texel;
      surface = position;
      vec2 p = fabric ? position.xy + position.z*vec2(-.19,.12) : texel;
      p = (p-vec2(${left}.,${top}.))/vec2(${width}.,${height}.);
      gl_Position = vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    uniform bool fabric;
    uniform sampler2D clothMap;
    in vec2 uv;
    in vec3 surface;
    out vec4 color;

    // 披风是深赭红，透过破口的天光偏黄。仅在衣摆轮廓内按色差保留细丝和孔洞。
    float coverage(vec3 c) {
      float x = uv.x, y = uv.y;
      if (x<170. || x>334. || y>452. || y<300.) return 0.;
      if (x<193. && (y<379. || y>422.)) return 0.;
      if (y<342. && x<max(271., 611.-y)) return 0.;
      if (y>424. && x>333.-.46*(y-424.)) return 0.;
      if (y>442. && x<250.) return 0.;
      float red = 1.-smoothstep(.445,.60,c.g/max(c.r,.1));
      float dark = 1.-smoothstep(.26,.36,c.g);
      float inside = smoothstep(352.,360.,y)*smoothstep(245.,281.,x)
                   * (1.-smoothstep(390.,404.,y));
      return max(inside,max(dark,red));
    }

    // 露出的天光覆盖整个摆动前的轮廓，边缘在远处烟尘中渐隐。
    vec4 haze(vec2 p) {
      float upper = 377.-37.*smoothstep(180.,199.,p.x)-40.*smoothstep(276.,335.,p.x);
      float lower = 419.+23.*smoothstep(188.,205.,p.x)+10.*smoothstep(244.,280.,p.x)
                  - 21.*smoothstep(304.,335.,p.x);
      float a = smoothstep(164.,173.,p.x)*(1.-smoothstep(326.,334.,p.x+.38*max(0.,p.y-417.)));
      a *= smoothstep(upper-15.,upper,p.y)*(1.-smoothstep(lower,lower+10.,p.y));
      float sun = smoothstep(175.,333.,p.x);
      float horizon = exp(-.011*(p.y-406.)*(p.y-406.));
      vec3 dust = mix(vec3(.71,.46,.23),vec3(1.,.62,.14),sun);
      dust += vec3(.20,.17,-.025)*horizon*(1.-smoothstep(236.,318.,p.x));
      dust += vec3(.08,.02,-.025)*smoothstep(379.,432.,p.y)*(1.-sun);
      dust -= vec3(.29,.18,-.03)*smoothstep(274.,333.,p.x)*smoothstep(383.,446.,p.y);
      dust -= vec3(.075,.05,.015)*smoothstep(405.,419.,p.y)*(1.-smoothstep(208.,292.,p.x));
      float beam = sin(.19*p.x+.11*p.y)+.32*sin(.62*p.x+.36*p.y);
      dust += .014*beam + .009*sin(p.x*.12+p.y*.17);
      return vec4(dust*a,a);
    }

    void main() {
      if (!fabric) {
        color = haze(uv);
        return;
      }
      vec2 st = (uv-vec2(${left}.,${top}.))/vec2(${width}.,${height}.);
      vec3 tex = texture(clothMap,st).rgb;
      float mask = coverage(tex);
      vec3 n = normalize(cross(dFdy(surface),dFdx(surface)));
      if (mask<.01) discard;
      float diffuse = dot(n,normalize(vec3(-.52,-.76,.4)));
      vec3 lit = tex*(1.+.52*(diffuse-.4));
      color = vec4(lit*mask,mask);
    }`;

  function start() {
    let frame, gl;
    const canvas = document.createElement("canvas");
    const events = new AbortController();
    function dispose() {
      events.abort();
      cancelAnimationFrame(frame);
      canvas.remove();
      if (gl && !gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }

    async function mount() {
      await image.decode();
      if (events.signal.aborted) return;
      gl = canvas.getContext("webgl2", {alpha:true, antialias:false, depth:false, powerPreference:"low-power"});
      if (!gl) return;
      canvas.addEventListener("webglcontextlost",dispose,{signal:events.signal});
      const program = gl.createProgram();
      for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const fabric = gl.getUniformLocation(program,"fabric");
      const {vertices,indices,update} = cloth();
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8);
      const bitmap = await createImageBitmap(image,left,top,width,height);
      try {
        if (events.signal.aborted) return;
        gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
      } finally {
        bitmap.close();
      }
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);

      canvas.className = "wasteland-cape";
      canvas.width = width*2;
      canvas.height = height*2;
      canvas.style.left = left/image.naturalWidth*100+"%";
      canvas.style.top = top/image.naturalHeight*100+"%";
      canvas.style.width = width/image.naturalWidth*100+"%";
      canvas.style.height = height/image.naturalHeight*100+"%";
      gl.viewport(0,0,canvas.width,canvas.height);
      const epoch = performance.now();
      let last = -Infinity;
      function draw(now) {
        frame = requestAnimationFrame(draw);
        if (now-last < 32) return;
        last = now;
        update((now-epoch)/1000);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
        gl.clear(gl.COLOR_BUFFER_BIT);
        for (let layer=0; layer<2; layer++) {
          gl.uniform1i(fabric,layer);
          gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        }
      }
      draw(epoch);
      city.appendChild(canvas);
    }
    mount().catch(error => {
      if (events.signal.aborted) return;
      dispose();
      console.warn("末世余烬已使用静态披风",error);
    });
    return dispose;
  }

  ThemeSwitcher.registerScene("wasteland",start);
})();
