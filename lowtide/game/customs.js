/* Salt Line Customs: drive up to the chop shop's door (the "garage" entrance) and stop, G opens the shop.
   Paint, wheels, springs, a spoiler, window tint, and a fix-up, each previewed on the car as you browse (A/D) and
   paid for with E; Esc or Space backs out and puts back anything you didn't pay for. Owns c.mods
   ({ wheel, lower, kit, tint }) and c.paint on the player's car; carrender.js draws them. */
import { WHEEL_STYLES, kitFits, carName } from "./carmodels.js?v=dev";

const COLOURS = [["Factory", null], ["Signal Red", 0xC23B2A], ["Harbor Blue", 0x2F5D8C], ["Bone", 0xE8E2D6], ["Gloss Black", 0x141416], ["Gunmetal", 0x4a4d52],
  ["Mangrove", 0x3F7A4A], ["Mustard", 0xD9A441], ["Plum", 0x6a2a4a], ["Flamingo", 0xE07A92], ["Key Lime", 0x9ccf4a], ["Tangerine", 0xE0701E], ["Pearl", 0xf4f2ee], ["Teal Glass", 0x1f8a8a]];
const SPRINGS = ["Stock", "Lowered", "Slammed"], KITS = ["None", "Lip spoiler", "Wing"], TINTS = ["Clear", "Light tint", "Limo tint"];

