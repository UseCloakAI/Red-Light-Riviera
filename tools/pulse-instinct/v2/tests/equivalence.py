"""CPU (numba) and GPU (numba.cuda) builds of core.py must agree.
    NUMBA_ENABLE_CUDASIM=1 python tests/equivalence.py           (no GPU: CUDA simulator)
    PREC=f32 ...                                                 (the float32 / T4 build)
Every step both backends start from the same state (the CPU's), take one step with the same muscles and
random numbers, and are compared. Comparing whole trajectories doesn't work on a real GPU: its last-digit
rounding (fused multiply-add) grows in a chaotic ragdoll until a foot touches down one step earlier on one side.
  * continuous values (positions, velocities, observations, reward, per-body state) must match to rounding
  * on/off values (foot contact, fell, drifted off, episode over) sit on thresholds, so a last-digit
    difference can flip one; that must stay rare (under 2% of body-steps) and those bodies are left out
    of the continuous comparison for that step."""
import os, sys
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import backend, core

N = int(os.environ.get("N", 6)); STEPS = int(os.environ.get("STEPS", 12)); PREC = os.environ.get("PREC", "f64")
FD = torch.float64 if PREC == "f64" else torch.float32
bank = backend.load_bank(os.environ.get("BANK"))
env = backend.Env(N, "female", "cpu", bank=bank, seed=3, prec=PREC)
env.reset()
names = ["ACT", "P", "O", "PEN", "IMa", "RADa", "STL", "MNL", "LENS", "STR", "INJ", "PREV", "AP", "REF", "Iv", "F", "G",
         "R", "OBS", "OBS_LAST", "PRIV", "PRIV_LAST", "REW", "DONE", "INFO"]
from numba import cuda
SIM = os.environ.get("NUMBA_ENABLE_CUDASIM") == "1"
gpu = {k: cuda.to_device(getattr(env, k).numpy().copy()) for k in names}
T = tuple(t.numpy() for t in env.T_t)
Tg = tuple(cuda.to_device(t) for t in T)
step_c, _ = backend.compile_backend("cpu", PREC)
step_g, _ = backend.compile_backend("cuda", PREC)
TB = 32
CONT = list(range(core.O_CONT, core.O_CONT + 4))
KEEP = [i for i in range(core.NOBS) if i not in CONT]
rng = torch.Generator().manual_seed(7)
worst = 0.0; where = None; flips = 0; checked = 0
for s in range(STEPS):
    act = torch.rand(N, 16, generator=rng) * 2 - 1
    R = torch.rand(N, core.KRND, generator=rng, dtype=torch.float64).to(FD)
    env.ACT.copy_(act.to(FD)); env.R.copy_(R)
    for k in names:                                    # same starting state on both sides
        gpu[k].copy_to_device(np.ascontiguousarray(getattr(env, k).numpy()))
    step_c(T, *[getattr(env, k).numpy() for k in names])
    step_g[(N + TB - 1) // TB, TB](Tg, *[gpu[k] for k in names])
    cuda.synchronize()
    c = {k: getattr(env, k).numpy() for k in ("P", "O", "OBS", "REW", "DONE", "F", "INFO")}
    g = {k: gpu[k].copy_to_host() for k in c}
    flip = ((c["DONE"] != g["DONE"]) | (c["INFO"][:, 0] != g["INFO"][:, 0]) | (c["INFO"][:, 5] != g["INFO"][:, 5])
            | (c["OBS"][:, CONT] != g["OBS"][:, CONT]).any(1))
    ok = ~flip & (c["DONE"] == 0)                        # a body that ended was reset with fresh random numbers
    flips += int(flip.sum()); checked += N
    for k in ("P", "O", "OBS", "REW", "F"):
        a, b = c[k][ok], g[k][ok]
        if k == "OBS":
            a, b = a[:, KEEP], b[:, KEEP]
        if a.size:
            d = float(np.nanmax(np.abs(a.astype(np.float64) - b.astype(np.float64))))
            if d > worst:
                worst, where = d, (s, k)
print(PREC, f"one-step max |cpu - gpu| over {STEPS} steps x {N} bodies: {worst:.3g} at {where};",
      f"on/off flips {flips}/{checked}")
tol = (1e-9 if SIM else 1e-6) if PREC == "f64" else 5e-3
assert worst < tol, "backends disagree"
assert flips <= max(1, 0.02 * checked), "on/off values flip too often"
print("ok")
