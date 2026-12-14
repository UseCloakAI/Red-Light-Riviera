"""LGE: Pulse Instinct 2 — compiles core.py for the CPU (numba, all cores) or an NVIDIA GPU (numba.cuda,
one thread per body) and wraps it as a batched environment that speaks torch tensors.

    env = Env(n=8192, sex="male", device="cuda")      # or device="cpu"
    obs, priv = env.reset()
    obs, priv, rew, done, timeout, obs_last, priv_last, info = env.step(actions)

Precision: "f64" (default; P100 runs fp64 at half speed, and the CPU and GPU paths stay identical, which
tests/equivalence.py checks) or "f32" (for T4-class GPUs, whose fp64 runs at 1/32 speed: core.py is rebuilt
with every float literal as float32 so no math falls back to float64; tests/precision.py checks it). Observations
come out as float32 for the networks either way.
"""
import ast
import inspect
import os
import sys
import types
import math
import numpy as np
import torch

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import sim      # noqa: E402
import core     # noqa: E402
import motion   # noqa: E402

PREC = "f64"        # default precision for new Envs (train.py sets it from --prec)

CLIP_WEIGHT = dict(idle=0.30, walk=0.35, run=0.20, agree=0.075, headShake=0.075)


# ---------------- bodies ----------------
def body_bank(sex, n=32, seed=0):
    """Bodies the game makes (human.js params): male height 0.45..0.81, female 0.22..0.58 (sim.stand_pose h)."""
    rng = np.random.default_rng(seed + (0 if sex == "male" else 1))
    male = 1.0 if sex == "male" else 0.0
    lo = 0.45 if sex == "male" else 0.22
    out = dict(st=[], mn=[], th=[], ar=[], rad=[], len=[], hip0=[], hgt=[])
    for i in range(n):
        h = lo + 0.36 * (i + rng.random()) / n
        mus = 0.3 + 0.5 * rng.random(); wt = 0.25 + 0.5 * rng.random()
        P0 = sim.stand_pose(h, male, mus, wt)
        st, mn, th, ar = sim.rest_lengths(P0)
        out["st"].append(st); out["mn"].append(mn); out["th"].append(th); out["ar"].append(ar)
        out["rad"].append(sim.foot_radii(P0)); out["len"].append(motion.seg_lengths(P0))
        out["hip0"].append(P0[0, 1]); out["hgt"].append(1.57 + 0.39 * h)
    return {k: np.array(v, np.float64) for k, v in out.items()}


def load_bank(cache=None):
    if cache and os.path.exists(cache):
        z = np.load(cache, allow_pickle=False)
        return {k: z[k] for k in z.files}
    pk = motion.pack(motion.build_bank())
    pk["names"] = np.array(pk["names"])
    if cache:
        np.savez(cache, **pk)
    return pk


def tables(bank, bodies):
    names = [str(n) for n in bank["names"]]
    w = np.array([CLIP_WEIGHT.get(n, 0.0) for n in names]); w = np.cumsum(w / w.sum())
    return (bank["dirs"], bank["act"], bank["hipsY"], bank["start"], bank["frames"], bank["fps"], bank["speed"], w,
            bodies["st"], bodies["mn"], bodies["th"], bodies["ar"], bodies["rad"], bodies["len"], bodies["hip0"],
            bodies["hgt"])


# ---------------- compile ----------------
def _namespace(prec="f64"):
    if prec == "f64":
        g = dict(core.__dict__)
    else:
        g = _core_f32()
    fd = np.float64 if prec == "f64" else np.float32
    g.update(ST=sim.ST, MN=sim.MN, ZN=sim.ZN, MU_I=sim.MU_I, MU_F=sim.MU_F.astype(fd), MU_R=sim.MU_R.astype(fd),
             SEG=np.array(motion.SEG_I, np.int64), IMv_BASE=sim.IM.astype(fd))
    return g


class _F32(ast.NodeTransformer):
    """core.py with every float literal and float() cast wrapped in FT(), so float32 arrays stay float32.
    Integer literals that meet a float (2 * x) are written as floats in core.py itself (2.0 * x)."""
    def visit_Constant(self, n):
        if isinstance(n.value, float):
            return ast.copy_location(ast.Call(ast.Name("FT", ast.Load()), [n], []), n)
        return n

    def visit_Call(self, n):
        self.generic_visit(n)
        if isinstance(n.func, ast.Name) and n.func.id == "float":
            n.func = ast.copy_location(ast.Name("FT", ast.Load()), n.func)
        return n