export class Customs {
  constructor({ world, vehicles, hud, sfx, root }) {
    this.world = world; this.vehicles = vehicles; this.hud = hud; this.sfx = sfx || {}; this.root = root || document.body;
    this.doors = (world.entrances || []).filter((e) => e.kind === "garage" && !/Pier 9/.test(e.name || ""));
    this.open = null; this.tipT = 0;
  }
  // the garage door the car is stopped at, if any
  at(c) { for (const e of this.doors) if (Math.hypot(c.x - e.x, c.z - e.z) < 8) return e; return null; }
  update(dt, input) {
    if (this.open) { this.keys(input); return true; }
    const c = this.vehicles.car; this.tipT -= dt;
    if (!c || c.wreck || c.m.livery || !this.at(c)) return false;
    if (Math.hypot(c.vx || 0, c.vz || 0) > 2.5) return false;
    if (this.tipT <= 0) { this.hud.tip("Salt Line Customs. Press G (d-pad down) to pull in.", 2200); this.tipT = 6; }
    if (input.hit("KeyG")) this.show(c);
    return false;
  }
  rows(c) {
    const m = c.m, dmg = 100 - (c.health ?? 100), hurt = dmg > 1 || !!c.flats, factory = c.factory ?? c.paint;
    const R = [
      { key: "paint", label: "Paint", opts: COLOURS.map(([n, v]) => [n, v ?? factory]), price: 300, cur: () => c.paint, set: (v) => { c.paint = v; if (c.detail) c.detail.paint = v; } },
      { key: "wheel", label: "Wheels", opts: WHEEL_STYLES.map(([id, n]) => [n, id]), price: 450, cur: () => (c.mods && c.mods.wheel) || "", set: (v) => this.mod(c, "wheel", v) },
      { key: "lower", label: "Springs", opts: SPRINGS.map((n, i) => [n, i]), price: 350, cur: () => (c.mods && c.mods.lower) || 0, set: (v) => this.mod(c, "lower", v) },
      { key: "tint", label: "Windows", opts: TINTS.map((n, i) => [n, i]), price: 200, cur: () => (c.mods && c.mods.tint) || 0, set: (v) => this.mod(c, "tint", v, true) }
    ];
    if (kitFits(m)) R.splice(3, 0, { key: "kit", label: "Spoiler", opts: KITS.map((n, i) => [n, i]), price: 500, cur: () => (c.mods && c.mods.kit) || 0, set: (v) => this.mod(c, "kit", v, true) });
    R.push({ key: "fix", label: "Fix it up", opts: [[hurt ? "Body, engine, tyres" : "Nothing to fix", 1]], price: hurt ? Math.round(120 + dmg * 9) : 0, cur: () => 0, set: () => {} });
    for (const r of R) { r.own = r.cur(); r.i = Math.max(0, r.opts.findIndex((o) => o[1] === r.own)); }
    return R;
  }
  mod(c, k, v, rebuild = false) { c.mods = Object.assign({}, c.mods, { [k]: v }); if (rebuild) this.vehicles.fleet.refit(c); }
  show(c) {
    if (c.factory === undefined) c.factory = c.paint;
    c.vx = 0; c.vz = 0;
    const el = document.createElement("div"); el.className = "shop-menu customs-menu";
    el.style.cssText = "position:absolute;right:5%;top:50%;transform:translateY(-50%);min-width:340px;background:rgba(10,12,16,.9);border-left:4px solid #e0b040;padding:16px 18px;font:600 14px/1.35 Archivo,Arial,sans-serif;color:#e8e6e0;z-index:30;pointer-events:none";
    this.root.appendChild(el);
    this.open = { c, el, rows: this.rows(c), sel: 0 }; this.vehicles.customsOpen = true;
    if (this.sfx.click) this.sfx.click();
    this.render();
  }
  close() {
    const O = this.open; if (!O) return;
    for (const r of O.rows) if (r.cur() !== r.own) r.set(r.own);   // anything not paid for goes back
    O.el.remove(); this.open = null; this.tipT = 8; this.vehicles.customsOpen = false;
  }
  keys(input) {
    const O = this.open, r = O.rows[O.sel];
    if (input.hit("Escape") || input.hit("Space") || input.hit("Backspace") || !this.vehicles.car) { this.close(); return; }
    if (input.hit("KeyW") || input.hit("ArrowUp")) { O.sel = (O.sel + O.rows.length - 1) % O.rows.length; this.render(); }
    if (input.hit("KeyS") || input.hit("ArrowDown")) { O.sel = (O.sel + 1) % O.rows.length; this.render(); }
    const step = (input.hit("KeyD") || input.hit("ArrowRight") ? 1 : 0) - (input.hit("KeyA") || input.hit("ArrowLeft") ? 1 : 0);
    if (step && r.opts.length > 1) { r.i = (r.i + step + r.opts.length) % r.opts.length; r.set(r.opts[r.i][1]); if (this.sfx.click) this.sfx.click(); this.render(); }
    if (input.hit("KeyE") || input.hit("Enter")) this.buy(r);
  }
  buy(r) {
    const O = this.open, c = O.c;
    if (r.key === "fix") {
      if (!r.price) { this.hud.subtitle("She's running fine. Nothing to fix."); return; }
      if (this.hud.cash < r.price) { this.hud.subtitle("Not enough cash."); if (this.sfx.dry) this.sfx.dry(); return; }
      this.hud.addCash(-r.price);
      c.health = 100; c.dmg = null; c.stalled = false; c.pwr = 1; c.flats = false; c.bent = null; c.camber = null;
      this.vehicles.fleet.refit(c);
      this.hud.subtitle("Good as new. Mostly.");
      O.rows = this.rows(c); this.render(); return;
    }
    const v = r.opts[r.i][1];
    if (v === r.own) { this.hud.subtitle("That's what it's got already."); return; }
    if (this.hud.cash < r.price) { this.hud.subtitle("Not enough cash."); if (this.sfx.dry) this.sfx.dry(); return; }
    this.hud.addCash(-r.price); r.own = v;
    if (this.sfx.click) this.sfx.click();
    this.hud.subtitle(`${r.label}: ${r.opts[r.i][0]}. Paid $${r.price}.`);
    this.render();
  }
  render() {
    const O = this.open; if (!O) return;
    const cash = this.hud.cash, c = O.c;
    O.el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px">
      <b style="font:800 13px/1 Chivo,Arial;letter-spacing:.14em;color:#e0b040">SALT LINE CUSTOMS</b>
      <span style="font:700 13px/1 monospace;color:#7ce08a">$${cash.toLocaleString("en-US")}</span></div>
      <div style="font:600 12px/1.4 Archivo,Arial;opacity:.7;margin-bottom:10px">${carName(c.m)}</div>` +
      O.rows.map((r, i) => {
        const on = i === O.sel, name = r.opts[r.i][0], owned = r.opts[r.i][1] === r.own && r.key !== "fix", arrows = on && r.opts.length > 1;
        const sw = r.key === "paint" ? `<i style="display:inline-block;width:10px;height:10px;margin-right:6px;background:#${(r.opts[r.i][1] >>> 0).toString(16).padStart(6, "0")}"></i>` : "";
        return `<div style="display:flex;justify-content:space-between;gap:16px;padding:7px 10px;margin:2px 0;${on ? "background:rgba(224,176,64,.24);color:#fff" : "opacity:.8"}">
          <span style="opacity:.7;min-width:72px">${r.label}</span><span>${arrows ? "&#9664; " : ""}${sw}${name}${arrows ? " &#9654;" : ""}</span>
          <span style="font-family:monospace;${owned ? "color:#7ce08a" : cash < r.price ? "color:#d06060" : ""}">${owned ? "OWNED" : r.price ? "$" + r.price : ""}</span></div>`;
      }).join("") +
      `<div style="margin-top:10px;font:600 11px/1.5 Archivo,Arial;opacity:.75"><kbd>W</kbd> <kbd>S</kbd> Part &nbsp; <kbd>A</kbd> <kbd>D</kbd> Try &nbsp; <kbd>E</kbd> Buy &nbsp; <kbd>Esc</kbd> Drive off</div>`;
  }
}
