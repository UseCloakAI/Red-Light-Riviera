"""LGE: Pulse Instinct 2 — the game's animation clips as targets for the ragdoll.

Reads lowtide/assets/human/motion.json (the Mixamo clips every NPC and the player play:
idle, walk, run, agree, headShake) and turns each frame into what the 19-point ragdoll
(rig.js / sim.py) should look like:

  dirs[f, s]   unit direction of each of the 18 body segments (SEGS), character facing +z
  hipsY[f]     hips height change, as a share of the standing hips height
  act[f]       the 16 muscle targets (sim.py MUSCLES, action space -1..1) that hold that pose

Directions, not positions: any body (tall, short, male, female) is rebuilt from them with its
own segment lengths (pose()). The same bank is exported for the game (export_bank) so the
runtime (lowtide/lge/pulse/instinct.js) builds exactly the same targets.
"""
import json, math, os
import numpy as np
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import sim
from sim import I, NP, NA, MUSCLES

HERE = os.path.dirname(os.path.abspath(__file__))
MOTION = os.path.join(HERE, "..", "..", "..", "lowtide", "assets", "human", "motion.json")

# ragdoll point <- Mixamo bone (top: 38% of the way from Head to HeadTop_End, where rig.js puts it)
SRC = dict(hips="Hips", spine="Spine", chest="Spine2", neck="Neck",
           shL="LeftArm", elL="LeftForeArm", haL="LeftHand", shR="RightArm", elR="RightForeArm", haR="RightHand",
           thL="LeftUpLeg", knL="LeftLeg", anL="LeftFoot", toL="LeftToeBase",
           thR="RightUpLeg", knR="RightLeg", anR="RightFoot", toR="RightToeBase")
# the body as a tree: (parent point, child point). Order matters: parents first.
SEGS = [("hips", "spine"), ("spine", "chest"), ("chest", "neck"), ("neck", "top"),
        ("chest", "shL"), ("shL", "elL"), ("elL", "haL"), ("chest", "shR"), ("shR", "elR"), ("elR", "haR"),
        ("hips", "thL"), ("thL", "knL"), ("knL", "anL"), ("anL", "toL"),
        ("hips", "thR"), ("thR", "knR"), ("knR", "anR"), ("anR", "toR")]
NS = len(SEGS)
SEG_I = np.array([[I[a], I[b]] for a, b in SEGS], np.int64)
# clips the bodies learn, with the speed (m/s) each plays at with timeScale 1 (player.js: walk 1.45, run 4.8)
CLIPS = {"idle": 0.0, "walk": 1.45, "run": 4.8, "agree": 0.0, "headShake": 0.0}


def qrot(q, v):
    """Rotate v (..., 3) by quaternion q (..., 4) in three.js order (x, y, z, w)."""
    x, y, z, w = q[..., 0:1], q[..., 1:2], q[..., 2:3], q[..., 3:4]
    u = np.concatenate([x, y, z], -1)
    t = 2.0 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def clip_points(mo, clip):
    """World positions of the 19 ragdoll points for every frame of a clip (Xbot proportions, in place)."""
    bones = mo["bones"]; bi = {b: i for i, b in enumerate(bones)}
    rest = np.array(mo["rest"], float)
    F = clip["frames"]
    Q = np.array(clip["q"], float).reshape(len(bones), F, 4).transpose(1, 0, 2)   # [F, bone, 4] world rotations
    parent = {}
    chain = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "HeadTop_End"]
    for a, b in zip(chain, chain[1:]): parent[b] = a
    for s in ("Left", "Right"):
        for a, b in [("Spine2", s + "Shoulder"), (s + "Shoulder", s + "Arm"), (s + "Arm", s + "ForeArm"), (s + "ForeArm", s + "Hand"),
                     ("Hips", s + "UpLeg"), (s + "UpLeg", s + "Leg"), (s + "Leg", s + "Foot"), (s + "Foot", s + "ToeBase")]:
            parent[b] = a
    pos = {}
    hy = np.array(clip.get("hipsY", [0] * F), float)

    def get(b):
        if b in pos: return pos[b]
        if b == "Hips":
            p = np.tile(rest[bi["Hips"]], (F, 1)); p[:, 1] += hy
        else:
            pa = parent[b]
            p = get(pa) + qrot(Q[:, bi[pa]], np.tile(rest[bi[b]] - rest[bi[pa]], (F, 1)))
        pos[b] = p
        return p
    out = np.zeros((F, NP, 3))
    for n, b in SRC.items(): out[:, I[n]] = get(b)
    head, top = get("Head"), get("HeadTop_End")
    out[:, I["top"]] = head + 0.38 * (top - head)
    return out


