// 绯月古堡：以飞行切线为朝向，把鹰的翼骨、飞羽和扇尾投影到月面前方。
(() => {
  const sky = document.querySelector(".gothic-flight");
  const { sin, cos, PI } = Math;
  const tau = 2 * PI;
  // 场景在后台会释放画布，保留飞行进度以便回到原位。
  let elapsed = 0;

  function eagle(ctx, angle, t, span) {
    const near = sin(angle), side = cos(angle);
    // 顺着转弯方向压低内翼。每轮短促振翅后展开双翼借气流滑行。
    const bank = .39 + .10*near + .08*sin(t*1.37);
    const beat = t*tau*1.86;
    const burst = Math.max(0, cos(t*.97)) ** 2;
    const lift = .12 + .048*sin(t*2.4) + .67*burst*sin(beat);
    const wrist = .065 + .10*cos(t*1.6) + .87*burst*sin(beat-.81);
    const bend = .23-.42*burst*cos(beat-1.1);
    const pitch = .06 + .07*sin(t*1.48) - .04*burst*cos(beat);
    const size = span/(1-.23*near);
    const cb = cos(bank), sb = sin(bank);
    const ci = cos(lift), si = sin(lift), co = cos(wrist), so = sin(wrist);

    // 横向、前向、高度。先绕脊柱倾斜，再投影到仰视的观察面。
    function project(x, f, h) {
      const across = x*cb - h*sb;
      const up = x*sb + h*cb + f*pitch;
      const z = across*near + f*side;
      const k = size/(1-.075*z);
      return [(across*side-f*near)*k, -(up*.74+z*.673)*k];
    }

    function shape(points, fill, edge, width) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (let i=1; i<points.length; i++) ctx.lineTo(...points[i]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }

    function wing(sign) {
      // 肩和腕分段旋转，最外侧的初级飞羽在下压时稍向后弯。
      function at(r, f, h=0) {
        const arm = Math.min(.5,r), hand = r-arm;
        return project(sign*(ci*arm+co*hand), f-.17*hand*burst*Math.max(0,si),
                       si*arm+so*hand+h+hand*hand*bend);
      }
      const dark = sign*near > 0 ? "#150b0e" : "#10090d";
      const rim = "rgba(246,156,96,.65)";
      const stroke = Math.max(.6,size*.012);

      // 覆羽之下的次级飞羽互相搭接，外侧羽尖逐渐分开。
      const edge = [at(.03,.06), at(.29,.095), at(.52,.135), at(.73,.084), at(.82,-.1)];
      for (let i=11; i>=0; i--) {
        const r = .07 + i*.06;
        const f = -.22+.085*r+.013*sin(i*1.3);
        edge.push(at(r+.072,f), at(r+.045,f-.008), at(r+.019,f+.02));
      }
      shape(edge, dark, "#090507", stroke);
      for (let i=0; i<8; i++) {
        const u = i/7;
        const root = .125-.235*u;
        const reach = .965+.117*sin(PI*u)-.14*u*u;
        const tip = .16-.37*u;
        shape([at(.57,root+.02), at(.79,root+.021), at(reach-.055,tip+.011,.018),
               at(reach,tip,.04), at(reach-.049,tip-.015,.012),
               at(.798-.07*u,root-.04), at(.57,root-.07)], dark, "#10070a", stroke);
      }
      shape([at(.023,.08), at(.26,.098,.012), at(.53,.145,.02), at(.81,.088),
             at(.74,-.038), at(.49,-.067), at(.32,-.1), at(.08,-.085)], "#241116");
      ctx.beginPath();
      ctx.moveTo(...at(.04,.095));
      ctx.quadraticCurveTo(...at(.3,.08,.04), ...at(.53,.14,.015));
      ctx.lineTo(...at(.8,.1));
      ctx.quadraticCurveTo(...at(.89,.125), ...at(.965,.16,.04));
      ctx.lineWidth = stroke;
      ctx.strokeStyle = rim;
      ctx.stroke();
    }

    const front = near*cb > .91*sb ? 1 : -1;
    wing(-front);
    // 转弯时尾羽展开掌舵。
    const tail = [project(0,-.085,0)];
    const spread = .153+.025*sin(t*1.6);
    for (let i=-5; i<=5; i++) {
      const f = -.49+.07*(i/5)**2;
      tail.push(project(spread*i/5-.026,f,.025),project(spread*(i+.39)/5-.026,f+.016,.025));
    }
    shape(tail,"#130b10","#090609",.55);

    const head = project(0,.245,.042);
    const back = project(0,-.235,0);
    const heading = Math.atan2(head[1]-back[1],head[0]-back[0]);
    ctx.beginPath();
    ctx.ellipse(0,0,Math.hypot(...back)+size*.035,size*.084,heading,0,tau);
    ctx.fillStyle = "#0e080b";
    ctx.fill();
    wing(front);
    // 头部保持水平，喙端向下弯曲。
    const [x,y] = head;
    ctx.beginPath();
    ctx.ellipse(x,y,size*.087,size*.068,heading,0,tau);
    ctx.fillStyle = "#1f1011";
    ctx.fill();
    const dx = -near*size, dy = size*.043;
    shape([[x+dx*.045,y-dy*.57],[x+dx*.139,y-dy*.12],[x+dx*.156,y+dy*.93],
           [x+dx*.116,y+dy*.52],[x+dx*.042,y+dy*.57]], "#9c572d");
  }

  function start() {
    const canvas = document.createElement("canvas");
    canvas.className = "gothic-eagle";
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    sky.appendChild(canvas);
    let frame, flights, last;

    function fit() {
      const { width, height, left } = sky.getBoundingClientRect();
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = Math.min(Math.max(1.6,devicePixelRatio), 2.5, 1440/w);
      if (canvas.width !== Math.round(w*dpr)) canvas.width = Math.round(w*dpr);
      if (canvas.height !== Math.round(h*dpr)) canvas.height = Math.round(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.lineJoin = "round";
      // 让飞行区域随月亮取景变化，同时避开时钟、搜索和收藏区。
      const compact = innerWidth <= 620;
      const room = compact ? Math.max(68,innerWidth/2-88)
        : innerWidth <= 900 ? innerWidth*.21 : innerWidth*.266;
      const x = Math.min(.16*width,room*.57-left);
      const r = Math.min(width*.074, room*.255);
      const span = Math.min(compact ? 26 : 70, width*.0365, room*.14);
      const y = Math.min(Math.max(height*.30,59+span*1.38+r*.31),innerHeight*.42,compact ? 108 : 200);
      flights = [
        { x:x+r*.24, y:y+span*1.18, r:r*.63, span:span*.46, phase:2.48, period:14.6, opacity:.82 },
        { x, y, r, span, phase:1.38, period:10.7, opacity:1 },
      ];
      paint();
    }

    function paint() {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      for (const bird of flights) {
        const {x,y,r,span,phase,period} = bird;
        const t = elapsed + phase - 3.9;
        const a = elapsed*tau/period+phase+.12*sin(t*.78);
        const height = -.26*sin(a)-.16*cos(a)+.046*sin(t*1.04);
        ctx.save();
        ctx.globalAlpha = bird.opacity;
        ctx.translate(x+r*(cos(a)+.047*sin(t*.86)), y+r*height);
        eagle(ctx,a,t,span);
        ctx.restore();
      }
    }

    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (last === undefined) last = now;
      const delta = now-last;
      if (delta < 32) return;
      // 休眠或丢帧后只走一小步，避免瞬间追赶整段停顿时间。
      elapsed += Math.min(delta, 50)/1000;
      last = now;
      paint();
    }

    function pause() {
      cancelAnimationFrame(frame);
      last = undefined;
    }

    function resume() {
      // 2D 上下文恢复后缩放和描边设置会复位，先按原进度重画一帧。
      fit();
      frame = requestAnimationFrame(draw);
    }

    const resize = new ResizeObserver(fit);
    resize.observe(sky);
    resize.observe(sky.parentElement);
    canvas.addEventListener("contextlost",pause);
    canvas.addEventListener("contextrestored",resume);
    resume();
    return () => {
      pause();
      canvas.removeEventListener("contextlost",pause);
      canvas.removeEventListener("contextrestored",resume);
      resize.disconnect();
      canvas.remove();
    };
  }

  ThemeSwitcher.registerScene("gothic",start);
})();
