"""CPU (numba) and GPU (numba.cuda) builds of core.py must agree. Without a GPU, use the CUDA simulator:
    NUMBA_ENABLE_CUDASIM=1 python tests/equivalence.py      (bit-exact)
On a real GPU (the Kaggle notebook runs this first) math library rounding differs in the last digit,
so the check allows a tiny drift."""
import os, sys
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import backend, core

N = int(os.environ.get("N", 6)); STEPS = int(os.environ.get("STEPS", 12))
bank = backend.load_bank(os.environ.get("BANK"))
env = backend.Env(N, "female", "cpu", bank=bank, seed=3)
env.reset()
names = ["ACT", "P", "O", "PEN", "IMa", "RADa", "STL", "MNL", "LENS", "STR", "INJ", "PREV", "AP", "REF", "Iv", "F", "G",
         "R", "OBS", "OBS_LAST", "PRIV", "PRIV_LAST", "REW", "DONE", "INFO"]
from numba import cuda
SIM = os.environ.get("NUMBA_ENABLE_CUDASIM") == "1"
gpu = {k: cuda.to_device(getattr(env, k).numpy().copy()) for k in names}
T = tuple(t.numpy() for t in env.T_t)
Tg = tuple(cuda.to_device(t) for t in T)
step_g, _ = backend.compile_backend("cuda")
rng = torch.Generator().manual_seed(7)
worst = 0.0
for s in range(STEPS):
    act = torch.rand(N, 16, generator=rng) * 2 - 1
    R = torch.rand(N, core.KRND, generator=rng, dtype=torch.float64)
    env.ACT.copy_(act.double()); env.R.copy_(R)
    step_c, _ = backend.compile_backend("cpu")
    step_c(T, *[getattr(env, k).numpy() for k in names[:]][0:1], *[getattr(env, k).numpy() for k in names[1:]])
    gpu["ACT"].copy_to_device(act.double().numpy()); gpu["R"].copy_to_device(R.numpy())
    step_g[1, N](Tg, *[gpu[k] for k in names])
    cuda.synchronize()
    for k in ("P", "O", "OBS", "REW", "DONE", "F"):
        d = np.nanmax(np.abs(getattr(env, k).numpy() - gpu[k].copy_to_host()))
        worst = max(worst, d)
print("max |cpu - gpu| over", STEPS, "steps:", worst)
assert worst < (1e-9 if SIM else 1e-4), "backends disagree"
print("ok")