def dirs_of(P):
    """[F, 19, 3] points -> [F, 18, 3] unit segment directions."""
    d = P[:, SEG_I[:, 1]] - P[:, SEG_I[:, 0]]
    return d / np.maximum(1e-9, np.linalg.norm(d, axis=-1, keepdims=True))


def seg_lengths(P0):
    return np.linalg.norm(P0[SEG_I[:, 1]] - P0[SEG_I[:, 0]], axis=-1)


def pose(dirs, lens, hips):
    """Rebuild 19 points from 18 segment directions [..., 18, 3], lengths [18] and hips position [..., 3]."""
    out = np.zeros(dirs.shape[:-2] + (NP, 3))
    out[..., 0, :] = hips
    for s, (a, b) in enumerate(SEG_I):
        out[..., b, :] = out[..., a, :] + dirs[..., s, :] * lens[s]
    return out


# ---------------- muscle targets that hold a pose (inverse of sim._muscles' target map) ----------------
def _frame(P, a0, a1, b0, b1):
    r = P[b1] - P[b0]; r = r / np.linalg.norm(r)
    u = P[a1] - P[a0]; u = u / np.linalg.norm(u)
    f = np.cross(u, r); f /= np.linalg.norm(f)
    return r, u, f


def _ball(t1, t2, R, side):
    dr, du, df = R
    sg = 1.0
    if side == 0: t1 = -t1
    else: sg = float(side)
    c1, s1 = np.cos(t1), np.sin(t1)
    u1 = du * c1 + df * s1; f1 = df * c1 - du * s1
    c2, s2 = np.cos(t2), np.sin(t2)
    return np.stack([dr * c2 - sg * u1 * s2, u1 * c2 + sg * dr * s2, f1 * np.ones_like(c2)], -1)


def _x(t, lo, hi):
    return np.clip(t / hi if t > 0 else -t / lo, -1, 1) if abs(lo) > 1e-9 or t > 0 else 0.0


def pose_act(P):
    """The 16 actions (-1..1) whose joint targets are this pose."""
    fr = [_frame(P, I["hips"], I["spine"], I["thL"], I["thR"]), _frame(P, I["spine"], I["neck"], I["shL"], I["shR"])]
    a = []
    g1 = np.linspace(-1, 1, 81)
    for mi, m in enumerate(MUSCLES):
        kind, j, c, an, frm, side = m[1], P[I[m[2]]], P[I[m[3]]], P[I[m[4]]], m[5], m[6]
        lo1, hi1, lo2, hi2 = m[7], m[8], m[9], m[10]
        if kind == 0:
            r, u, f = fr[frm]
            d = (c - j) / np.linalg.norm(c - j); tgt = np.array([d @ r, d @ u, d @ f])
            # coarse grid over the action square, then a local refine
            X1, X2 = np.meshgrid(g1, g1, indexing="ij")
            T1 = np.where(X1 > 0, X1 * hi1, -X1 * lo1); T2 = np.where(X2 > 0, X2 * hi2, -X2 * lo2)
            err = ((_ball(T1, T2, sim.MU_R[mi], side) - tgt) ** 2).sum(-1)
            k = np.unravel_index(np.argmin(err), err.shape); x1, x2 = g1[k[0]], g1[k[1]]
            step = 0.025
            for _ in range(24):
                best = None
                for dx1 in (-step, 0, step):
                    for dx2 in (-step, 0, step):
                        y1, y2 = np.clip(x1 + dx1, -1, 1), np.clip(x2 + dx2, -1, 1)
                        t1 = y1 * hi1 if y1 > 0 else -y1 * lo1; t2 = y2 * hi2 if y2 > 0 else -y2 * lo2
                        e = ((_ball(np.array(t1), np.array(t2), sim.MU_R[mi], side) - tgt) ** 2).sum()
                        if best is None or e < best[0]: best = (e, y1, y2)
                x1, x2 = best[1], best[2]; step *= 0.7
            a += [x1, x2]
        else:
            v1 = j - an; v2 = c - j
            beta = math.acos(np.clip(v1 @ v2 / np.linalg.norm(v1) / np.linalg.norm(v2), -1, 1))
            br = sim.MU_R[mi, 0]
            x = (beta - br) / (hi1 - br) if beta > br else (beta - br) / (br - lo1)
            a.append(float(np.clip(x, -1, 1)))
    return np.array(a)


