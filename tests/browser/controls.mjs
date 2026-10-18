// The control row at phone to desktop widths: everything fits (the tools that
// don't go into the ⋮ menu), and the menu works; previous / next event.
// Exits 1 if a check fails.
import { open, sleep, checks } from "./harness.mjs";
const { check, done } = checks();

// What sticks out of the control row, and the buttons shown in it.
const row = (ev) => ev((c) => {
  const ctl = c.shadowRoot.querySelector(".controls"), r = ctl.getBoundingClientRect();
  const shown = [...ctl.querySelectorAll(":scope > button, :scope > select, :scope > span > button")].filter((e) => e.offsetParent);
  return { over: ctl.scrollWidth - ctl.clientWidth, out: shown.filter((e) => e.getBoundingClientRect().right > r.right + 0.5).map((e) => e.dataset.act ?? e.className),
    acts: shown.map((e) => e.dataset.act ?? e.dataset.skip ?? e.className.split(" ")[0]), width: Math.round(r.width) };
});

for (const [w, mobile, menu] of [[340, true, true], [360, true, true], [390, true, true], [640, false, true], [700, false, false], [1000, false, false], [1400, false, false]]) {
  const { browser, page, ev } = await open({ w, h: 900, mobile });
  await sleep(3000);
  const r = await row(ev);
  console.log(w, r.width, r.acts.join(" "));
  check(r.over <= 0 && !r.out.length, `${w} px: the row fits (${r.over} px over; out: ${r.out.join(" ") || "none"})`);
  check(r.acts.includes("fs") && r.acts.includes("ev-prev") && r.acts.includes("ev-next"), `${w} px: fullscreen and previous / next event shown`);
  check(r.acts.includes("more") === menu && r.acts.includes("snap") === !menu, `${w} px: ${menu ? "the ⋮ menu instead of the tools" : "the tools in the row"}`);
  if (w === 360) {
    const box = () => ev((c) => ({ more: !c._moreBox.hidden, jump: !c._jumpBox.hidden, rate: c._rate, speeds: [...c.shadowRoot.querySelectorAll(".speed")].map((s) => s.value) }));
    await ev((c) => c.shadowRoot.querySelector('[data-act="more"]').click());
    const items = await ev((c) => [...c._moreBox.querySelectorAll("button, select")].filter((e) => e.offsetParent).map((e) => e.dataset.act ?? "speed"));
    check(items.join() === "speed,jump,solo,shows,snap", `menu: ${items.join(" ")}`);
    const m = await ev((c) => { const b = c._moreBox.getBoundingClientRect(), k = c.getBoundingClientRect(); return b.left >= k.left && b.right <= k.right && b.height > 0; });
    check(m, "menu: within the card");
    await ev((c) => { const s = c._moreBox.querySelector(".speed"); s.value = "2"; s.dispatchEvent(new Event("change")); });
    let s = await box();
    check(s.rate === 2 && s.speeds.length === 2 && s.speeds.every((v) => v === "2"), `menu speed: 2x, both lists say so (${JSON.stringify(s)})`);
    await ev((c) => { const s = c._moreBox.querySelector(".speed"); s.value = "1"; s.dispatchEvent(new Event("change")); });
    await ev((c) => c._moreBox.querySelector('[data-act="jump"]').click());
    s = await box();
    check(s.jump && !s.more, "menu: the date box opens from it, the menu closes");
  }
  if (w === 360 || w === 390 || w === 1400) {
    // Fullscreen from the row. Landscape is refused here (as in the HA Android
    // app), so a phone held upright gets the picture turned a quarter; a
    // desktop's (no touch, a landscape screen) isn't.
    const turned = mobile; // these phones are under 600 px wide
    await page.locator("ss-timeline-card").locator('.controls [data-act="fs"]').click();
    await sleep(1000);
    const fs = await ev((c) => {
      const bar = c.shadowRoot.querySelector(".fsbar"), b = bar.getBoundingClientRect(), v = c._stage.getBoundingClientRect();
      return { on: c.shadowRoot.fullscreenElement === c._stagebox, turn: c._stagebox.classList.contains("turn"),
        coarse: matchMedia("(orientation: portrait) and (pointer: coarse)").matches,
        bar: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], stage: [Math.round(v.width), Math.round(v.height), c._stage.offsetWidth, c._stage.offsetHeight],
        cells: [...c._stage.querySelectorAll(".cell")].map((e) => { const r = e.getBoundingClientRect(); return +(Math.max(r.width, r.height) / Math.min(r.width, r.height)).toFixed(3); }),
        // Each camera's picture fills its cell (no bars beside the 2 px seams).
        filled: [...c._players.values()].every((p) => getComputedStyle(p.video).objectFit === "cover"), grid: c._stage.classList.contains("grid"),
        vw: innerWidth, vh: innerHeight, clockLines: Math.round(bar.querySelector(".fsclock").offsetHeight / parseFloat(getComputedStyle(bar.querySelector(".fsclock")).lineHeight)), acts: [...bar.querySelectorAll("button")].filter((e) => e.offsetParent).map((e) => e.dataset.act ?? e.dataset.skip) };
    });
    console.log(w, "fullscreen", JSON.stringify(fs));
    check(fs.on && fs.turn && fs.coarse === turned, `fullscreen at ${w} px: on, landscape refused, picture ${turned ? "turned" : "as it is"}`);
    // The room: the screen, its sides swapped when turned. One camera fills it;
    // a grid fills one side of it, its cells 16:9, centred.
    const [sw, sh, ow, oh] = fs.stage;
    const [lw, lh] = turned ? [fs.vh, fs.vw] : [fs.vw, fs.vh];
    const fills = fs.grid ? (Math.abs(ow - lw) <= 1 && oh <= lh + 1) || (Math.abs(oh - lh) <= 1 && ow <= lw + 1) : ow === lw && oh === lh;
    check(fills && (turned ? sw === oh && sh === ow : sw === ow && sh === oh), `fullscreen at ${w} px: stage ${ow}x${oh} in ${lw}x${lh}, on screen ${sw}x${sh}`);
    check(!fs.grid || fs.filled, `fullscreen at ${w} px: in the grid each picture fills its cell`);
    check(!fs.grid || (fs.cells.length > 1 && fs.cells.every((r) => Math.abs(r - 16 / 9) < 0.02)), `fullscreen at ${w} px: ${fs.grid ? "grid" : "one camera"}, cells ${fs.cells.join(" ")}`);
    // The bar runs down the screen's side, inside it, with ±30 s (the turned stage is the screen's height wide).
    check(fs.bar[0] >= 0 && fs.bar[2] <= fs.vw && fs.bar[1] >= 0 && fs.bar[3] <= fs.vh && (fs.bar[3] - fs.bar[1] > fs.bar[2] - fs.bar[0]) === turned,
      `fullscreen at ${w} px: bar ${fs.bar.join(",")} inside the screen, running ${turned ? "down" : "across"} it`);
    check(fs.clockLines === 1, `fullscreen at ${w} px: the bar's time on one line (${fs.clockLines})`);
    check(fs.acts.includes("-30") && fs.acts.includes("ev-next") && fs.acts.includes("fs"), `fullscreen at ${w} px: bar ${fs.acts.join(" ")}`);
    // Zoomed in, a finger moving right on the screen moves the picture right on the screen.
    const pan = await ev((c) => {
      const z = c._leader.zoom, host = z.host, r = host.getBoundingClientRect();
      const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
      z.toggleAt(cx, cy);
      const before = z.target.getBoundingClientRect();
      const e = (x, y) => ({ pointerId: 7, clientX: x, clientY: y, target: host, pointerType: "touch", button: 0 });
      host.setPointerCapture = () => {}; // a made-up pointer has nothing to capture
      z._down(e(cx, cy)); z._move(e(cx + 40, cy)); z._up(e(cx + 40, cy));
      const after = z.target.getBoundingClientRect();
      z.reset();
      delete host.setPointerCapture;
      // A double-tap off the centre zooms around the point tapped: a mark there stays under the finger.
      const vp = z.target, mark = document.createElement("div");
      mark.style.cssText = "position:absolute;left:70%;top:30%;width:1px;height:1px";
      vp.append(mark);
      const m0 = mark.getBoundingClientRect();
      z.toggleAt(m0.left, m0.top);
      const m1 = mark.getBoundingClientRect();
      z.reset();
      mark.remove();
      return { dx: Math.round(after.left - before.left), dy: Math.round(after.top - before.top), tap: Math.round(Math.hypot(m1.left - m0.left, m1.top - m0.top)) };
    });
    check(pan.tap <= 3, `fullscreen at ${w} px: a double-tap off the centre zooms around it (moved ${pan.tap} px)`);
    check(Math.abs(pan.dx - 40) <= 2 && Math.abs(pan.dy) <= 2, `fullscreen at ${w} px: zoomed, the picture follows the finger (${pan.dx}, ${pan.dy})`);
    await page.evaluate(() => document.exitFullscreen());
    await sleep(500);
    check(!(await ev((c) => c._stagebox.classList.contains("turn"))), `fullscreen at ${w} px: turned back on leaving`);
  }
  await browser.close();
}

