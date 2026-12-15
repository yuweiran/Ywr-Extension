// 深海鲸落：用同一套曲面生成伞体、褶皱口腕和缘触手。远景使用低细分网格。
const $abyssJellyfish = (() => {
  // 参照 2172 × 724 海景中的伞口中心、直径和朝向（度），从远到近排列。
  const school = [
    [1105,556,12,5], [1595,79,8,6], [1632,304,11,9], [1640,161,10,6], [2040,24,11,8],
    [1716,25,16,4], [1499,228,27,17], [2146,154,31,2], [1999,440,32,11], [2049,493,34,14],
    [2141,270,37,15], [1279,518,41,22], [2142,428,46,12], [1553,130,47,-4],
    [1657,73,56,19], [2075,357,63,22], [2110,48,74,-4], [1388,398,99,-14],
    [1605,244,109,29], [1930,535,117,20], [1880,222,434,20],
  ];

  const vertex = `#version 300 es
    layout(location=0) in vec3 grid;
    layout(location=1) in vec4 animal;
    uniform float time, aspect;
    uniform vec2 look;
    out vec3 point, coord;
    out float strength;

    mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    float hash(float x) { return fract(437.27 * sin(15.83*x)); }

    // 触手也取伞面 v=1 的位置作根部，确保收伞时仍然相连。
    vec3 bell(float a, float v, float beat, float slow) {
      float fold = pow(v, 6.);
      float squeeze = .5+.5*sin(beat+.33*sin(beat)-.48*v);
      float phi = v*1.58 + fold*.23*squeeze;
      float scallop = .024*cos(32.*a)-.006*cos(64.*a)+.022*sin(8.*a + slow);
      float r = sin(phi)*(1.03-.034*squeeze-.12*squeeze*v*v + .014*cos(16.*a)*v);
      return vec3(cos(a)*r, -(.91+.072*squeeze)*cos(phi) + scallop*fold, sin(a)*r);
    }

    void main() {
      float u = grid.x, v = grid.y, part = grid.z;
      float size = animal.z;
      float depth = sqrt(size / 434.);
      float seed = animal.x * .037 + animal.y * .051;
      float slow = time*(.24+.23*hash(seed)) + seed;
      float beat = time*(2.65-.95*depth+.75*hash(seed+2.)) + seed*3.;
      // 快速挤水，缓慢舒展。伞缘稍晚于伞顶收缩，随后身体向前滑行。
      float thrust = sin(beat-.7);
      float yaw = .22*sin(slow);
      float roll = radians(animal.w) + .078*sin(slow+.7) + .025*look.x;
      float tilt = .29 + .085*sin(slow*.83) - .04*look.y;
      vec3 p;
      if (part == 0.) {
        p = bell(u * 6.2831853, v, beat, slow);
      } else {
        // 水流沿口腕向下传播，远端的弯折滞后于伞体，触手从收缩中的伞缘伸出。
        float wave = beat-5.*v;
        float angle = part*2.4;
        if (part < 7.) {
          float s = u*2.-1.;
          float edge = s*s;
          float curl = 28.*v + angle + .8*sin(slow-8.*v);
          float flare = (.18+.043*sin(curl))*(1.-v*v)*s;
          float twist = angle+2.*v+.65*sin(7.*v-slow+part);
          vec2 axis = vec2(cos(twist),sin(twist));
          vec2 frill = axis*(.13+.18*v) + turn(1.+.89*sin(curl*.48))*axis*flare;
          frill += vec2(-axis.y,axis.x)*edge*(.029*sin(130.*v+part)+.013*sin(260.*v+angle));
          p = vec3(frill.x, -.28+v*(2.36+hash(part)*.98), frill.y);
          p.y += .024*edge*sin(103.*v+angle) + .041*sin(wave);
        } else {
          float k = hash(part);
          p = bell(angle, 1., beat, slow);
          p.xz *= 1.-.54*v;
          p.y += v*(2.32+1.54*k);
          p.x += (u-.5)*(.004+.005*k)*(1.-.63*v)/depth;
          p.xz += v*vec2(.15*sin(wave+angle)+.045*cos(25.*v-slow+angle),.18*cos(12.*v+angle-slow));
        }
        p.x += v*(.28*sin(6.*v-slow+part*.5) + .32*sin(wave*.58));
        p.z += v*.25*cos(part+slow-7.*v);
        p.y -= .13*v*sin(wave);
      }
      p.xz = turn(yaw)*p.xz;
      p.yz = turn(tilt)*p.yz;
      p.xy = turn(roll)*p.xy;
      float trail = max(p.y,0.);
      p.x += trail*(.09*sin(2.8*trail-slow) - .16*trail*depth);
      point = p;
      coord = grid;
      strength = .08+.92*pow(depth,1.34);
      // 深度决定视差。窄屏略微收拢，给中央时钟和搜索框留出空间。
      vec2 center = animal.xy / vec2(2172.,724.);
      float narrow = 1.-smoothstep(1.1, 2.6, aspect);
      float compact = 1.-smoothstep(.82,1.15,aspect);
      float radius = .5*size/2172. * (1.+.28*narrow-.36*compact);
      center.x += (.87-center.x)*.42*narrow + .018*compact;
      center.y += narrow*(.33-center.y)*.24;
      center.y -= .12*smoothstep(.53,.77,center.y);
      vec2 drift = vec2(.012*sin(slow)+.006*cos(.69*slow), .035*cos(slow)-.026*thrust);
      vec2 scale = radius * vec2(1., clamp(aspect,1.,3.12));
      center.y = max(center.y, scale.y+.044);
      center += drift*(.37+.63*sin(2.72*depth))+depth*look*vec2(.007,-.012);
      center.x = clamp(center.x, scale.x, 1.-scale.x);
      vec2 pos = center + p.xy*scale/(1.-p.z*.055);
      gl_Position = vec4(2.*pos.x-1.,1.-2.*pos.y,0.,1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec3 point, coord;
    in float strength;
    uniform sampler2D grain;
    uniform float time;
    out vec4 color;

    float noise(vec2 p) { return texture(grain, p/128.).r; }

    // 水面光纹沿伞顶滑动，随深度消隐。
    float caustic(vec2 p) {
      p *= 7.;
      p += 1.1*sin(p.yx*1.22 + time*.57) + .37*sin(p*.78 - time*.29);
      vec2 bands = abs(sin(p+sin(p.yx*.75)));
      return (.22 + .93*exp(-5.*max(bands.x,bands.y))) * exp(-8.*min(bands.x,bands.y));
    }

    void main() {
      float v = coord.y;
      vec3 blue = vec3(.19,.45,1.);
      vec3 rose = vec3(1.,.49,.84);
      vec3 white = vec3(1.,.93,1.);
      vec3 light;
      float opacity;
      if (coord.z == 0.) {
        vec3 n = normalize(cross(dFdy(point),dFdx(point)));
        float a = coord.x*6.2831853;
        float edge = pow(1.-abs(n.z),2.);
        float lip = smoothstep(.69,1.,v);
        float hot = exp(-8.*dot(point.xy,point.xy));
        float line = .5+.5*cos(a*32. + 1.26*sin(3.*v+a*4.));
        float vein = pow(line,10.)*smoothstep(0.,.34,v);
        float rays = noise(point.xy*11.+.23*time);
        float sparkle = smoothstep(.88,.98,noise(vec2(cos(a),sin(a))*v*58.));
        float shine = pow(max(0.,dot(n,normalize(vec3(-.28,-.69,.64)))),12.);
        float water = caustic(point.xz)*max(0.,-point.y);
        light = mix(blue, rose, .12+.68*lip+.37*hot);
        light += white*(.61*edge+.12*vein+.14*rays+.42*shine+.84*sparkle);
        light += vec3(1.,.8,.52)*(.9*hot+1.4*water);
        opacity = .23+.28*edge+.24*lip+.16*vein*rays+.14*rays+.36*water;
        opacity += .34*smoothstep(.962,1.,v)+.18*shine+.24*sparkle;
      } else if (coord.z < 7.) {
        vec3 n = normalize(cross(dFdx(point),dFdy(point)));
        float edge = pow(abs(coord.x*2.-1.),3.);
        float ridge = pow(1.-abs(n.z),2.);
        float folds = .5+.5*cos(coord.x*24.+14.*v+coord.z);
        light = mix(blue,rose,.28+.49*folds);
        light += white*(.13*folds+.7*ridge+.42*edge);
        opacity = (.33+.2*edge+.09*folds+.38*ridge)*(1.-smoothstep(.05,1.,v));
        opacity *= smoothstep(-.35,.15,point.y);
      } else {
        light = mix(blue,white,.64+.21*sin(16.*v+coord.z-time));
        opacity = .38*(1.-v);
      }
      vec3 rgb = min(light*opacity,vec3(1.))*strength;
      color = vec4(rgb,max(rgb.r,max(rgb.g,rgb.b)));
    }`;

  function mesh(gl, animals, detail) {
    const vertices = [], indices = [];
    function surface(part, columns, rows) {
      const start = vertices.length / 3;
      for (let y = 0; y <= rows; y++) {
        for (let x = 0; x <= columns; x++) {
          vertices.push(x / columns, y / rows, part);
          if (x && y) {
            const i = start + y * (columns + 1) + x;
            const j = i - columns - 1;
            indices.push(j-1, i-1, i, j-1, i, j);
          }
        }
      }
    }
    surface(0, 32*detail, 8*detail);
    for (let i=1; i<=6; i++) surface(i, 2*detail, 32*detail);
    for (let i=7; i<7+10*detail; i++) surface(i, 1, 16*detail);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    function attribute(index, data, size) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index, size, gl.FLOAT, false, 0, 0);
    }
    attribute(0, vertices, 3);
    attribute(1, animals.flat(), 4);
    gl.vertexAttribDivisor(1, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const count = indices.length;
    return () => {
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, animals.length);
    };
  }

  return function (gl, createProgram) {
    const program = createProgram(gl, vertex, fragment);
    const time = gl.getUniformLocation(program, "time");
    const look = gl.getUniformLocation(program, "look");
    const aspect = gl.getUniformLocation(program, "aspect");
    const distant = mesh(gl, school.slice(0,-1), 1);
    const near = mesh(gl, school.slice(-1), 5);
    return (elapsed, x, y) => {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(program);
      gl.uniform1f(time, elapsed);
      gl.uniform2f(look, x, y);
      gl.uniform1f(aspect, w / h);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      distant();
      near();
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };
  };
})();
