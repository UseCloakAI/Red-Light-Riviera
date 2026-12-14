"""LGE: Pulse Instinct 2 — trainer. Free compute only (a Kaggle GPU session, or any CPU).

    python3 train.py all --hours 10 --out out            # the whole run the Kaggle notebook does
    python3 train.py teacher --sex male --minutes 240     # one stage at a time
    python3 train.py student --sex male --tier chromebook
    python3 train.py eval --out out
    python3 train.py all --smoke                           # 3-minute CPU check of every stage
    python3 train.py all --smoke --lanes 2 --prec f32      # same, with the two-GPU layout and float32 physics

Stages
  1. teacher (per sex): PPO, 8192 bodies x 32 decisions per update on the GPU sim, actor 512-512-256,
     critic sees privileged extras (friction, mass, solver passes, next hit). Curriculum: hits, injuries,
     run speed and randomization ramp up only while the bodies keep their feet and follow the clips.
     One GPU: the female teacher starts from the male one (same skills, different proportions).
     Two GPUs (Kaggle T4 x2): male and female run side by side from scratch, each on its own GPU, with
     about 2.5x the teacher time each.
Physics precision (--prec auto): float64 on P100-class GPUs, float32 on T4-class GPUs (tests/precision.py).
  2. student (per sex x tier): DAgger distillation of the teacher into small ReLU nets the browser can run,
     then int8 quantization-aware fine-tuning (per-row symmetric weights), so the shipped file is what was tested.
        mac         281-256-256-16   ~140k multiply-adds per decision, ~150 KB
        chromebook  281-96-96-16     ~37k multiply-adds per decision,  ~40 KB
  3. eval: falls per minute with hits off / half / full, clip tracking error, no-brain baseline, GIFs, plots.
  4. export: instinct2-<sex>-<tier>.json (int8) + instinct-motion.json, zipped with the report.
Every stage checkpoints to --out and is skipped on a rerun if its file is already there.
"""
import argparse
import base64
import json
import math
import os
import shutil
import sys
import time

import numpy as np
import torch
import torch.nn as nn

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import backend  # noqa: E402
import core     # noqa: E402
import motion   # noqa: E402

NOBS, NPRIV, NA = core.NOBS, core.NPRIV, core.NA
TIERS = {"mac": [256, 256], "chromebook": [96, 96]}
TEACHER = [512, 512, 256]


LANE = os.environ.get("PI2_LANE", "")


def log(*a):
    if LANE:
        print(time.strftime("%H:%M:%S"), f"[{LANE}]", *a, flush=True)
    else:
        print(time.strftime("%H:%M:%S"), *a, flush=True)


def pick_prec(device):
    """float64 where the GPU has real fp64 units (P100, V100, A100, H100), float32 elsewhere (T4, L4, consumer
    cards run fp64 at 1/32 to 1/64 speed). CPU keeps float64 so the tests stay bit-exact."""
    if device != "cuda":
        return "f64"
    major, minor = torch.cuda.get_device_capability(0)
    return "f64" if (major, minor) in ((6, 0), (7, 0), (8, 0), (9, 0)) else "f32"


def n_lanes(a):
    if a.lanes:
        return a.lanes
    return 2 if a.device == "cuda" and torch.cuda.device_count() >= 2 else 1