// Previous / next: from the event playing, through the list's events (newest first).
const { browser, ev } = await open({ w: 1400, h: 900 });
await sleep(4000);
const items = await ev((c) => c._evItems.slice(0, 3).map(({ id, start, camera_id }) => ({ id, start, camera_id })));
check(items.length === 3, `three events listed (${items.length})`);
console.log("shown", await ev((c) => c._shown.join()), "events", items.map((e) => `${e.id}@${e.start}/${e.camera_id}`).join(" "));
const at = () => ev((c) => ({ cam: c._leader.cameraId, wall: c._leader.wall(), warn: c.shadowRoot.querySelector(".warn").textContent }));
const lands = async (e, what) => {
  await sleep(3000);
  const s = await at();
  if (s.warn) console.log("  said:", s.warn);
  check(s.cam === e.camera_id && Math.abs(s.wall - e.start) < 6, `${what}: event ${e.id}'s camera from just before it (${(s.wall - e.start).toFixed(1)} s, camera ${s.cam})`);
};
const press = (act) => ev((c, act) => c.shadowRoot.querySelector(`.controls [data-act="${act}"]`).click(), act);
await ev((c, id) => c.shadowRoot.querySelector(`[data-ev="${id}"]`).click(), items[1].id);
await lands(items[1], "event tap");
await press("ev-next");
await lands(items[0], "next");
await press("ev-prev");
await lands(items[1], "previous");
await press("ev-prev");
await lands(items[2], "previous again");
// Pressed twice at once: the second is dropped while the first asks, or steps on from it; never back.
await press("ev-next");
await press("ev-next");
await sleep(3000);
if ((await at()).cam === items[1].camera_id && Math.abs((await at()).wall - items[1].start) < 6) await press("ev-next");
await lands(items[0], "next twice");
await press("ev-next");
await sleep(1500);
const s = await at();
check(/No later event/.test(s.warn) && s.cam === items[0].camera_id, `past the newest: says so, stays (${s.warn})`);
await done(browser);