def build_bank(path=MOTION):
    mo = json.load(open(path))
    P0 = sim.stand_pose()
    lens = seg_lengths(P0)
    hip0 = mo.get("hipRest", 1.04)
    bank = {}
    for clip in mo["clips"]:
        if clip["name"] not in CLIPS: continue
        Pc = clip_points(mo, clip)
        D = dirs_of(Pc)
        hy = np.array(clip.get("hipsY", [0] * clip["frames"]), float) / hip0
        acts = np.zeros((clip["frames"], NA))
        for f in range(clip["frames"]):
            Pb = pose(D[f], lens, np.array([0, P0[0, 1] * (1 + hy[f]), 0]))
            acts[f] = pose_act(Pb)
        bank[clip["name"]] = dict(fps=clip["fps"], frames=clip["frames"], speed=CLIPS[clip["name"]],
                                  dirs=D.astype(np.float32), hipsY=hy.astype(np.float32), act=acts.astype(np.float32))
    return bank


def pack(bank):
    """Bank -> flat arrays for the sim: clip c frames live at [start[c], start[c] + frames[c])."""
    names = [n for n in CLIPS if n in bank]
    start, frames, fps, speed = [], [], [], []
    D, Y, A = [], [], []
    s = 0
    for n in names:
        b = bank[n]; start.append(s); frames.append(b["frames"]); fps.append(b["fps"]); speed.append(b["speed"])
        D.append(b["dirs"]); Y.append(b["hipsY"]); A.append(b["act"]); s += b["frames"]
    return dict(names=names, start=np.array(start, np.int64), frames=np.array(frames, np.int64),
                fps=np.array(fps, np.float64), speed=np.array(speed, np.float64),
                dirs=np.concatenate(D).astype(np.float64), hipsY=np.concatenate(Y).astype(np.float64),
                act=np.concatenate(A).astype(np.float64))


def export_bank(bank, out):
    """The same targets for the game: lowtide/lge/pulse/instinct-motion.json."""
    doc = dict(engine="LGE: Pulse Instinct", kind="motion", segs=[[a, b] for a, b in SEGS], clips={})
    for n, b in bank.items():
        doc["clips"][n] = dict(fps=b["fps"], frames=b["frames"], speed=b["speed"],
                               dirs=[round(float(v), 4) for v in b["dirs"].reshape(-1)],
                               hipsY=[round(float(v), 4) for v in b["hipsY"]],
                               act=[round(float(v), 4) for v in b["act"].reshape(-1)])
    json.dump(doc, open(out, "w"), separators=(",", ":"))


if __name__ == "__main__":
    import time
    t = time.time(); bank = build_bank()
    for n, b in bank.items():
        print(n, b["frames"], "frames, act range", b["act"].min().round(2), b["act"].max().round(2))
    print("built in", round(time.time() - t, 1), "s")
    if len(sys.argv) > 1: export_bank(bank, sys.argv[1]); print("wrote", sys.argv[1])
