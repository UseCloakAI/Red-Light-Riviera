"""The float32 build (for T4-class GPUs) must be all float32 and behave like the float64 build.
    python tests/precision.py          (CPU, a few minutes)
1. Compiles the float32 build and scans numba's typed code: no value in the physics or task may be float64
   (one stray float64 makes the GPU fall back to its slow fp64 units).
2. Runs the same bodies in both builds (no brain, then random muscles) and compares falls, drift-offs,
   reward and clip error. They can't match step for step (the random numbers differ), but the averages must."""
import os, sys
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import backend, core
from numba import types
from numba.core import ir

bank = backend.load_bank(os.environ.get("BANK"))
N = int(os.environ.get("N", 512)); STEPS = int(os.environ.get("STEPS", 300))

# 1. no float64 anywhere in the float32 build
env = backend.Env(8, "male", "cpu", bank=bank, prec="f32")
env.reset(); env.step(torch.zeros(8, core.NA))
step, _ = backend._CACHE[("cpu", "f32")]
G = step.py_func.__globals__
src = open(core.__file__).read().split("\n")
leaks = []
for name in core.ORDER:
    for ov in G[name].overloads.values():
        ta = ov.type_annotation
        for blk in ta.blocks.values():
            for st in blk.body:
                if not isinstance(st, ir.Assign) or ta.typemap.get(st.target.name) != types.float64:
                    continue
                if isinstance(st.value, (ir.Const, ir.FreeVar, ir.Global)):
                    continue        # a literal before its FT() cast, folded at compile time
                leaks.append((name, st.loc.line, src[st.loc.line - 1].strip()))
for l in sorted(set(leaks)):
    print("float64 leak:", l)
assert not leaks, "float32 build still does float64 math"
print("1. float32 build: no float64 math")


# 2. same behaviour on average
def run(prec, mode, sex):
    env = backend.Env(N, sex, "cpu", bank=bank, seed=11, prec=prec)
    env.reset()
    g = torch.Generator().manual_seed(5)
    fell = lost = 0.0; rew = 0.0; perr = 0.0; bad = 0
    for _ in range(STEPS):
        a = torch.zeros(N, core.NA) if mode == "zero" else (torch.rand(N, core.NA, generator=g) * 2 - 1) * 0.5
        obs, priv, r, done, timeout, _, _, info = env.step(a)
        bad += int((~torch.isfinite(obs)).any(1).sum())
        fell += float(info[:, 0].sum()); lost += float(info[:, 5].sum())
        rew += float(r.mean()); perr += float(info[:, 6].mean())
        if done.any():
            env.reset(done)
    sec = N * STEPS / 30.0
    return dict(falls=(fell + lost) / sec, rew=rew / STEPS, perr=perr / STEPS, nan=bad)


worst = 0.0
for sex in ("male", "female"):
    for mode in ("zero", "random"):
        a, b = run("f64", mode, sex), run("f32", mode, sex)
        print(f"   {sex:6s} {mode:6s} f64 {a}\n   {'':13s} f32 {b}")
        assert b["nan"] <= a["nan"] + 2, "float32 blows up more often"
        for k in ("falls", "rew", "perr"):
            rel = abs(a[k] - b[k]) / max(abs(a[k]), 1e-3)
            worst = max(worst, rel)
            assert rel < 0.15, f"float32 behaves differently: {k} {a[k]:.4f} vs {b[k]:.4f}"
print(f"2. float32 behaves like float64 (worst average difference {worst * 100:.1f}%)")
print("ok")