# ---------------- nets ----------------
class Norm(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.register_buffer("mean", torch.zeros(n)); self.register_buffer("var", torch.ones(n))
        self.register_buffer("count", torch.tensor(1e-4))

    @torch.no_grad()
    def update(self, x):
        bm = x.mean(0); bv = x.var(0, unbiased=False); bc = x.shape[0]
        d = bm - self.mean; tot = self.count + bc
        self.mean += d * bc / tot
        self.var.copy_((self.var * self.count + bv * bc + d * d * self.count * bc / tot) / tot)
        self.count.fill_(float(tot))

    def forward(self, x):
        return ((x - self.mean) / torch.sqrt(self.var + 1e-8)).clamp(-8, 8)


def mlp(sizes, act=nn.ELU, out_gain=0.01):
    L = []
    for i in range(len(sizes) - 1):
        lin = nn.Linear(sizes[i], sizes[i + 1]); last = i == len(sizes) - 2
        nn.init.orthogonal_(lin.weight, out_gain if last else math.sqrt(2)); nn.init.zeros_(lin.bias)
        L.append(lin)
        if not last:
            L.append(act())
    return nn.Sequential(*L)


class Teacher(nn.Module):
    def __init__(self):
        super().__init__()
        self.norm = Norm(NOBS); self.pnorm = Norm(NPRIV)
        self.pi = mlp([NOBS] + TEACHER + [NA])
        self.v = mlp([NOBS + NPRIV] + TEACHER + [1], out_gain=1.0)
        self.logstd = nn.Parameter(torch.full((NA,), -1.0))

    def mean(self, o):
        return torch.tanh(self.pi(self.norm(o)))

    def value(self, o, p):
        return self.v(torch.cat([self.norm(o), self.pnorm(p)], -1)).squeeze(-1)


def fake_q(w):
    """Per-row symmetric int8, straight-through: what the game will multiply with."""
    s = w.abs().amax(1, keepdim=True).clamp_min(1e-8) / 127.0
    q = torch.round(w / s).clamp(-127, 127) * s
    return w + (q - w).detach()


class Student(nn.Module):
    def __init__(self, hidden):
        super().__init__()
        self.hidden = hidden
        self.norm = Norm(NOBS)
        sizes = [NOBS] + hidden + [NA]
        self.layers = nn.ModuleList(nn.Linear(sizes[i], sizes[i + 1]) for i in range(len(sizes) - 1))
        self.quant = False

    def forward(self, o):
        x = self.norm(o)
        for i, l in enumerate(self.layers):
            w = fake_q(l.weight) if self.quant else l.weight
            x = nn.functional.linear(x, w, l.bias)
            x = torch.relu(x) if i < len(self.layers) - 1 else torch.tanh(x)
        return x


# ---------------- curriculum ----------------
def apply_level(env, L):
    env.set(hit=L, inj=0.3 * L, run=L, dr=0.3 + 0.7 * L, track=1.0)


# ---------------- teacher (PPO) ----------------
def train_teacher(a, sex, minutes, out, init=None, bank=None):
    path = os.path.join(out, f"teacher_{sex}.pt")
    if os.path.exists(path) and not a.smoke:
        log("teacher", sex, "already trained, skipping"); return path
    dev = torch.device(a.device)
    N, T = a.envs, a.horizon
    env = backend.Env(N, sex, a.device, bank=bank, seed=a.seed + (0 if sex == "male" else 100))
    ag = Teacher().to(dev)
    L = 0.0
    if init:
        ck = torch.load(init, map_location=dev, weights_only=False)
        ag.load_state_dict(ck["agent"]); L = 0.5 * ck.get("level", 0.0)
        log("teacher", sex, "starts from", os.path.basename(init), "at level", round(L, 2))
    opt = torch.optim.Adam(ag.parameters(), lr=a.lr)
    lr = a.lr
    gamma, lam, clip, epochs, nmb = 0.98, 0.95, 0.2, 5, 8
    obs, priv = env.reset()
    t0 = time.time(); it = 0; hist = []
    logf = open(os.path.join(out, f"teacher_{sex}.jsonl"), "a")
    B_o = torch.zeros(T, N, NOBS, device=dev); B_p = torch.zeros(T, N, NPRIV, device=dev)
    B_a = torch.zeros(T, N, NA, device=dev); B_mu = torch.zeros(T, N, NA, device=dev); B_lp = torch.zeros(T, N, device=dev); B_r = torch.zeros(T, N, device=dev)
    B_d = torch.zeros(T, N, device=dev); B_v = torch.zeros(T + 1, N, device=dev); B_boot = torch.zeros(T, N, device=dev)
    last_ck = time.time()
    while time.time() - t0 < minutes * 60:
        apply_level(env, L)
        ag.norm.update(obs); ag.pnorm.update(priv)
        S_fell = torch.zeros(N, device=dev); S_lost = torch.zeros(N, device=dev)
        S_pose = torch.zeros(N, device=dev); S_err = torch.zeros(N, device=dev)
        with torch.no_grad():
            for t in range(T):
                mu = ag.mean(obs); std = ag.logstd.exp()
                act = mu + std * torch.randn_like(mu)
                lp = torch.distributions.Normal(mu, std).log_prob(act).sum(-1)
                B_o[t] = obs; B_p[t] = priv; B_a[t] = act; B_mu[t] = mu; B_lp[t] = lp; B_v[t] = ag.value(obs, priv)
                obs, priv, rew, done, timeout, obs_last, priv_last, info = env.step(act.clamp(-1, 1))
                B_r[t] = rew; B_d[t] = done.float()
                if timeout.any():
                    B_boot[t] = torch.where(timeout, ag.value(obs_last, priv_last), torch.zeros_like(rew))
                else:
                    B_boot[t].zero_()
                S_fell += info[:, 0]; S_lost += info[:, 5]; S_pose += info[:, 2]; S_err += info[:, 6]
            B_v[T] = ag.value(obs, priv)
        falls = float(S_fell.sum()); lost = float(S_lost.sum())
        rpose = float(S_pose.mean()) / T; perr = float(S_err.mean()) / T
        body_s = N * T * core.DT
        adv = torch.zeros(T, N, device=dev); g = torch.zeros(N, device=dev)
        for t in reversed(range(T)):
            nv = B_v[t + 1] * (1 - B_d[t]) + B_boot[t]
            delta = B_r[t] + gamma * nv - B_v[t]
            g = delta + gamma * lam * (1 - B_d[t]) * g
            adv[t] = g
        ret = adv + B_v[:T]
        fo = B_o.reshape(-1, NOBS); fp = B_p.reshape(-1, NPRIV); fa = B_a.reshape(-1, NA); fmu = B_mu.reshape(-1, NA)
        old_ls = ag.logstd.detach().clone()
        flp = B_lp.reshape(-1); fadv = adv.reshape(-1); fret = ret.reshape(-1)
        fadv = (fadv - fadv.mean()) / (fadv.std() + 1e-8)
        n = fo.shape[0]; mb = n // nmb; kls = []
        for _ in range(epochs):
            perm = torch.randperm(n, device=dev)
            for s in range(0, n, mb):
                idx = perm[s:s + mb]
                mu = ag.mean(fo[idx]); std = ag.logstd.exp()
                d = torch.distributions.Normal(mu, std); lp = d.log_prob(fa[idx]).sum(-1)
                ratio = (lp - flp[idx]).exp()
                lpi = -torch.min(ratio * fadv[idx], ratio.clamp(1 - clip, 1 + clip) * fadv[idx]).mean()
                lv = 0.5 * (ag.value(fo[idx], fp[idx]) - fret[idx]).pow(2).mean()
                loss = lpi + lv
                opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(ag.parameters(), 1.0); opt.step()
                with torch.no_grad():   # exact KL(old || new) between the two Gaussians
                    ls = ag.logstd
                    kl_t = (ls - old_ls + (torch.exp(2 * old_ls) + (fmu[idx] - mu) ** 2) / (2 * torch.exp(2 * ls)) - 0.5).sum(-1).mean()
                    kls.append(kl_t.item())
            kl = float(np.mean(kls[-nmb:]))
            # adaptive step size (keeps updates near a KL of 0.01)
            if kl > 0.02:
                lr = max(1e-5, lr / 1.5)
            elif kl < 0.005:
                lr = min(1e-3, lr * 1.5)
            for gp in opt.param_groups:
                gp["lr"] = lr
        with torch.no_grad():
            ag.logstd.clamp_(-2.8, -0.7)
        it += 1
        falls_s = falls / body_s; lost_s = lost / body_s
        # curriculum: harder only while they keep their feet and follow the clips
        if falls_s + lost_s < a.gate_falls and rpose > a.gate_pose:
            L = min(1.0, L + 0.02)
        elif falls_s + lost_s > 3 * a.gate_falls and L > 0:
            L = max(0.0, L - 0.01)
        rec = dict(it=it, min=round((time.time() - t0) / 60, 2), samples=it * N * T, level=round(L, 3),
                   falls_per_min=round(60 * falls_s, 3), lost_per_min=round(60 * lost_s, 3), r_pose=round(rpose, 3),
                   rew=round(float(B_r.mean()), 3), err_cm=round(100 * math.sqrt(max(0.0, perr) / 18), 2),
                   std=round(float(ag.logstd.detach().exp().mean()), 3), lr=round(lr, 6), kl=round(kl, 4),
                   sps=round(it * N * T / max(1e-6, time.time() - t0)))
        logf.write(json.dumps(rec) + "\n"); logf.flush(); hist.append(rec)
        if it % (1 if a.smoke else 20) == 0:
            log("teacher", sex, rec)
        if time.time() - last_ck > 600:
            torch.save(dict(agent=ag.state_dict(), level=L, it=it), path + ".part"); last_ck = time.time()
    torch.save(dict(agent=ag.state_dict(), level=L, it=it), path)
    if os.path.exists(path + ".part"):
        os.remove(path + ".part")
    log("teacher", sex, "done:", it, "updates, level", round(L, 2))
    return path


# ---------------- student (DAgger + int8 QAT) ----------------
def train_student(a, sex, tier, minutes, out, bank=None):
    path = os.path.join(out, f"student_{sex}_{tier}.pt")
    if os.path.exists(path) and not a.smoke:
        log("student", sex, tier, "already trained, skipping"); return path
    dev = torch.device(a.device)
    ck = torch.load(os.path.join(out, f"teacher_{sex}.pt"), map_location=dev, weights_only=False)
    te = Teacher().to(dev); te.load_state_dict(ck["agent"]); te.eval()
    L = ck.get("level", 1.0)
    st = Student(TIERS[tier]).to(dev)
    st.norm.load_state_dict(te.norm.state_dict())
    N = min(a.envs, 4096)
    env = backend.Env(N, sex, a.device, bank=bank, seed=a.seed + 7 + len(tier))
    apply_level(env, L)
    opt = torch.optim.Adam(st.parameters(), lr=1e-3)
    obs, _ = env.reset()
    K = 48                                    # decisions kept in the replay window
    buf_o = torch.zeros(K, N, NOBS, device=dev); buf_y = torch.zeros(K, N, NA, device=dev)
    t0 = time.time(); it = 0; k = 0; filled = 0
    logf = open(os.path.join(out, f"student_{sex}_{tier}.jsonl"), "a")
    while True:
        frac = (time.time() - t0) / (minutes * 60)
        if frac >= 1:
            break
        beta = max(0.0, 1.0 - frac / 0.3)        # teacher drives at first, then the student alone
        st.quant = frac > 0.6                    # last 40%: train through int8 weights
        for gp in opt.param_groups:
            gp["lr"] = 1e-3 if frac < 0.6 else 3e-4 * (1.0 - frac) / 0.4 + 2e-5
        falls = 0.0
        with torch.no_grad():
            for t in range(8):
                y = te.mean(obs)
                s = st(obs)
                use_t = (torch.rand(N, 1, device=dev) < beta).float()
                act = use_t * (y + 0.1 * torch.randn_like(y)) + (1 - use_t) * s
                buf_o[k] = obs; buf_y[k] = y; k = (k + 1) % K; filled = min(K, filled + 1)
                obs, _, rew, done, timeout, _, _, info = env.step(act.clamp(-1, 1))
                falls += info[:, 0].sum().item()
        fo = buf_o[:filled].reshape(-1, NOBS); fy = buf_y[:filled].reshape(-1, NA)
        for _ in range(4):
            idx = torch.randint(0, fo.shape[0], (8192,), device=dev)
            loss = (st(fo[idx]) - fy[idx]).pow(2).mean()
            opt.zero_grad(); loss.backward(); opt.step()
        it += 1
        if it % (5 if a.smoke else 100) == 0:
            rec = dict(it=it, min=round((time.time() - t0) / 60, 2), beta=round(beta, 2), quant=st.quant,
                       mse=round(float(loss.detach()), 5), falls_per_min=round(60 * falls / (N * 8 * core.DT), 3))
            logf.write(json.dumps(rec) + "\n"); logf.flush(); log("student", sex, tier, rec)
    st.quant = True
    torch.save(dict(student=st.state_dict(), hidden=TIERS[tier], level=L), path)
    return path


def load_student(path, dev):
    ck = torch.load(path, map_location=dev, weights_only=False)
    st = Student(ck["hidden"]).to(dev); st.load_state_dict(ck["student"]); st.quant = True; st.eval()
    return st


# ---------------- export (what the game loads) ----------------
def export_student(st, sex, tier, out, bank_names):
    layers = []
    for i, l in enumerate(st.layers):
        w = l.weight.detach().cpu().double()
        s = w.abs().amax(1).clamp_min(1e-8) / 127.0
        q = torch.round(w / s[:, None]).clamp(-127, 127).to(torch.int8).numpy()
        layers.append(dict(inp=int(w.shape[1]), out=int(w.shape[0]),
                           w=base64.b64encode(q.tobytes()).decode(),
                           s=[float("%.6g" % v) for v in s.numpy()],
                           b=[float("%.6g" % v) for v in l.bias.detach().cpu().numpy()],
                           act="relu" if i < len(st.layers) - 1 else "tanh"))
    doc = dict(engine="LGE: Pulse Instinct", version=2, kind="imitation", sex=sex, tier=tier,
               obs=NOBS, act=NA, smooth=core.SMOOTH, hz=30, clips=list(bank_names),
               rest=[[float("%.6g" % v) for v in row] for row in backend.sim.MU_R],
               norm=dict(mean=[float("%.6g" % v) for v in st.norm.mean.cpu().numpy()],
                         std=[float("%.6g" % v) for v in torch.sqrt(st.norm.var + 1e-8).cpu().numpy()]),
               layers=layers)
    p = os.path.join(out, "game", f"instinct2-{sex}-{tier}.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(doc, open(p, "w"), separators=(",", ":"))
    return p


# ---------------- eval ----------------
@torch.no_grad()
def evaluate(policy, sex, dev, bank, hit, seconds=20, n=1024, seed=99):
    env = backend.Env(n, sex, dev, bank=bank, seed=seed)
    apply_level(env, 1.0); env.set(hit=hit, inj=0.3 if hit > 0 else 0.0)
    obs, _ = env.reset()
    steps = int(seconds * 30); falls = 0.0; perr = torch.zeros(5, device=dev); cnt = torch.zeros(5, device=dev)
    for _ in range(steps):
        clip = env.Iv[:, 0].clone()
        obs, _, rew, done, timeout, _, _, info = env.step(policy(obs).clamp(-1, 1))
        falls += info[:, 0].sum().item()
        ok = info[:, 0] == 0
        for c in range(5):
            m = (clip == c) & ok
            perr[c] += info[m, 6].sum(); cnt[c] += m.sum()
    err = (100 * torch.sqrt(perr / cnt.clamp_min(1) / 18)).cpu().numpy()
    return dict(falls_per_min=round(60 * falls / (n * steps * core.DT), 3),
                err_cm={str(bank["names"][c]): round(float(err[c]), 2) for c in range(5)})


def run_eval(a, out, bank):
    dev = torch.device(a.device); rep = {}
    n = 64 if a.smoke else 1024; sec = 3 if a.smoke else 20
    for sex in ("male", "female"):
        tp = os.path.join(out, f"teacher_{sex}.pt")
        if not os.path.exists(tp):
            continue
        te = Teacher().to(dev); te.load_state_dict(torch.load(tp, map_location=dev, weights_only=False)["agent"])
        pols = {"no brain (clip targets only)": lambda o: torch.zeros(o.shape[0], NA, device=o.device),
                "teacher": te.mean}
        for tier in TIERS:
            sp = os.path.join(out, f"student_{sex}_{tier}.pt")
            if os.path.exists(sp):
                pols[f"{tier} (int8)"] = load_student(sp, dev)
        for name, pol in pols.items():
            for hit in (0.0, 0.5, 1.0):
                r = evaluate(pol, sex, a.device, bank, hit, seconds=sec, n=n)
                rep.setdefault(sex, {}).setdefault(name, {})[f"hits x{hit}"] = r
                log("eval", sex, name, hit, r)
    json.dump(rep, open(os.path.join(out, "eval.json"), "w"), indent=1)
    write_report(out, rep)
    try:
        plots(out)
        for sex in ("male", "female"):
            sp = os.path.join(out, f"student_{sex}_chromebook.pt")
            if os.path.exists(sp):
                gif(load_student(sp, dev), sex, a.device, bank, os.path.join(out, f"{sex}-chromebook.gif"),
                    seconds=3 if a.smoke else 10)
    except Exception as ex:   # pictures are a bonus; never lose the run over them
        log("plots/gif skipped:", ex)
    return rep


def write_report(out, rep):
    L = ["# LGE: Pulse Instinct 2: results", "",
         "Falls per minute of play per body (lower is better), and how far the body is from the clip (cm, average per joint).", ""]
    for sex, pols in rep.items():
        L += [f"## {sex}", "", "| brain | no hits | hits x0.5 | hits x1 | walk err | run err | idle err |", "|---|---|---|---|---|---|---|"]
        for name, r in pols.items():
            e = r["hits x0.0"]["err_cm"]
            L.append(f"| {name} | {r['hits x0.0']['falls_per_min']} | {r['hits x0.5']['falls_per_min']} | "
                     f"{r['hits x1.0']['falls_per_min']} | {e.get('walk')} | {e.get('run')} | {e.get('idle')} |")
        L.append("")
    open(os.path.join(out, "REPORT.md"), "w").write("\n".join(L))


def plots(out):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(1, 3, figsize=(15, 4))
    for sex in ("male", "female"):
        p = os.path.join(out, f"teacher_{sex}.jsonl")
        if not os.path.exists(p):
            continue
        R = [json.loads(l) for l in open(p)]
        x = [r["min"] for r in R]
        ax[0].plot(x, [r["level"] for r in R], label=sex); ax[0].set_title("curriculum level (hits, run speed)")
        ax[1].plot(x, [r["falls_per_min"] for r in R], label=sex); ax[1].set_title("falls per minute"); ax[1].set_yscale("log")
        ax[2].plot(x, [r["err_cm"] for r in R], label=sex); ax[2].set_title("clip error (cm per joint)")
    for a_ in ax:
        a_.set_xlabel("minutes"); a_.legend()
    fig.tight_layout(); fig.savefig(os.path.join(out, "training.png"), dpi=90); plt.close(fig)


@torch.no_grad()
def gif(policy, sex, dev, bank, path, seconds=10):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.animation import FuncAnimation, PillowWriter
    env = backend.Env(1, sex, dev, bank=bank, seed=5)
    apply_level(env, 1.0); env.set(hit=0.7, inj=0.0)
    obs, _ = env.reset(); env.F[:, core.F_T] = 0
    frames = []
    for i in range(int(seconds * 30)):
        obs, *_ = env.step(policy(obs).clamp(-1, 1))
        P = env.P[0].cpu().numpy().copy(); R = env.REF[0, 0].cpu().numpy().copy()
        R[1:] += np.array([P[0, 0], R[0, 1], P[0, 2]]); R[0] = [P[0, 0], R[0, 1], P[0, 2]]
        frames.append((P, R, str(bank["names"][int(env.Iv[0, 0])])))
    fig = plt.figure(figsize=(4, 4)); ax = fig.add_subplot(111)
    segs = motion.SEG_I

    def draw(i):
        ax.clear(); P, R, name = frames[i]
        cx, cz = P[0, 0], P[0, 2]
        for a_, b_ in segs:
            ax.plot([R[a_, 0] - cx, R[b_, 0] - cx], [R[a_, 1], R[b_, 1]], color="#bbb", lw=3)
            ax.plot([P[a_, 0] - cx, P[b_, 0] - cx], [P[a_, 1], P[b_, 1]], color="#d33", lw=2)
        ax.axhline(0, color="k", lw=1); ax.set_xlim(-1.1, 1.1); ax.set_ylim(-0.05, 2.1); ax.set_aspect("equal")
        ax.set_title(f"{sex} · {name} (grey = clip)", fontsize=9); ax.axis("off")
    anim = FuncAnimation(fig, draw, frames=len(frames))
    anim.save(path, writer=PillowWriter(fps=30)); plt.close(fig)


# ---------------- the whole run ----------------
def run_lane(a, sex, out, bank):
    """One sex start to finish on one GPU: teacher, then both students. Two GPUs run two lanes side by side."""
    budget = a.hours * 60
    mins = dict(t=1.5, s=0.35) if a.smoke else dict(t=0.72 * budget, s=0.10 * budget)
    train_teacher(a, sex, mins["t"], out, bank=bank)
    for tier in TIERS:
        train_student(a, sex, tier, mins["s"], out, bank=bank)
    log("lane", sex, "done")


def run_all_lanes(a, out, bank):
    import subprocess
    t0 = time.time()
    keep = ["--hours", str(a.hours), "--envs", str(a.envs), "--horizon", str(a.horizon), "--lr", str(a.lr),
            "--gate-falls", str(a.gate_falls), "--gate-pose", str(a.gate_pose), "--seed", str(a.seed),
            "--device", a.device, "--out", out, "--prec", a.prec] + (["--smoke"] if a.smoke else [])
    procs = []
    for i, sex in enumerate(("male", "female")):
        env = dict(os.environ, PI2_LANE=sex)
        if a.device == "cuda":
            env["CUDA_VISIBLE_DEVICES"] = str(i)
        procs.append(subprocess.Popen([sys.executable, "-u", os.path.abspath(__file__), "lane", "--sex", sex] + keep,
                                      env=env))
    log("training male on GPU 0 and female on GPU 1 side by side" if a.device == "cuda" else "two lanes on the CPU")
    codes = [p.wait() for p in procs]
    if any(codes):
        log("a lane stopped with an error", codes, "- evaluating and packing what finished")
    rep = run_eval(a, out, bank)
    pack(out, bank)
    log("all done in", round((time.time() - t0) / 3600, 2), "h")
    return rep


def run_all(a):
    out = a.out; os.makedirs(out, exist_ok=True)
    bank = backend.load_bank(os.path.join(out, "motion_bank.npz"))
    if n_lanes(a) >= 2:
        return run_all_lanes(a, out, bank)
    budget = a.hours * 60
    if a.smoke:
        mins = dict(tm=1.2, tf=0.8, s=0.35)
    else:
        mins = dict(tm=0.40 * budget, tf=0.25 * budget, s=0.06 * budget)
    t0 = time.time()
    tm = train_teacher(a, "male", mins["tm"], out, bank=bank)
    train_teacher(a, "female", mins["tf"], out, init=tm, bank=bank)
    for sex in ("male", "female"):
        for tier in TIERS:
            train_student(a, sex, tier, mins["s"], out, bank=bank)
            pack(out, bank)              # keep a usable zip after every stage
    rep = run_eval(a, out, bank)
    pack(out, bank)
    log("all done in", round((time.time() - t0) / 3600, 2), "h")
    return rep


def pack(out, bank):
    names = [str(n) for n in bank["names"]]
    game = os.path.join(out, "game"); os.makedirs(game, exist_ok=True)
    mj = os.path.join(game, "instinct-motion.json")
    if not os.path.exists(mj):
        motion.export_bank(motion.build_bank(), mj)
    for sex in ("male", "female"):
        for tier in TIERS:
            sp = os.path.join(out, f"student_{sex}_{tier}.pt")
            if os.path.exists(sp):
                export_student(load_student(sp, "cpu"), sex, tier, out, names)
    z = os.path.join(os.path.dirname(os.path.abspath(out)), "pulse-instinct-2-output")
    shutil.make_archive(z, "zip", out)
    return z + ".zip"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stage", choices=["all", "lane", "teacher", "student", "eval", "export"])
    ap.add_argument("--sex", default="male", choices=["male", "female"])
    ap.add_argument("--tier", default="chromebook", choices=list(TIERS))
    ap.add_argument("--hours", type=float, default=10.0)
    ap.add_argument("--minutes", type=float, default=60.0)
    ap.add_argument("--envs", type=int, default=8192)
    ap.add_argument("--horizon", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--gate-falls", type=float, default=0.05, help="falls + drift-offs per body-second allowed before hits get harder")
    ap.add_argument("--gate-pose", type=float, default=0.45, help="clip-matching score needed before hits get harder")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    ap.add_argument("--out", default="out")
    ap.add_argument("--init", default=None)
    ap.add_argument("--prec", default="auto", choices=["auto", "f64", "f32"],
                    help="physics precision: auto = float64 on P100/V100/A100/H100, float32 on T4 and other GPUs")
    ap.add_argument("--lanes", type=int, default=0, help="0 = auto: male and female side by side on 2 GPUs")
    ap.add_argument("--smoke", action="store_true", help="tiny CPU run of every stage (minutes, not hours)")
    a = ap.parse_args()
    if a.smoke:
        a.envs = min(a.envs, 256); a.horizon = 16
    torch.manual_seed(a.seed); np.random.seed(a.seed)
    os.makedirs(a.out, exist_ok=True)
    if a.prec == "auto":
        a.prec = pick_prec(a.device)
    backend.PREC = a.prec
    log("device", a.device, torch.cuda.get_device_name(0) if a.device == "cuda" else f"{os.cpu_count()} CPUs",
        "| physics", "float64" if a.prec == "f64" else "float32")
    bank = backend.load_bank(os.path.join(a.out, "motion_bank.npz"))
    if a.stage == "all":
        run_all(a)
    elif a.stage == "lane":
        run_lane(a, a.sex, a.out, bank)
    elif a.stage == "teacher":
        train_teacher(a, a.sex, a.minutes, a.out, init=a.init, bank=bank)
    elif a.stage == "student":
        train_student(a, a.sex, a.tier, a.minutes, a.out, bank=bank)
    elif a.stage == "eval":
        run_eval(a, a.out, bank)
    else:
        print(pack(a.out, bank))


if __name__ == "__main__":
    main()