def _core_f32():
    tree = ast.fix_missing_locations(_F32().visit(ast.parse(inspect.getsource(core))))
    sim_mode = os.environ.get("NUMBA_ENABLE_CUDASIM") == "1"
    if sim_mode:
        ft = np.float32
    else:
        import numba
        ft = numba.float32
    g = {"__name__": "core_f32", "FT": ft}
    exec(compile(tree, core.__file__, "exec"), g)
    for k, v in list(g.items()):        # module-level float constants (H, DT, MU_S, ...) -> float32 scalars
        if isinstance(v, float):
            g[k] = np.float32(v)
    return g


def _rebind(g, fn):
    return types.FunctionType(fn.__code__, g, fn.__name__, fn.__defaults__, fn.__closure__)


def _step_loop(T, ACT, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, AP, REF, Iv, F, G, R,
               OBS, OBS_LAST, PRIV, PRIV_LAST, REW, DONE, INFO):
    for e in prange(P.shape[0]):
        env_step(T, e, ACT, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, AP, REF, Iv, F, G, R,  # noqa
                 OBS, OBS_LAST, PRIV, PRIV_LAST, REW, DONE, INFO)


def _reset_loop(T, MASK, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, REF, Iv, F, G, R, OBS, PRIV):
    for e in prange(P.shape[0]):
        if MASK[e]:
            env_reset(T, e, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, REF, Iv, F, G, R, OBS, PRIV)  # noqa


def _step_kernel(T, ACT, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, AP, REF, Iv, F, G, R,
                 OBS, OBS_LAST, PRIV, PRIV_LAST, REW, DONE, INFO):
    e = cuda.grid(1)  # noqa
    if e < P.shape[0]:
        env_step(T, e, ACT, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, AP, REF, Iv, F, G, R,  # noqa
                 OBS, OBS_LAST, PRIV, PRIV_LAST, REW, DONE, INFO)


def _reset_kernel(T, MASK, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, REF, Iv, F, G, R, OBS, PRIV):
    e = cuda.grid(1)  # noqa
    if e < P.shape[0] and MASK[e]:
        env_reset(T, e, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, REF, Iv, F, G, R, OBS, PRIV)  # noqa


_CACHE = {}


def compile_backend(target, prec="f64"):
    if (target, prec) in _CACHE:
        return _CACHE[(target, prec)]
    g = _namespace(prec)
    if target == "cpu":
        from numba import njit, prange
        g["prange"] = prange
        for name in core.ORDER:
            g[name] = njit(cache=False, error_model="numpy")(_rebind(g, g[name]))
        step = njit(parallel=True, error_model="numpy")(_rebind(g, _step_loop))
        reset = njit(parallel=True, error_model="numpy")(_rebind(g, _reset_loop))
    else:
        from numba import cuda
        g["cuda"] = cuda
        for name in core.ORDER:
            g[name] = cuda.jit(device=True)(_rebind(g, g[name]))
        step = cuda.jit(_rebind(g, _step_kernel))
        reset = cuda.jit(_rebind(g, _reset_kernel))
    _CACHE[(target, prec)] = (step, reset)
    return step, reset


