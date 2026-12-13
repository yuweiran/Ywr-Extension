/* 量子核心：正交投影的球形转子、两道悬浮陀螺环和被指针扰动的粒子流。 */
(() => {
  const scene = document.querySelector(".quantum-scene");

  const uniforms = `#version 300 es
    precision highp float;
    uniform vec2 size, center, cursor, tilt;
    uniform float time, radius, gravity, ratio;
    const float tau = 6.2831853;
  `;

  // 由序号生成粒子初始相位和深度，无需逐帧传输顶点。
  const flowVertex = uniforms + `
    out vec4 tint;
    out float bead;
    float hash(float p) {
      p = fract(p*.1031);
      p *= p + 33.33;
      return fract(p*(p+p));
    }
    void main() {
      float id = float(gl_VertexID);
      float row = floor(id/580.);
      float seed = hash(id+87.);
      float u = fract((mod(id,580.) + .16*seed)/580. + time*.026 + row*.0017);
      float v = mod(row,48.)/47.;
      bool spray = row >= 96.;
      bead = step(103.,row);
      if (bead>0.) {
        u = fract((mod(id,580.)+.45)/8. + .023*time)*.32;
        v = hash(id+11.);
      }
      bool far = row >= 48. && !spray;
      // 投影旋转波面，丝束从左侧的波腹挤入波节后向核心汇聚。
      float phase = 17.4*u - .6*sin(time*.42) + (far ? 1.64 : 0.);
      float angle = 3.55*v + 1.75*sin(phase*.74) + .32*time;
      float spread = .045 + .12*abs(sin(phase*.85-.1));
      float z = cos(angle)*spread;
      float y = .42 + .16*sin(phase-1.68 + .31*v) + spread*sin(angle);
      y = mix(y,.41,smoothstep(.26,.42,u));
      y += (.23*sin(phase-1.2+.7*v)+spread*sin(angle))*smoothstep(.6,.96,u);
      float x = u + z*.13;
      vec2 p = vec2(x*size.x,(y + z*tilt.y*.18)*size.y);
      float width = (.72+.43*seed+z*1.4);
      float fade = 1. - smoothstep(.20,.39,x)*(1.-smoothstep(.66,.85,x));
      if (spray && bead==0.) {
        p.y += (hash(id+22.)-.5)*size.y*.62;
        width *= 1. + 2.4*pow(seed,6.);
      }
      vec2 delta = cursor - p;
      float force = gravity*exp(-dot(delta,delta)/(.065*size.y*size.y));
      p += force * (delta*.77 + vec2(-delta.y,delta.x)*.42);
      vec3 ink = mix(vec3(.0,.25,.32),vec3(.0,.76,.65),v);
      if (far) ink = mix(vec3(.0,.49,.52),vec3(.40,.78,.82),v);
      if (spray && hash(id)>.87) ink = vec3(.95,.53,.12);
      float alpha = fade*(spray ? .52 : .7)*smoothstep(.01,.24,p.y/size.y);
      alpha *= 1.-smoothstep(.65,.82,p.y/size.y);
      alpha *= .25+.75*smoothstep(.12,.55,length(p-center)/size.y);
      if (bead>0.) {
        width = 4. + 10.*seed;
        alpha = smoothstep(.0,.05,u)*(1.-smoothstep(.22,.32,u));
        ink = seed<.6 ? vec3(.0,.66,.62) : vec3(.17,.31,.37);
      }
      gl_Position = vec4(p/size*2.-1.,0.,1.);
      gl_PointSize = max(1.,ratio*width*(1.25+.8*force));
      tint = vec4(ink,alpha);
    }`;
  const flowFragment = `#version 300 es
    precision mediump float;
    in vec4 tint;
    in float bead;
    out vec4 color;
    void main() {
      vec2 p = gl_PointCoord*2.-1.;
      float d = length(p);
      color = vec4(tint.rgb,tint.a*(1.-smoothstep(.56,1.,d)));
      if (bead>0.) {
        vec3 n = vec3(p,sqrt(max(0.,1.-d*d)));
        float light = dot(n,vec3(-.43,-.54,.72));
        color.rgb = tint.rgb*(.55+.51*light)+.84*pow(max(0.,light),26.);
        color.rgb += vec3(.28,.45,.48)*pow(d,5.);
        color.a = tint.a*(1.-smoothstep(.88,1.,d));
      }
    }`;

  const coreVertex = uniforms + `
    out vec2 p;
    void main() {
      vec2 corner = vec2(gl_VertexID & 1,gl_VertexID >> 1);
      p = (corner*2.-1.)*1.65;
      gl_Position = vec4((center+p*radius)/size*2.-1.,0.,1.);
    }`;

  const coreFragment = uniforms + `
    in vec2 p;
    out vec4 color;
    const vec3 teal = vec3(.06,1.,.86);
    const vec3 amber = vec3(1.,.63,.08);
    const vec3 ink = vec3(.018,.058,.08);
    const vec3 light = vec3(-.57,.76,.31);
    float arc(float x, float r, float w) {
      return 1.-smoothstep(w,w+.009,abs(x-r));
    }
    // 反射灯箱、顶部天光与底座反光。深色金属保留刀口高光。
    vec3 finish(vec3 normal, float ceramic) {
      vec3 r = reflect(vec3(0,0,-1),normal);
      float diffuse = .5+.5*dot(light,normal);
      float fresnel = pow(1.-max(normal.z,0.),3.);
      float softbox = smoothstep(.52,.84,dot(r,light));
      float strip = smoothstep(.956,.993,dot(r,vec3(.94,.18,.29)));
      vec3 dark = ink + vec3(.19,.23,.25)*diffuse*diffuse;
      vec3 white = vec3(.32,.42,.49) + diffuse*vec3(.74,.69,.65);
      vec3 surface = mix(dark,white,ceramic);
      surface += vec3(.86,.95,1.)*(softbox*.43 + strip*.48 + fresnel*.48);
      surface += teal*max(0., -r.y-.62)*.72;
      return surface;
    }

    // 正交视线与球面交点。按距转轴的极角分配瓷片、散热槽、光纤与透镜。
    vec3 rotor(vec3 n) {
      vec2 direction = vec2(-.52,.21) + tilt*vec2(.21,.16);
      direction += vec2(.16*sin(time*.37),.1*sin(time*.53));
      vec3 axis = normalize(vec3(direction,1.));
      vec3 right = normalize(cross(vec3(0,1,0),axis));
      vec2 uv = vec2(dot(n,right),dot(n,cross(axis,right)));
      float lon = atan(uv.y,uv.x)/tau;
      float lat = dot(n,axis);
      float t = lon+time*.027;
      float seam = abs(fract(t*7.)-.5);
      vec3 metal = finish(n,0.);
      vec3 shell = finish(n,1.);
      vec3 c = metal;
      if (lat < .63 && lat > -.63) {
        float edge = abs(lat);
        float cut = abs(fract((lon-time*.018)*6.)-.5);
        if (edge>.16 && edge<.58 && cut>.025) {
          c = mix(metal,shell,.96);
          c *= .63+.37*smoothstep(.16,.23,edge);
          c *= .72+.28*smoothstep(.02,.05,cut);
          if (cut>.30 && cut<.45 && edge<.32) c *= .45+.55*step(.42,fract(cut*33.));
          if (edge>.495 && edge<.524 && cut<.20) c = mix(ink,amber,step(.08,cut));
        }
        if (edge<.12) c = metal*.44;
        c += teal*(arc(edge,.063,.012)+.18*exp(-edge*10.));
      } else if (lat>.63) {
        float r = length(uv);
        if (seam>.022 && r>.60) {
          c = mix(metal,shell,.23)*(.75+.25*step(.042,seam));
          if (r>.697 && seam>.32) c = mix(ink,metal,.38);
          c += amber*arc(r,.67,.013)*step(seam,.18);
        } else c *= .42;
        c += teal*(.17*exp(-abs(r-.6)*16.) + arc(r,.603,.007));
        if (r<.56) {
          float index = fract((lon-time*.023)*48.);
          c = metal*.44 + shell*(arc(r,.514,.028)*step(.42,index)*.38);
          c += shell*arc(r,.456,.008)*.62;
        }
        if (r<.44) {
          float energy = .77+.15*sin(time*1.43);
          vec3 glass = normalize(vec3(uv*2.,sqrt(max(0.,1.-4.*r*r))));
          c = ink + finish(glass,.0)*.42;
          c += teal*(.46*exp(-abs(r-.31)*18.) + energy*arc(r,.317,.028));
          c += teal*(arc(r,.145,.008)*.74 + .19*arc(r,.248,.012));
          c += vec3(.69,1.,.99)*energy*1.6*exp(-r*r*104.);
        }
      }
      c += teal*.4*exp(-abs(abs(lat)-.63)*39.);
      return c;
    }

    // 环的局部坐标系中，分别求视线与端面、内壁和外壁的最近交点。
    void hoop(vec2 point, vec2 axis, float pitch, float mid, float halfWidth, float spin,
              inout float depth, inout vec3 result) {
      vec2 tangent = vec2(axis.y,-axis.x);
      float x = dot(point,tangent), y = dot(point,axis);
      float s = sqrt(1.-pitch*pitch);
      float inner = mid-halfWidth;
      float outer = mid+halfWidth;
      float h = halfWidth*.72;
      if (abs(x)>outer) return;
      float z = (h-y*s)/pitch;
      float v = y*pitch-z*s;
      float r = length(vec2(x,v));
      float side = 0.;
      vec3 normal = vec3(axis*s,pitch);
      if (r>outer || r<inner) {
        side = r>outer ? 1. : -1.;
        r = mid+side*halfWidth;
        v = -side*sqrt(max(r*r-x*x,0.));
        z = (y*pitch-v)/s;
        if (abs(s*y+pitch*z)>h) return;
        normal = side*vec3(tangent*x+axis*v*pitch,-v*s)/r;
      }
      if (z<depth) return;
      depth = z;
      float angle = atan(v,x)/tau + spin;
      float lane = (r-mid)/halfWidth;
      float edge = abs(fract(angle*6.)-.5);
      vec3 c = finish(normal,.05);
      if (side==0.) {
        float mark = step(.44,fract(angle*66.));
        if (edge>.037) c = finish(normal,.56+.23*cos(angle*tau*2.));
        c *= 1.-.45*smoothstep(.68,.97,abs(lane));
        if (lane<-.52) c = ink + teal*.58;
        if (lane>.46 && edge>.32) c = mix(ink,c,.54+.46*mark);
        if (edge<.03) c = ink;
        if (edge<.014) c = amber;
      } else {
        float belt = abs((s*y+pitch*z)/h);
        c *= .53+smoothstep(.7,.98,belt);
        c += teal*(1.-smoothstep(.09,.33,belt))*.9*step(.06,edge);
      }
      result = c;
    }

    vec4 trace(vec2 point) {
      float d = length(point);
      float depth = -2.;
      vec3 c = vec3(0.);
      float a = .48+.21*sin(time*.36)+.16*tilt.x;
      float b = -.74 + .34*sin(time*.27) - .16*tilt.y;
      vec2 axis = vec2(sin(a),cos(a));
      float pitch = .60+.065*tilt.y;
      if (d<1.) {
        depth = sqrt(1.-d*d);
        vec3 hit = vec3(point,depth);
        c = rotor(hit);
        // 主环在瓷片上的投影
        vec3 plane = vec3(axis*sqrt(1.-pitch*pitch),pitch);
        float t = -dot(hit,plane)/max(.001,dot(light,plane));
        if (t>0.) {
          float shadow = 1.-smoothstep(.02,.19,abs(length(hit+t*light)-1.245));
          c *= 1.-.38*shadow;
        }
      }
      hoop(point,axis,pitch,1.245,.078,-time*.037,depth,c);
      hoop(point,vec2(sin(b),cos(b)),.80+.05*tilt.x,1.50,.037,time*.026,depth,c);
      return vec4(min(c,vec3(1.)),step(-1.7,depth));
    }
    void main() {
      if (length(p)>1.61) discard;
      // 仅芯体在像素对角线上取两次样，减轻细窄环带自转时的闪烁。
      vec2 shift = .25*fwidth(p);
      vec4 pair = trace(p+shift)+trace(p-shift);
      if (pair.a==0.) discard;
      color = vec4(pair.rgb/pair.a,.5*pair.a);
    }`;

  function program(gl, vertex, fragment) {
    const result = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(result, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
    const locations = {};
    for (const name of ["size", "center", "time", "radius", "tilt", "cursor", "gravity", "ratio"]) {
      locations[name] = gl.getUniformLocation(result, name);
    }
    return { result, ...locations };
  }

  function start() {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      depth: false, alpha: true, antialias: false, powerPreference: "low-power",
    });
    if (!gl) return;
    const events = new AbortController();
    const options = { signal: events.signal, passive: true };
    let frame, observer;
    const dispose = () => {
      cancelAnimationFrame(frame);
      events.abort();
      observer?.disconnect();
      canvas.remove();
      if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
    try {
      const rotor = program(gl, coreVertex, coreFragment);
      const flow = program(gl, flowVertex, flowFragment);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      canvas.addEventListener("webglcontextlost", dispose, options);
      let width, height, x, y, radius, ratio;
      const fit = () => {
        width = scene.clientWidth;
        height = scene.clientHeight;
        if (!width || !height) return;
        // 共用静态芯体的定位，画布只覆盖上方场景，最多渲染 150 万像素。
        const box = getComputedStyle(scene, "::after");
        x = parseFloat(box.left);
        y = height - parseFloat(box.top);
        radius = parseFloat(box.width) / 3.3;
        ratio = Math.min(2, Math.sqrt(1500000 / (width * height)));
        const w = Math.round(width * ratio), h = Math.round(height * ratio);
        if (canvas.width === w && canvas.height === h) return;
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      };
      fit();
      observer = new ResizeObserver(fit);
      observer.observe(scene);
      let px = 0, py = 0, force = 0, aimX = 0, aimY = 0, dx = 0, dy = 0;
      window.addEventListener("pointermove", (event) => {
        px = event.clientX;
        py = height - event.clientY;
        aimX = px / width * 2 - 1;
        aimY = 1 - event.clientY / innerHeight * 2;
      }, options);
      document.addEventListener("pointerleave", () => { px = py = aimX = aimY = 0; }, options);

      let last = -100, elapsed = 0;
      const draw = (now) => {
        frame = requestAnimationFrame(draw);
        const active = Math.abs(dx - aimX) + Math.abs(dy - aimY) > .005;
        if (now - last < (active ? 31 : 61)) return;
        elapsed += Math.min(100, now - last) / 1000;
        last = now;
        dx += (aimX - dx) * .14;
        dy += (aimY - dy) * .14;
        force += ((py > 0 ? 1 : 0) - force) * .22;
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (width > 620) {
          gl.useProgram(flow.result);
          gl.uniform2f(flow.size, width, height);
          gl.uniform2f(flow.center, x, y);
          gl.uniform1f(flow.time, elapsed);
          gl.uniform1f(flow.ratio, ratio);
          gl.uniform2f(flow.tilt, dx, dy);
          gl.uniform2f(flow.cursor, px, py);
          gl.uniform1f(flow.gravity, force);
          gl.drawArrays(gl.POINTS, 0, 580 * 103 + 8);
        }
        gl.useProgram(rotor.result);
        gl.uniform2f(rotor.size, width, height);
        gl.uniform1f(rotor.radius, radius);
        const lift = radius * (dy * .036 + .046 * Math.sin(elapsed * 1.4));
        gl.uniform2f(rotor.center, x + dx * radius * .05, y + lift);
        gl.uniform2f(rotor.tilt, dx, dy);
        gl.uniform1f(rotor.time, elapsed);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      draw(performance.now());
      scene.appendChild(canvas);
      return dispose;
    } catch (error) {
      dispose();
      console.warn("量子核心使用静态预览", error);
    }
  }

  ThemeSwitcher.registerScene("quantum", start);
})();
