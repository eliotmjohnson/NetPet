import { clamp } from "./needs.js";

const EYE_STATES = ["closed", "happy", "half", "wide"];
const TONES = ["great", "good", "ok", "bad"];

/** Owns every DOM detail of the pet, the ball and particles. */
export class PetView {
  constructor(doc) {
    this.stage = doc.getElementById("stage");
    this.el = doc.getElementById("pet");
    this.eyes = this.el.querySelector(".eyes");
    this.bubble = doc.getElementById("bubble");
    this.particles = doc.getElementById("particles");
    this.ballEl = doc.getElementById("ball");
    this.x = 50;
    this.target = 50;
    this.speed = 18;
    this.facing = 1;
    this.pose = "idle";
    this.eyeState = null;
    this.holding = false;
    this.ballX = 58;
    this.bubbleTimer = 0;
    this.scheduleBlink();
  }

  moveTo(x, speed = 18) {
    this.target = clamp(x, -20, 120);
    this.speed = speed;
  }

  stop() {
    this.target = this.x;
  }

  arrived() {
    return Math.abs(this.target - this.x) < 0.5;
  }

  place(x) {
    this.x = this.target = x;
    this.el.style.left = `${x}%`;
  }

  update(dt) {
    const d = this.target - this.x;
    const moving = Math.abs(d) >= 0.5;
    if (moving) {
      this.x += Math.sign(d) * Math.min(Math.abs(d), this.speed * dt);
      this.setFacing(Math.sign(d));
    } else {
      this.x = this.target;
    }
    this.el.classList.toggle("moving", moving);
    this.el.classList.toggle("running", moving && this.speed > 30);
    this.el.style.left = `${this.x}%`;
    this.bubble.classList.toggle("edge-left", this.x < 18);
    this.bubble.classList.toggle("edge-right", this.x > 82);
    if (this.holding) this.ballEl.style.left = `${this.x + this.facing * 4}%`;
  }

  setFacing(dir) {
    if (!dir || dir === this.facing) return;
    this.facing = dir;
    this.el.classList.toggle("face-left", dir < 0);
  }

  faceToward(x) {
    if (x == null || Math.abs(x - this.x) < 2) return;
    this.setFacing(x < this.x ? -1 : 1);
  }

  setPose(p) {
    if (p === this.pose) return;
    this.el.classList.remove(`act-${this.pose}`);
    this.pose = p;
    if (p !== "idle") this.el.classList.add(`act-${p}`);
  }

  setEyes(state) {
    this.eyeState = state;
    for (const s of EYE_STATES)
      this.el.classList.toggle(`eyes-${s}`, s === state);
  }

  setTone(tone) {
    for (const t of TONES) this.el.classList.toggle(`tone-${t}`, t === tone);
  }

  setWagFast(on) {
    this.el.classList.toggle("wag-fast", on);
  }

  setColor(hex) {
    document.documentElement.style.setProperty("--pet", hex);
  }

  say(text, ms = 2600) {
    this.bubble.textContent = text;
    this.bubble.classList.add("show");
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(
      () => this.bubble.classList.remove("show"),
      ms,
    );
  }

  burst(emoji, count = 1, spread = 24) {
    this.burstAt(this.x, emoji, count, spread, 26);
  }

  burstAt(x, emoji, count = 1, spread = 16, bottom = 18) {
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      p.textContent = emoji;
      p.style.left = `${x + (Math.random() - 0.5) * (spread / 4)}%`;
      p.style.bottom = `${bottom + Math.random() * 6}%`;
      p.style.setProperty("--dx", `${(Math.random() - 0.5) * spread * 2}px`);
      p.style.animationDelay = `${i * 110}ms`;
      p.addEventListener("animationend", () => p.remove());
      this.particles.append(p);
    }
  }

  lookAt(clientX, clientY) {
    if (this.eyeState === "closed") return;
    const r = this.el.getBoundingClientRect();
    const dx = clamp((clientX - (r.left + r.width / 2)) / 160, -1, 1);
    const dy = clamp((clientY - (r.top + r.height / 2)) / 160, -1, 1);
    this.eyes.style.setProperty("--lx", `${dx * this.facing * 5}px`);
    this.eyes.style.setProperty("--ly", `${dy * 4}px`);
  }

  scheduleBlink() {
    setTimeout(
      () => {
        if (!this.eyeState) {
          this.el.classList.add("blink");
          setTimeout(() => this.el.classList.remove("blink"), 140);
        }
        this.scheduleBlink();
      },
      2200 + Math.random() * 4200,
    );
  }

  setBall(x) {
    this.ballX = x;
    this.ballEl.style.left = `${x}%`;
  }

  throwBall(fromX, toX) {
    this.hold(false);
    const b = this.ballEl;
    b.style.transition = "none";
    b.style.left = `${fromX}%`;
    void b.offsetWidth;
    b.style.transition = "left .9s cubic-bezier(.2,.7,.3,1)";
    b.classList.remove("flying");
    void b.offsetWidth;
    b.classList.add("flying");
    b.style.left = `${toX}%`;
    this.ballX = toX;
    setTimeout(() => {
      b.classList.remove("flying");
      b.style.transition = "";
    }, 950);
  }

  hold(on) {
    this.holding = on;
    this.ballEl.classList.toggle("held", on);
    if (!on) this.setBall(clamp(this.x + this.facing * 7, 4, 96));
  }
}
