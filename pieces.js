// Coordinates and velocities are in CSS pixels and seconds.
function createFallingPieces(canvas, hands) {
  const ctx = canvas.getContext('2d');
  const pieces = [];
  const shards = [];
  const palette = [
    ['#f7be8b', '#d35a8a'], ['#98cfe9', '#6764b1'],
    ['#abd9bf', '#3e92a3'], ['#f6d77e', '#e68b6e'],
    ['#dbb2e9', '#9675b9']
  ];
  const random = (low, high) => low + Math.random() * (high - low);
  let width = 0;
  let height = 0;
  let pivotX = 0;
  let pivotY = 0;
  let lengths = [];
  let untilSpawn = 0;

  function measure() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    pivotX = hands[0].offsetLeft;
    pivotY = hands[0].offsetTop;
    lengths = hands.map(hand => hand.offsetHeight);
  }
  new ResizeObserver(measure).observe(canvas);
  measure();

  function spawn() {
    const sides = [0, 3, 4, 6][Math.floor(random(0, 4))];
    const radius = random(7, Math.min(17, Math.max(10, width / 45)));
    const vertices = Array.from({length:sides}, (_, i) => {
      const theta = 2 * Math.PI * i / sides;
      return {x:radius * Math.cos(theta), y:radius * Math.sin(theta)};
    });
    const colors = palette[Math.floor(random(0, palette.length))];
    pieces.push({
      x:random(radius, width-radius), y:-radius,
      vx:random(-20,20), vy:random(12,32), angle:random(0, 2*Math.PI),
      spin:random(-1.6,1.6), radius, vertices, colors, fill:gradient(radius, colors)
    });
  }

  function gradient(radius, colors) {
    const fill = ctx.createLinearGradient(-radius, -radius, radius, radius);
    fill.addColorStop(0, colors[0]);
    fill.addColorStop(1, colors[1]);
    return fill;
  }

  function shatter(p, i) {
    pieces.splice(i, 1);
    const rim = p.vertices.length ? p.vertices.flatMap((a,n) => {
      const b = p.vertices[(n+1) % p.vertices.length];
      return p.vertices.length > 4 ? [a] : [a,{x:(a.x+b.x)/2,y:(a.y+b.y)/2}];
    }) : Array.from({length:8}, (_, n) => {
      const theta = n * Math.PI / 4;
      return {x:p.radius*Math.cos(theta), y:p.radius*Math.sin(theta)};
    });
    const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
    for (let n=0; n<rim.length; n++) {
      const a = rim[n], b = rim[(n+1) % rim.length];
      const x = (a.x+b.x)/3, y = (a.y+b.y)/3;
      const dx = x*cos-y*sin, dy = x*sin+y*cos;
      const direction = Math.atan2(dy,dx) + random(-.24,.24);
      const burst = random(64,135);
      shards.push({
        x:p.x+dx, y:p.y+dy, angle:p.angle,
        vx:p.vx*.35 + Math.cos(direction)*burst,
        vy:p.vy*.3 + Math.sin(direction)*burst - 34,
        radius:p.radius, spin:random(-9,9),
        vertices:[{x:-x,y:-y}, {x:a.x-x,y:a.y-y}, {x:b.x-x,y:b.y-y}],
        fill:gradient(p.radius*.65,p.colors)
      });
    }
    if (shards.length > 168) shards.splice(0,shards.length-168);
  }

  function pieceAt(x, y) {
    for (let i=pieces.length-1; i>=0; i--) {
      const p = pieces[i];
      const dx = x-p.x, dy = y-p.y;
      if (dx*dx+dy*dy > p.radius*p.radius) continue;
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      const localX = dx*cos + dy*sin, localY = -dx*sin + dy*cos;
      if (p.vertices.every((a,j) => {
        const b = p.vertices[(j+1) % p.vertices.length];
        return (b.x-a.x)*(localY-a.y)-(b.y-a.y)*(localX-a.x) >= 0;
      })) return i;
    }
    return -1;
  }

  function contact(p, wall) {
    // Nearest point on the finite hand, including its two ends.
    const reach = Math.max(0, Math.min(wall.length, (p.x-pivotX)*wall.x + (p.y-pivotY)*wall.y));
    const dx = p.x - pivotX - reach * wall.x;
    const dy = p.y - pivotY - reach * wall.y;
    const distance = Math.hypot(dx, dy);
    if (distance > p.radius + 2) return;
    const nx = distance > .0001 ? dx/distance : -wall.y;
    const ny = distance > .0001 ? dy/distance : wall.x;
    let cx = -nx*p.radius;
    let cy = -ny*p.radius;
    let depth = p.radius;
    if (p.vertices.length) {
      const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
      depth = -Infinity;
      for (const v of p.vertices) {
        const x = v.x*cos - v.y*sin;
        const y = v.x*sin + v.y*cos;
        const projection = -x*nx - y*ny;
        if (projection > depth) { depth = projection; cx = x; cy = y; }
      }
    }
    const penetration = depth + .7 - distance;
    if (penetration >= -1.2) return {reach, nx, ny, cx, cy, penetration, wall};
  }

  function resolve(p, {reach, nx, ny, cx, cy, penetration, wall}) {
    p.x += penetration*nx;
    p.y += penetration*ny;
    // Resolve the contact against the moving surface of the rotating hand.
    const vx = p.vx - p.spin*cy + reach*wall.y*wall.omega;
    const vy = p.vy + p.spin*cx - reach*wall.x*wall.omega;
    const inward = vx*nx + vy*ny;
    if (inward >= 0) return;
    const invInertia = 2 / (p.radius*p.radius);
    const arm = cx*ny - cy*nx;
    const bounce = inward < -24 ? .38 : 0;
    const impulse = -(1+bounce)*inward / (1 + arm*arm*invInertia);
    const tangentArm = cx*nx + cy*ny;
    const friction = Math.max(-impulse*.16, Math.min(impulse*.16,
      -(-vx*ny + vy*nx)/(1+tangentArm*tangentArm*invInertia)));
    p.vx += impulse*nx - friction*ny;
    p.vy += impulse*ny + friction*nx;
    p.spin += (arm*impulse + tangentArm*friction)*invInertia;
  }

  function draw(p) {
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.fill;
    ctx.beginPath();
    if (p.vertices.length) {
      ctx.moveTo(p.vertices[0].x,p.vertices[0].y);
      for (const v of p.vertices.slice(1)) ctx.lineTo(v.x,v.y);
      ctx.closePath();
    } else {
      ctx.arc(0,0,p.radius,0,2*Math.PI);
    }
    ctx.fill();
    ctx.restore();
  }

  function update(dt, angles, reduceMotion) {
    if (reduceMotion) {
      if (pieces.length || shards.length) ctx.clearRect(0,0,width,height);
      pieces.length = 0;
      shards.length = 0;
      return;
    }
    untilSpawn -= dt;
    if (untilSpawn <= 0 && pieces.length < 28) {
      spawn();
      untilSpawn = random(.65,1.65);
    }
    ctx.clearRect(0,0,width,height);
    const angularRates = [2*Math.PI/43200, 2*Math.PI/3600, 2*Math.PI/60];
    const walls = angles.map((angle,i) => ({
      theta:angle*Math.PI/180, length:lengths[i], omega:angularRates[i], x:0, y:0
    }));
    const steps = Math.max(1, Math.ceil(dt*180));
    const step = dt/steps;
    for (let i=1; i<=steps; i++) {
      for (const wall of walls) {
        const theta = wall.theta - (steps-i)*step*wall.omega;
        wall.x = Math.sin(theta);
        wall.y = -Math.cos(theta);
      }
      for (let n=pieces.length-1; n>=0; n--) {
        const p = pieces[n];
        p.vy += 245*step;
        p.x += p.vx*step;
        p.y += p.vy*step;
        p.angle += p.spin*step;
        const contacts = walls.map(wall => contact(p, wall)).filter(Boolean);
        // A single impact bounces. Two facing contacts can squeeze the piece.
        const pinched = contacts.some((a,j) => contacts.slice(j+1).some(b =>
          a.nx*b.nx+a.ny*b.ny < -.25 && a.penetration+b.penetration > .1));
        if (pinched) {
          shatter(p,n);
          continue;
        }
        for (const wall of walls) {
          const hit = contact(p,wall);
          if (hit?.penetration > 0) resolve(p,hit);
        }
        if (p.x < p.radius) { p.x = p.radius; p.vx = Math.abs(p.vx)*.5; }
        if (p.x > width-p.radius) { p.x = width-p.radius; p.vx = -Math.abs(p.vx)*.5; }
      }
    }
    for (let i=shards.length-1; i>=0; i--) {
      const shard = shards[i];
      shard.vy += 320*dt;
      shard.x += shard.vx*dt;
      shard.y += shard.vy*dt;
      shard.angle += shard.spin*dt;
      if (shard.y-shard.radius > height) shards.splice(i,1);
      else draw(shard);
    }
    for (let i=pieces.length-1; i>=0; i--) {
      if (pieces[i].y-pieces[i].radius > height) pieces.splice(i,1);
      else draw(pieces[i]);
    }
  }
  return {
    update,
    hasPieceAt(x,y) { return pieceAt(x,y) >= 0; },
    breakAt(x,y) {
      const i = pieceAt(x,y);
      if (i >= 0) shatter(pieces[i],i);
    }
  };
}
