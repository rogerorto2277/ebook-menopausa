/* ============================================================
   Clínica de Olhos Santa Lúcia — cena 3D de fundo
   WebGL puro (sem bibliotecas). Renderiza um "olho" feito de
   partículas orbitando, com anéis 3D e leve resposta ao mouse.
   ============================================================ */
(function () {
  "use strict";

  var canvas = document.getElementById("scene3d");
  if (!canvas) return;

  var gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: false })
        || canvas.getContext("experimental-webgl", { antialias: true, alpha: true });
  if (!gl) { canvas.style.display = "none"; return; }

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- shaders ---------------- */
  var vertSrc = [
    "attribute vec3 aPos;",
    "attribute vec3 aColor;",
    "attribute float aSize;",
    "uniform mat4 uProj;",
    "uniform mat4 uView;",
    "uniform float uTime;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "void main() {",
    "  vec3 p = aPos;",
    "  float d = length(p);",
    "  p *= 1.0 + sin(uTime * 0.9 + d * 3.0) * 0.022;",
    "  vec4 mv = uView * vec4(p, 1.0);",
    "  gl_Position = uProj * mv;",
    "  float dist = max(-mv.z, 0.001);",
    "  gl_PointSize = aSize * (300.0 / dist);",
    "  vColor = aColor;",
    "  vAlpha = clamp(1.0 - (dist - 2.0) / 14.0, 0.0, 1.0);",
    "}"
  ].join("\n");

  var fragSrc = [
    "precision mediump float;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "void main() {",
    "  vec2 uv = gl_PointCoord - vec2(0.5);",
    "  float r = length(uv);",
    "  if (r > 0.5) discard;",
    "  float glow = pow(1.0 - r * 2.0, 1.8);",
    "  gl_FragColor = vec4(vColor, glow * vAlpha);",
    "}"
  ].join("\n");

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  var vs = compile(gl.VERTEX_SHADER, vertSrc);
  var fs = compile(gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) { canvas.style.display = "none"; return; }

  var prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(prog));
    canvas.style.display = "none";
    return;
  }
  gl.useProgram(prog);

  var loc = {
    aPos: gl.getAttribLocation(prog, "aPos"),
    aColor: gl.getAttribLocation(prog, "aColor"),
    aSize: gl.getAttribLocation(prog, "aSize"),
    uProj: gl.getUniformLocation(prog, "uProj"),
    uView: gl.getUniformLocation(prog, "uView"),
    uTime: gl.getUniformLocation(prog, "uTime")
  };

  /* ---------------- geometria ---------------- */
  var positions = [], colors = [], sizes = [];

  var PALETTE = [
    [0.969, 0.659, 0.706],  // rosa champanhe
    [0.839, 0.271, 0.365],  // bordo vibrante
    [0.557, 0.122, 0.220],  // bordo profundo
    [1.000, 0.843, 0.604]   // dourado
  ];

  function pushPoint(x, y, z, color, size) {
    positions.push(x, y, z);
    colors.push(color[0], color[1], color[2]);
    sizes.push(size);
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick() { return PALETTE[Math.floor(Math.random() * PALETTE.length)]; }

  // 1) Esfera interna (a "íris") — distribuição fibonacci
  var N_SPHERE = 1400;
  var golden = Math.PI * (3 - Math.sqrt(5));
  for (var i = 0; i < N_SPHERE; i++) {
    var y = 1 - (i / (N_SPHERE - 1)) * 2;
    var rad = Math.sqrt(Math.max(0, 1 - y * y));
    var theta = golden * i;
    var R = 1.0 + rand(-0.02, 0.02);
    pushPoint(Math.cos(theta) * rad * R, y * R, Math.sin(theta) * rad * R,
      i % 9 === 0 ? PALETTE[3] : PALETTE[i % 2], rand(1.2, 3.2));
  }

  // 2) Anéis orbitais 3D
  var RINGS = [
    { r: 1.9, tilt: 0.42, color: PALETTE[0], count: 520, size: [1.1, 2.4] },
    { r: 2.6, tilt: -0.7, color: PALETTE[1], count: 400, size: [1.0, 2.0] },
    { r: 3.4, tilt: 1.15, color: PALETTE[2], count: 320, size: [0.9, 1.8] }
  ];

  RINGS.forEach(function (ring) {
    for (var k = 0; k < ring.count; k++) {
      var a = (k / ring.count) * Math.PI * 2 + rand(-0.02, 0.02);
      var rr = ring.r + rand(-0.06, 0.06);
      var x0 = Math.cos(a) * rr;
      var z0 = Math.sin(a) * rr;
      var y0 = Math.sin(a * 2) * 0.05;
      // inclina o anel em X
      var y1 = y0 * Math.cos(ring.tilt) - z0 * Math.sin(ring.tilt);
      var z1 = y0 * Math.sin(ring.tilt) + z0 * Math.cos(ring.tilt);
      pushPoint(x0, y1, z1, ring.color, rand(ring.size[0], ring.size[1]));
    }
  });

  // 3) Poeira estelar ao redor
  var N_DUST = 900;
  for (var d = 0; d < N_DUST; d++) {
    var phi = Math.random() * Math.PI * 2;
    var cost = rand(-1, 1);
    var sint = Math.sqrt(1 - cost * cost);
    var radius = rand(3.8, 10.5);
    pushPoint(
      Math.cos(phi) * sint * radius,
      cost * radius * 0.62,
      Math.sin(phi) * sint * radius,
      pick(), rand(0.8, 2.2)
    );
  }

  var count = sizes.length;

  function makeBuffer(target, data) {
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return b;
  }

  var bufPos = makeBuffer(gl.ARRAY_BUFFER, positions);
  var bufCol = makeBuffer(gl.ARRAY_BUFFER, colors);
  var bufSize = makeBuffer(gl.ARRAY_BUFFER, sizes);

  gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
  gl.enableVertexAttribArray(loc.aPos);
  gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, bufCol);
  gl.enableVertexAttribArray(loc.aColor);
  gl.vertexAttribPointer(loc.aColor, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, bufSize);
  gl.enableVertexAttribArray(loc.aSize);
  gl.vertexAttribPointer(loc.aSize, 1, gl.FLOAT, false, 0, 0);

  /* ---------------- matrizes ---------------- */
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2);
    var nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function multiply(a, b) {
    var out = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        out[i * 4 + j] =
          a[0 * 4 + j] * b[i * 4 + 0] +
          a[1 * 4 + j] * b[i * 4 + 1] +
          a[2 * 4 + j] * b[i * 4 + 2] +
          a[3 * 4 + j] * b[i * 4 + 3];
      }
    }
    return out;
  }

  function translate(m, x, y, z) {
    var t = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]);
    return multiply(m, t);
  }

  function rotateX(m, a) {
    var c = Math.cos(a), s = Math.sin(a);
    var t = new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
    return multiply(m, t);
  }

  function rotateY(m, a) {
    var c = Math.cos(a), s = Math.sin(a);
    var t = new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
    return multiply(m, t);
  }

  /* ---------------- interação ---------------- */
  var mouseX = 0, mouseY = 0, curX = 0, curY = 0;
  window.addEventListener("mousemove", function (e) {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
    mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  window.addEventListener("deviceorientation", function (e) {
    if (e.gamma == null) return;
    mouseX = Math.max(-1, Math.min(1, e.gamma / 45));
    mouseY = Math.max(-1, Math.min(1, ((e.beta || 0) - 45) / 45));
  }, { passive: true });

  /* ---------------- resize ---------------- */
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    gl.viewport(0, 0, canvas.width, canvas.height);
    aspect = w / h;
  }
  var aspect = window.innerWidth / window.innerHeight;
  resize();
  window.addEventListener("resize", resize);

  /* ---------------- render ---------------- */
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);

  var start = performance.now();
  var visible = true;
  document.addEventListener("visibilitychange", function () {
    visible = !document.hidden;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;

    var t = (now - start) / 1000;
    var time = reduced ? 0 : t;

    curX += (mouseX - curX) * 0.045;
    curY += (mouseY - curY) * 0.045;

    gl.clear(gl.COLOR_BUFFER_BIT);

    var proj = perspective(Math.PI / 4, aspect, 0.1, 100);

    var view = new Float32Array(16);
    view[0] = 1; view[5] = 1; view[10] = 1; view[15] = 1;

    // posiciona a câmera um pouco para trás e inclina conforme o mouse
    view = translate(view, -curX * 0.55, -curY * 0.35, -6.2);
    view = multiply(view, rotateX([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1], -curY * 0.22));
    view = multiply(view, rotateY([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1], -curX * 0.28 + time * 0.14));

    gl.uniformMatrix4fv(loc.uProj, false, proj);
    gl.uniformMatrix4fv(loc.uView, false, view);
    gl.uniform1f(loc.uTime, time);

    gl.drawArrays(gl.POINTS, 0, count);
  }

  requestAnimationFrame(frame);
})();
