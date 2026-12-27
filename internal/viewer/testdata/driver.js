// Added to a page by browser_test.go. Uses the viewer the way a person would and posts to
// /result what went wrong. errors is filled by the script that runs before the viewer's own.
(async () => {
  const errors = window.testErrors;
  let step = 'load';
  window.testStep = () => step;
  const check = (ok, what) => { if (!ok) errors.push(`${step}: ${what}`); };
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (cond, what) => {
    for (let i = 0; i < 200; i++) { if (cond()) return true; await sleep(50); }
    check(false, 'timed out waiting for ' + what);
    return false;
  };
  const key = code => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
  const mouse = (type, x, y) => {
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0,
      clientX: r.left + x * r.width, clientY: r.top + y * r.height }));
  };
  const sweep = () => { for (let y = 0.05; y < 1; y += 0.1) for (let x = 0.05; x < 1; x += 0.1) mouse('mousemove', x, y); };
  const scrub = v => { $('timeline').value = v; $('timeline').dispatchEvent(new Event('input')); };
  const pixels = () => canvas.toDataURL();
  const strip = () => [...document.querySelectorAll('.rnd-btn')];

  try {
    if (!await until(() => DEMO && radarReady && (!DEMO.has_lower || radarLowerReady), 'the data and the radar')) return;
    const n = DEMO.rounds.length;
    check($('map-name').textContent === DEMO.map, 'map name is ' + $('map-name').textContent);
    check(strip().length === n, strip().length + ' rounds in the strip');
    check(canvas.clientWidth > 200, 'canvas is ' + canvas.clientWidth + ' px wide');
    const seen = new Set(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    check(seen.size > 50, 'the map is blank');

    step = 'radar fit';
    const wrap = $('canvas-wrap');
    check(canvas.clientWidth === wrap.clientWidth && canvas.clientHeight === wrap.clientHeight, 'canvas does not fill the wrapper');
    check(canvas.width === Math.round(wrap.clientWidth * devicePixelRatio) &&
          canvas.height === Math.round(wrap.clientHeight * devicePixelRatio), 'incorrect backing resolution');
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    const transform = ctx.getTransform();
    check(near(transform.a, canvas.width / wrap.clientWidth) && near(transform.d, canvas.height / wrap.clientHeight),
          'canvas transform does not match backing resolution');
    check(ctx.imageSmoothingEnabled && ctx.imageSmoothingQuality === 'high', 'radar smoothing reset');
    const [left, top] = n2c(bounds.left, bounds.top);
    const [right, bottom] = n2c(bounds.right, bounds.bottom);
    check(left > 0 && top > 0 && near(left + right, canvas.clientWidth) && near(top + bottom, canvas.clientHeight),
          'radar bounds are clipped or off center');
    check(Math.max((right - left) / canvas.clientWidth, (bottom - top) / canvas.clientHeight) > .83, 'radar is undersized');
    const {pos_x, pos_y, scale} = DEMO.meta;
    const projected = () => w2c(pos_x + 256 * scale, pos_y - 768 * scale);
    const anchor = projected();

    step = 'play';
    const before = pixels();
    document.querySelectorAll('.spd-btn')[4].click();
    $('play-btn').click();
    await until(() => framePos > 3, 'playback to move');
    check(pixels() !== before, 'nothing moved on the map');
    key('Space');
    check(!playing, 'still playing');
    scrub(200);
    check(!playing, 'scrubbing resumed paused playback');
    $('play-btn').click();
    scrub(400);
    const afterSeek = framePos;
    check(playing, 'scrubbing paused playback');
    await until(() => framePos > afterSeek, 'playback to continue after scrubbing');
    key('Space');

    for (let i = 0; i < n; i++) {
      step = 'round ' + (i + 1);
      strip()[i].click();
      check(roundIdx === i, 'the strip opened round ' + (roundIdx + 1));
      for (let v = 0; v <= 1000; v += 10) scrub(v);
      const round = DEMO.rounds[i];
      const tick = currentTick(round, framePos);
      const recent = (round.kills || []).filter(k => tick >= k[K_TICK] && tick - k[K_TICK] < 21 * 64);
      check($('killfeed').children.length === recent.length, 'unexpected kills at round end');
      check($('hp-ct').textContent && $('hp-t').textContent, 'the player panel is empty');
      sweep();
    }

    step = 'cancelled defuse';
    const original = DEMO.rounds[roundIdx], savedFrame = framePos;
    const start = original.frames[0].tick;
    DEMO.rounds[roundIdx] = {...original, bomb:[[start,1,0,0,'A'], [start+64,2,0,0,'A'], [start+128,7,0,0,'A']]};
    const timer = $('c4-timer');
    const seekBomb = seconds => {
      framePos = framePosAtTick(DEMO.rounds[roundIdx], start + seconds * 64);
      render();
      return timer.style.color;
    };
    const planted = seekBomb(0), defusing = seekBomb(1);
    check(defusing !== planted && timer.textContent === 'C4 0:39', 'defuse reset the countdown');
    check(seekBomb(2) === planted && timer.textContent === 'C4 0:38', 'cancel did not restore planted state');
    check(seekBomb(1) === defusing, 'seeking back did not restore defuse state');
    DEMO.rounds[roundIdx] = original;
    framePos = savedFrame;
    render();

    step = 'kill feed';
    const feed = $('killfeed');
    const sample = DEMO.rounds.find(r => r.kills?.length);
    const kill = sample.kills[0];
    const newer = kill.slice();
    newer[K_TICK] += 64;
    updateKillFeed({...sample, kills:[newer, kill]}, kill[K_TICK] + 1312);
    check(feed.firstChild.style.opacity === '0.5' && feed.lastChild.style.opacity === '1',
          'newest kill should be at the bottom');
    const only = {...sample, kills:[kill]};
    for (const [age, opacity] of [[-1,null], [0,1], [1280,1], [1312,.5], [1344,null], [1312,.5], [-1,null]]) {
      updateKillFeed(only, kill[K_TICK] + age);
      check(feed.children.length === (opacity === null ? 0 : 1), 'wrong visibility at age ' + age);
      if (opacity !== null) check(Number(feed.firstChild.style.opacity) === opacity, 'wrong opacity at age ' + age);
    }
    render();

    step = 'level';
    if (DEMO.has_lower) {
      const upper = pixels();
      $('level-btn').click();
      check(projected().every((v, i) => near(v, anchor[i])), 'floor switch moved the radar');
      check(pixels() !== upper, 'the lower level looks the same');
      $('level-btn').click();
    }

    const clickMap = () => {
      for (const type of ['mousedown', 'mouseup', 'click']) mouse(type, .4, .4);
    };
    clickMap();
    check(showLower === !!DEMO.has_lower, 'unexpected floor after map click');
    clickMap();
    check(!showLower, 'second map click did not restore upper floor');

    step = 'zoom and draw';
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -300, cancelable: true, clientX: 300, clientY: 300 }));
    check(zoom > 1, 'did not zoom in');
    const [nx, ny] = c2n(...projected());
    check(near(nx, .25) && near(ny, .75), 'world and drawing coordinates disagree after zoom');
    mouse('mousedown', 0.5, 0.5); mouse('mousemove', 0.6, 0.6); mouse('mouseup', 0.6, 0.6);
    mouse('click', 0.6, 0.6);
    await sleep(300);
    check(!showLower, 'panning changed the floor');
    mouse('dblclick', 0.5, 0.5);
    key('KeyD');
    mouse('mousedown', 0.2, 0.2); mouse('mousemove', 0.4, 0.3); mouse('mouseup', 0.4, 0.3);
    mouse('click', 0.4, 0.3);
    check(!showLower, 'drawing changed the floor');
    check(strokes.length === 1, strokes.length + ' strokes');
    key('KeyC'); key('KeyD');

    step = 'round buttons';
    strip()[0].click();
    key('ArrowRight'); key('ArrowLeft');

    step = 'filter';
    key('KeyF');
    for (let i = 0; ; i++) {
      const b = [...document.querySelectorAll('#filter-bar .mode-btn:not(#filter-btn)')][i];
      if (!b) { check(i > 0, 'no filter buttons'); break; }
      if (!b.disabled) { b.click(); key('ArrowRight'); }
    }
    key('KeyF');

    strip()[0].click();
    key('KeyS');
    await until(() => stack.pick || stack.on, 'stacked rounds');
    const views = new Set();
    for (let p = 0; p < DEMO.players.length; p++) {
      if (p === 0) enterStack(0, 'CT');
      else { $('stack-player').value = p; $('stack-player').dispatchEvent(new Event('change')); }
      for (const side of ['stk-ct', 'stk-t']) {
        if ($(side).disabled) continue;
        $(side).click();
        for (const view of ['rounds', 'util', 'duel']) {
          step = `stack, player ${p + 1}, ${side}, ${view}`;
          $('stk-v-' + view).click();
          if (view === 'rounds') for (let v = 0; v <= 1000; v += 50) scrub(v);
          sweep();
          if (stack.hits.length) views.add(view);
        }
        $('util-from').value = 3; $('util-from').dispatchEvent(new Event('input'));
        $('util-from').value = 0; $('util-from').dispatchEvent(new Event('input'));
      }
      check(stack.on && stack.pidx === p, 'the mode is not on this player');
    }
    check(views.size === 3, 'only these views drew something: ' + [...views]);

    step = 'leave the stack';
    $('stk-v-rounds').click();
    document.querySelector('.stk-row').click();
    key('KeyS');
    check(!stack.on, 'still in the mode');
    await sleep(100);  // let the last frames and tasks run
  } catch (e) {
    errors.push(`${step}: ${e.stack || e}`);
  } finally {
    await fetch('/result', { method: 'POST', body: JSON.stringify(errors) });
  }
})();