# ---------------- the environment ----------------
class Env:
    NOBS = core.NOBS
    NPRIV = core.NPRIV
    NA = core.NA

    def __init__(self, n, sex="male", device="cpu", bank=None, bodies=None, seed=0, hit=1.0, inj=0.3, run=1.0,
                 dr=1.0, track=1.0, prec=None):
        prec = prec or PREC
        self.n = n; self.sex = sex; self.prec = prec
        self.fdt = torch.float64 if prec == "f64" else torch.float32
        self.device = torch.device(device)
        self.cuda = self.device.type == "cuda"
        self.gen = torch.Generator(device=self.device); self.gen.manual_seed(seed)
        bank = bank if bank is not None else load_bank()
        bodies = bodies if bodies is not None else body_bank(sex)
        dev = self.device
        f64 = dict(dtype=self.fdt, device=dev)
        T = tables(bank, bodies)
        npf = np.float64 if prec == "f64" else np.float32
        self.T_t = tuple(torch.as_tensor(np.ascontiguousarray(a.astype(npf) if a.dtype.kind == "f" else a), device=dev)
                         for a in T)
        nst = sim.ST.shape[0]; nmn = sim.MN.shape[0]
        z = lambda *s: torch.zeros(*s, **f64)
        self.P = z(n, 19, 3); self.O = z(n, 19, 3); self.PEN = z(n, 19); self.IMa = z(n, 19); self.RADa = z(n, 19)
        self.STL = z(n, nst); self.MNL = z(n, nmn); self.LENS = z(n, core.NS); self.STR = z(n, core.NG)
        self.INJ = z(n, core.NG); self.PREV = z(n, core.NA); self.AP = z(n, core.NA); self.REF = z(n, 3, 19, 3)
        self.Iv = torch.zeros(n, core.NIV, dtype=torch.int64, device=dev); self.F = z(n, core.NF)
        self.G = torch.tensor([hit, inj, run, dr, track, 0.0], **f64)
        self.R = z(n, core.KRND); self.OBS = z(n, core.NOBS); self.OBS_LAST = z(n, core.NOBS); self.PRIV = z(n, core.NPRIV); self.PRIV_LAST = z(n, core.NPRIV)
        self.REW = z(n); self.DONE = z(n); self.INFO = z(n, 8)
        self.ACT = z(n, core.NA)
        self.MASK = torch.ones(n, dtype=torch.uint8, device=dev)
        self._step, self._reset = compile_backend("cuda" if self.cuda else "cpu", prec)
        self.steps = 0

    # numba wants numpy (cpu) or __cuda_array_interface__ (gpu); torch tensors give both without copies
    def _v(self, t):
        if self.cuda:
            from numba import cuda
            return cuda.as_cuda_array(t)
        return t.numpy()

    def _args(self, names):
        return [self._v(getattr(self, k)) for k in names]

    def _launch(self, fn, args):
        if self.cuda:
            tb = 128
            fn[(self.n + tb - 1) // tb, tb](*args)
        else:
            fn(*args)

    def set(self, hit=None, inj=None, run=None, dr=None, track=None):
        for k, v in ((0, hit), (1, inj), (2, run), (3, dr), (4, track)):
            if v is not None:
                self.G[k] = v

    def reset(self, mask=None):
        torch.rand(self.R.shape, generator=self.gen, out=self.R, dtype=self.fdt)
        if mask is None:
            self.MASK.fill_(1)
        else:
            self.MASK.copy_(mask.to(torch.uint8))
        T = tuple(self._v(t) for t in self.T_t)
        args = [T, self._v(self.MASK)] + self._args(["P", "O", "PEN", "IMa", "RADa", "STL", "MNL", "LENS", "STR",
                                                     "INJ", "PREV", "REF", "Iv", "F", "G", "R", "OBS", "PRIV"])
        self._launch(self._reset, args)
        # stagger episode clocks so resets don't come in waves
        if mask is None:
            self.F[:, core.F_T] = torch.floor(torch.rand(self.n, generator=self.gen, device=self.device,
                                                         dtype=self.fdt) * core.EP_LEN * 0.9)
        return self.OBS.float(), self.PRIV.float()

    def step(self, act):
        self.ACT.copy_(act.to(self.fdt))
        torch.rand(self.R.shape, generator=self.gen, out=self.R, dtype=self.fdt)
        T = tuple(self._v(t) for t in self.T_t)
        args = [T] + self._args(["ACT", "P", "O", "PEN", "IMa", "RADa", "STL", "MNL", "LENS", "STR", "INJ", "PREV",
                                 "AP", "REF", "Iv", "F", "G", "R", "OBS", "OBS_LAST", "PRIV", "PRIV_LAST", "REW", "DONE", "INFO"])
        self._launch(self._step, args)
        self.steps += 1
        bad = ~torch.isfinite(self.OBS).all(1)
        if bad.any():          # never hand NaNs to the networks: reset those bodies and drop their reward
            self.REW[bad] = 0.0; self.DONE[bad] = 1.0; self.INFO[bad, 1] = 0.0
            self.reset(bad)
        return (self.OBS.float(), self.PRIV.float(), self.REW.float(), self.DONE.bool(), self.INFO[:, 1].bool(),
                self.OBS_LAST.float(), self.PRIV_LAST.float(), self.INFO.float())
