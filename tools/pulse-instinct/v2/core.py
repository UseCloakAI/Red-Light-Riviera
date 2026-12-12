"""LGE: Pulse Instinct 2 — the per-body simulation and task, written once for two backends.

Every function here is plain Python on scalars and array indexing, with no numpy calls,
so backend.py can compile the same code with numba for the CPU (one prange loop over
bodies) or for an NVIDIA GPU (one CUDA thread per body; thousands of bodies at once on
Kaggle's free T4 / P100). Random numbers come in from outside (RND, filled by torch or
numpy each step), so both backends behave the same.

Physics = sim.py (the game's rig.js ragdoll + the Pulse Instinct muscles), line for line,
with per-body masses, friction and solver passes randomized so the brain doesn't overfit.

Task (one body, one 30 Hz decision):
  * the body plays a clip from the game (idle, walk, run, agree, headShake): it is shown where
    every point should be now and a few frames ahead, rebuilt on its own proportions
  * walk/run move it along a heading at a speed (the clip's timeScale follows the speed, as
    player.js does), turning now and then; clips change with the game's crossfade
  * hits land (the game's impulse model: bullets, punches, shoves, blasts), some injure a limb;
    after a hit it may leave the clip to keep its feet (REC = recovery, 1 -> 0 over ~1.6 s),
    then has to get back into the clip
  * the action is a residual on top of the clip's own muscle targets (motion.py pose_act),
    smoothed like the game does, so a small network can follow any clip
The episode ends when the torso touches the ground or the hips sink (in game: LGE: Pulse Reflex
takes the fall), or when it has drifted out of the clip for too long without being hit.
"""
import math

# ---- injected by backend.py before compiling (constants) ----
# T = (BK_DIRS, BK_ACT, BK_HY, BK_START, BK_FRAMES, BK_FPS, BK_SPEED, CLIP_P,
#      BP_ST, BP_MN, BP_TH, BP_AR, BP_RAD, BP_LEN, BP_HIP0, BP_HGT) is passed in (too big for constant memory)
# ST, MN (int [n,2]), ZN (int [8,4]), MU_I (int [10,7]), MU_F ([10,7]), MU_R ([10,3]), SEG ([18,2] int)
# BK_DIRS ([frames,18,3]), BK_ACT ([frames,16]), BK_HY ([frames]), BK_START, BK_FRAMES (int [clips]),
# BK_FPS, BK_SPEED ([clips]), CLIP_P ([clips] pick probabilities, cumulative)

H = 1.0 / 90.0
SUB = 3
DT = SUB * H
NP = 19
NA = 16
NG = 6
NS = 18
MU_S = 0.76
MU_K = 0.52
SMOOTH = 0.5
EP_LEN = 600                       # 20 s at 30 Hz
NOBS = 281
NPRIV = 6
KRND = 80                          # random numbers per body per step

# per-body float state F[e, *]
F_THIGH, F_ARM, F_HIP0, F_HGT, F_PAIN, F_BLOOD, F_HIT, F_REC, F_PH, F_RATE, F_PH2, F_RATE2, F_BLEND, F_SPEED, \
    F_YAW, F_YAWR, F_CMD, F_ERRT, F_FRIC, F_MSC, F_EFF, F_T, F_DCLIP = range(23)
NF = 23
# per-body int state Iv[e, *]
I_CLIP, I_CLIP2, I_NI, I_BODY = range(4)
NIV = 4
# global params G[*]
G_HIT, G_INJ, G_RUN, G_DR, G_TRACK, G_PUSH = range(6)
NG_PARAM = 6

# observation layout
O_POS, O_VEL, O_UP, O_CONT, O_STR, O_PREV, O_REF1, O_REF4, O_HIP, O_VT, O_YAW, O_YAWR, O_RACT, O_REC, O_BODY = \
    0, 57, 114, 120, 124, 132, 148, 202, 256, 257, 259, 261, 262, 278, 279

TORSO = (0, 1, 2, 3, 4, 5, 8)
FEET = (13, 14, 17, 18)
EE = (7, 10, 13, 14, 17, 18)       # hands, ankles, toes
ZONE_GROUP = (1, 1, 0, 0, 2, 3, 4, 5)


# ---------------- small math ----------------
def norm3(x, y, z, fx, fy, fz):
    l = math.sqrt(x * x + y * y + z * z)
    if l < 1e-3:
        return fx, fy, fz
    return x / l, y / l, z / l


def rnd(R, e, k):
    return R[e, k]


def rnorm(R, e, k):
    # Box-Muller on two of the body's uniforms
    u1 = max(1e-7, R[e, k]); u2 = R[e, k + 1]
    return math.sqrt(-2.0 * math.log(u1)) * math.cos(6.283185307 * u2)


# ---------------- physics (sim.py / rig.js) ----------------
def fix(P, IMv, a, b, L, minonly):
    dx = P[b, 0] - P[a, 0]; dy = P[b, 1] - P[a, 1]; dz = P[b, 2] - P[a, 2]
    d = math.sqrt(dx * dx + dy * dy + dz * dz)
    if d == 0.0:
        d = 1e-6
    if minonly and d >= L:
        return
    wa = IMv[a]; wb = IMv[b]; k = (d - L) / d / (wa + wb)
    P[a, 0] += dx * k * wa; P[a, 1] += dy * k * wa; P[a, 2] += dz * k * wa
    P[b, 0] -= dx * k * wb; P[b, 1] -= dy * k * wb; P[b, 2] -= dz * k * wb


def frame(P, a0, a1, b0, b1):
    rx, ry, rz = norm3(P[b1, 0] - P[b0, 0], P[b1, 1] - P[b0, 1], P[b1, 2] - P[b0, 2], 1.0, 0.0, 0.0)
    ux, uy, uz = norm3(P[a1, 0] - P[a0, 0], P[a1, 1] - P[a0, 1], P[a1, 2] - P[a0, 2], 0.0, 1.0, 0.0)
    fx = uy * rz - uz * ry; fy = uz * rx - ux * rz; fz = ux * ry - uy * rx
    fx, fy, fz = norm3(fx, fy, fz, 0.0, 0.0, 1.0)
    return rx, ry, rz, ux, uy, uz, fx, fy, fz


def hinge(P, a, m, b, sign, fx, fy, fz):
    lx = P[b, 0] - P[a, 0]; ly = P[b, 1] - P[a, 1]; lz = P[b, 2] - P[a, 2]
    L2 = lx * lx + ly * ly + lz * lz
    if L2 == 0.0:
        L2 = 1e-6
    t = ((P[m, 0] - P[a, 0]) * lx + (P[m, 1] - P[a, 1]) * ly + (P[m, 2] - P[a, 2]) * lz) / L2
    ox = P[m, 0] - (P[a, 0] + lx * t); oy = P[m, 1] - (P[a, 1] + ly * t); oz = P[m, 2] - (P[a, 2] + lz * t)
    fd = (ox * fx + oy * fy + oz * fz) * sign
    if fd < 0:
        k = -fd * 0.65
        P[m, 0] += fx * k * sign; P[m, 1] += fy * k * sign; P[m, 2] += fz * k * sign
        q = -k * sign * 0.2
        P[a, 0] += fx * q; P[a, 1] += fy * q; P[a, 2] += fz * q
        P[b, 0] += fx * q; P[b, 1] += fy * q; P[b, 2] += fz * q


def joints(P, thigh, arm):
    rx, ry, rz = norm3(P[15, 0] - P[11, 0], P[15, 1] - P[11, 1], P[15, 2] - P[11, 2], 1.0, 0.0, 0.0)
    ux, uy, uz = norm3(P[2, 0] - P[0, 0], P[2, 1] - P[0, 1], P[2, 2] - P[0, 2], 0.0, 1.0, 0.0)
    fx = uy * rz - uz * ry; fy = uz * rx - ux * rz; fz = ux * ry - uy * rx
    fx, fy, fz = norm3(fx, fy, fz, 0.0, 0.0, 1.0)
    hinge(P, 11, 12, 13, 1.0, fx, fy, fz); hinge(P, 15, 16, 17, 1.0, fx, fy, fz)
    hinge(P, 5, 6, 7, -1.0, fx, fy, fz); hinge(P, 8, 9, 10, -1.0, fx, fy, fz)
    for q in range(2):
        th = 11 if q == 0 else 15; kn = th + 1
        back = (P[kn, 0] - P[th, 0]) * fx + (P[kn, 1] - P[th, 1]) * fy + (P[kn, 2] - P[th, 2]) * fz
        if back < -0.42 * thigh:
            k = (-0.42 * thigh - back) * 0.55
            P[kn, 0] += fx * k; P[kn, 1] += fy * k; P[kn, 2] += fz * k
    for q in range(2):
        sh = 5 if q == 0 else 8; el = sh + 1
        back = (P[el, 0] - P[sh, 0]) * fx + (P[el, 1] - P[sh, 1]) * fy + (P[el, 2] - P[sh, 2]) * fz
        if back < -0.58 * arm:
            k = (-0.58 * arm - back) * 0.45
            P[el, 0] += fx * k; P[el, 1] += fy * k; P[el, 2] += fz * k
    sp = (P[1, 0] - P[0, 0]) * fx + (P[1, 1] - P[0, 1]) * fy + (P[1, 2] - P[0, 2]) * fz
    if sp < -0.14:
        k = (-0.14 - sp) * 0.4
        P[1, 0] += fx * k; P[1, 1] += fy * k; P[1, 2] += fz * k


def muscles(P, O, IMv, act, strength, ni, F, e, mode):
    """sim._muscles with per-body masses and solver passes (instinct.js solve() scales the same way)."""
    pr0, pr1, pr2, pr3, pr4, pr5, pr6, pr7, pr8 = frame(P, 0, 1, 11, 15)
    rb0, rb1, rb2, rb3, rb4, rb5, rb6, rb7, rb8 = frame(P, 1, 3, 5, 8)
    k = 0
    eff = 0.0
    for mi in range(10):
        kind = MU_I[mi, 0]; j = MU_I[mi, 1]; c = MU_I[mi, 2]; a = MU_I[mi, 3]; fr = MU_I[mi, 4]; side = MU_I[mi, 5]; g = MU_I[mi, 6]
        lo1 = MU_F[mi, 0]; hi1 = MU_F[mi, 1]; lo2 = MU_F[mi, 2]; hi2 = MU_F[mi, 3]; kp = MU_F[mi, 4]; kd = MU_F[mi, 5]
        fmax = MU_F[mi, 6] * strength[g]
        x1 = min(1.0, max(-1.0, act[k]))
        if kind == 0:
            x2 = min(1.0, max(-1.0, act[k + 1]))
            k += 2
            t1 = x1 * hi1 if x1 > 0 else -x1 * lo1
            t2 = x2 * hi2 if x2 > 0 else -x2 * lo2
            if fr == 0:
                rx = pr0; ry = pr1; rz = pr2; ux = pr3; uy = pr4; uz = pr5; fx = pr6; fy = pr7; fz = pr8
            else:
                rx = rb0; ry = rb1; rz = rb2; ux = rb3; uy = rb4; uz = rb5; fx = rb6; fy = rb7; fz = rb8
            dr = MU_R[mi, 0]; du = MU_R[mi, 1]; df = MU_R[mi, 2]
            sg = 1.0
            if side == 0:
                t1 = -t1
            else:
                sg = float(side)
            c1 = math.cos(t1); s1 = math.sin(t1)
            u1 = du * c1 + df * s1; f1 = df * c1 - du * s1
            c2 = math.cos(t2); s2 = math.sin(t2)
            r2 = dr * c2 - sg * u1 * s2; u2 = u1 * c2 + sg * dr * s2
            dx = rx * r2 + ux * u2 + fx * f1; dy = ry * r2 + uy * u2 + fy * f1; dz = rz * r2 + uz * u2 + fz * f1
            L = math.sqrt((P[c, 0] - P[j, 0]) ** 2 + (P[c, 1] - P[j, 1]) ** 2 + (P[c, 2] - P[j, 2]) ** 2)
            ex = P[j, 0] + dx * L - P[c, 0]; ey = P[j, 1] + dy * L - P[c, 1]; ez = P[j, 2] + dz * L - P[c, 2]
            vx = (P[c, 0] - O[c, 0]) - (P[j, 0] - O[j, 0]); vy = (P[c, 1] - O[c, 1]) - (P[j, 1] - O[j, 1]); vz = (P[c, 2] - O[c, 2]) - (P[j, 2] - O[j, 2])
        else:
            k += 1
            br = MU_R[mi, 0]
            beta = br + x1 * (hi1 - br) if x1 > 0 else br + x1 * (br - lo1)
            u = math.sqrt((P[j, 0] - P[a, 0]) ** 2 + (P[j, 1] - P[a, 1]) ** 2 + (P[j, 2] - P[a, 2]) ** 2)
            w = math.sqrt((P[c, 0] - P[j, 0]) ** 2 + (P[c, 1] - P[j, 1]) ** 2 + (P[c, 2] - P[j, 2]) ** 2)
            Lt = math.sqrt(max(1e-6, u * u + w * w + 2.0 * u * w * math.cos(beta)))
            nx = P[c, 0] - P[a, 0]; ny = P[c, 1] - P[a, 1]; nz = P[c, 2] - P[a, 2]
            d = math.sqrt(nx * nx + ny * ny + nz * nz)
            if d < 1e-4:
                d = 1e-4
            nx /= d; ny /= d; nz /= d
            el = Lt - d
            ex = nx * el; ey = ny * el; ez = nz * el
            vr = ((P[c, 0] - O[c, 0]) - (P[a, 0] - O[a, 0])) * nx + ((P[c, 1] - O[c, 1]) - (P[a, 1] - O[a, 1])) * ny + ((P[c, 2] - O[c, 2]) - (P[a, 2] - O[a, 2])) * nz
            vx = nx * vr; vy = ny * vr; vz = nz * vr
        wc = IMv[c]; wa = IMv[a]; wt = wc + wa
        if mode == 0:
            dvx = -kd * vx; dvy = -kd * vy; dvz = -kd * vz
            O[c, 0] -= dvx * wc / wt; O[c, 1] -= dvy * wc / wt; O[c, 2] -= dvz * wc / wt
            O[a, 0] += dvx * wa / wt; O[a, 1] += dvy * wa / wt; O[a, 2] += dvz * wa / wt
            continue
        al = 1.0 - (1.0 - kp) ** (1.0 / float(ni))
        Dx = ex * al; Dy = ey * al; Dz = ez * al
        Dm = math.sqrt(Dx * Dx + Dy * Dy + Dz * Dz)
        cap = fmax * wt * H * H / float(ni)
        if Dm > cap:
            sc = cap / Dm; Dx *= sc; Dy *= sc; Dz *= sc; Dm = cap
        full = MU_F[mi, 6] * wt * H * H / float(ni)
        if full > 0:
            eff += (Dm / full) ** 2 / float(ni)
        P[c, 0] += Dx * wc / wt; P[c, 1] += Dy * wc / wt; P[c, 2] += Dz * wc / wt
        P[a, 0] -= Dx * wa / wt; P[a, 1] -= Dy * wa / wt; P[a, 2] -= Dz * wa / wt
    F[e, F_EFF] += eff


def substep(P, O, IMv, RADv, stl, mnl, pen, act, strength, F, e, ni):
    thigh = F[e, F_THIGH]; arm = F[e, F_ARM]; fr = F[e, F_FRIC]
    for i in range(NP):
        vx = (P[i, 0] - O[i, 0]) * 0.996; vy = (P[i, 1] - O[i, 1]) * 0.996; vz = (P[i, 2] - O[i, 2]) * 0.996
        O[i, 0] = P[i, 0]; O[i, 1] = P[i, 1]; O[i, 2] = P[i, 2]
        P[i, 0] += vx; P[i, 1] += vy - 9.8 * H * H; P[i, 2] += vz
    muscles(P, O, IMv, act, strength, ni, F, e, 0)
    for i in range(NP):
        pen[i] = 0.0
    for it in range(ni):
        for s in range(ST.shape[0]):
            fix(P, IMv, ST[s, 0], ST[s, 1], stl[s], False)
        for s in range(MN.shape[0]):
            fix(P, IMv, MN[s, 0], MN[s, 1], mnl[s], True)
        joints(P, thigh, arm)
        muscles(P, O, IMv, act, strength, ni, F, e, 1)
        for i in range(NP):
            g = RADv[i]
            if P[i, 1] < g:
                pen[i] = max(pen[i], g - P[i, 1]); P[i, 1] = g
            elif P[i, 1] < g + 0.004:
                pen[i] = max(pen[i], 9.8 * H * H)
    for i in range(NP):
        d = pen[i]
        if d <= 0:
            continue
        tx = P[i, 0] - O[i, 0]; tz = P[i, 2] - O[i, 2]; t = math.sqrt(tx * tx + tz * tz)
        if t < MU_S * fr * d + 2e-4:
            P[i, 0] = O[i, 0]; P[i, 2] = O[i, 2]
        else:
            k = max(0.0, 1.0 - (MU_K * fr * d + 1e-4) / t)
            P[i, 0] = O[i, 0] + tx * k; P[i, 2] = O[i, 2] + tz * k


def kick(O, i, vx, vy, vz):
    O[i, 0] -= vx * H; O[i, 1] -= vy * H; O[i, 2] -= vz * H


def impulse(P, O, IMv, px, py, pz, dx, dy, dz, force, zone):
    hasz = zone >= 0
    if hasz:
        for k in range(4):
            idx = ZN[zone, k]
            if idx < 0:
                break
            mult = 1.15 if k == 0 else 0.65
            s = force * mult * min(1.6, math.sqrt(IMv[idx] * 4.0))
            kick(O, idx, dx * s, dy * s, dz * s)
    for i in range(NP):
        d = math.sqrt((P[i, 0] - px) ** 2 + (P[i, 1] - py) ** 2 + (P[i, 2] - pz) ** 2)
        k = max(0.0, 1.0 - d / 0.68)
        if k > 0:
            s = force * k * (0.55 if hasz else 1.0) * min(1.6, math.sqrt(IMv[i] * 4.0))
            kick(O, i, dx * s, dy * s, dz * s)


# ---------------- the clip as a target ----------------
def clip_dir(T, c, ph, s, a):
    """Segment s direction component a of clip c at fractional frame ph (looping, linear)."""
    n = T[4][c]; f0 = int(math.floor(ph)) % n; f1 = (f0 + 1) % n; w = ph - float(math.floor(ph))
    b = T[3][c]
    return T[0][b + f0, s, a] * (1.0 - w) + T[0][b + f1, s, a] * w


def clip_val(T, c, ph, arr_kind, k):
    n = T[4][c]; f0 = int(math.floor(ph)) % n; f1 = (f0 + 1) % n; w = ph - float(math.floor(ph))
    b = T[3][c]
    if arr_kind == 0:
        return T[2][b + f0] * (1.0 - w) + T[2][b + f1] * w
    return T[1][b + f0, k] * (1.0 - w) + T[1][b + f1, k] * w


def ref_pose(T, Iv, F, LENS, RADv, e, dt, OUT, slot):
    """The target pose dt seconds from now into OUT[slot] (world offsets from the target hips, at the target heading,
    plus the target hips height in OUT[slot, 0, 1]). Crossfades the previous clip out like the game's mixer."""
    c1 = Iv[e, I_CLIP]; c2 = Iv[e, I_CLIP2]
    ph1 = F[e, F_PH] + F[e, F_RATE] * dt * 30.0
    ph2 = F[e, F_PH2] + F[e, F_RATE2] * dt * 30.0
    w2 = max(0.0, F[e, F_BLEND] - dt / 0.3)
    yaw = F[e, F_YAW] + F[e, F_YAWR] * dt
    cy = math.cos(yaw); sy = math.sin(yaw)
    for i in range(3):
        OUT[slot, 0, i] = 0.0
    for s in range(NS):
        x = clip_dir(T, c1, ph1, s, 0); y = clip_dir(T, c1, ph1, s, 1); z = clip_dir(T, c1, ph1, s, 2)
        if w2 > 0:
            x = x * (1.0 - w2) + clip_dir(T, c2, ph2, s, 0) * w2
            y = y * (1.0 - w2) + clip_dir(T, c2, ph2, s, 1) * w2
            z = z * (1.0 - w2) + clip_dir(T, c2, ph2, s, 2) * w2
        x, y, z = norm3(x, y, z, 0.0, 1.0, 0.0)
        wx = x * cy + z * sy; wz = -x * sy + z * cy       # facing +z rotated to the heading
        a = SEG[s, 0]; b = SEG[s, 1]; L = LENS[s]
        OUT[slot, b, 0] = OUT[slot, a, 0] + wx * L
        OUT[slot, b, 1] = OUT[slot, a, 1] + y * L
        OUT[slot, b, 2] = OUT[slot, a, 2] + wz * L
    # hips height: stand the lowest foot point on the ground (the body's own legs, not the clip's)
    h = 0.0
    for q in range(4):
        i = FEET[q]
        h = max(h, RADv[i] - OUT[slot, i, 1])
    OUT[slot, 0, 1] = h


def ref_act(T, Iv, F, e, k):
    c1 = Iv[e, I_CLIP]; c2 = Iv[e, I_CLIP2]; w2 = F[e, F_BLEND]
    v = clip_val(T, c1, F[e, F_PH], 1, k)
    if w2 > 0:
        v = v * (1.0 - w2) + clip_val(T, c2, F[e, F_PH2], 1, k) * w2
    return v


# ---------------- heading / observation ----------------
def heading(P):
    rx, ry, rz, ux, uy, uz, fx, fy, fz = frame(P, 0, 1, 11, 15)
    l = math.sqrt(fx * fx + fz * fz)
    if l < 1e-3:
        hx = -rz; hz = rx; l = math.sqrt(hx * hx + hz * hz)
        if l < 1e-6:
            return 0.0, 1.0
        return hx / l, hz / l
    return fx / l, fz / l


def observe(T, P, O, pen, STR, PREV, REF, Iv, F, e, out, priv):
    hx, hz = heading(P)
    ox = P[0, 0]; oz = P[0, 2]
    k = 0
    for i in range(NP):
        dx = P[i, 0] - ox; dz = P[i, 2] - oz
        out[k] = -hz * dx + hx * dz; out[k + 1] = P[i, 1]; out[k + 2] = hx * dx + hz * dz; k += 3
    for i in range(NP):
        vx = (P[i, 0] - O[i, 0]) / H; vy = (P[i, 1] - O[i, 1]) / H; vz = (P[i, 2] - O[i, 2]) / H
        out[k] = -hz * vx + hx * vz; out[k + 1] = vy; out[k + 2] = hx * vx + hz * vz; k += 3
    for q in range(2):
        if q == 0:
            r0, r1, r2, ux, uy, uz, f0, f1, f2 = frame(P, 0, 1, 11, 15)
        else:
            r0, r1, r2, ux, uy, uz, f0, f1, f2 = frame(P, 1, 3, 5, 8)
        out[k] = -hz * ux + hx * uz; out[k + 1] = uy; out[k + 2] = hx * ux + hz * uz; k += 3
    for q in range(4):
        out[k] = 1.0 if pen[FEET[q]] > 0 else 0.0; k += 1
    for g in range(NG):
        out[k] = STR[g]; k += 1
    out[k] = F[e, F_PAIN]; out[k + 1] = F[e, F_BLOOD]; k += 2
    for a in range(NA):
        out[k] = PREV[a]; k += 1
    # target pose in 1 and 4 decisions, as offsets from the target hips in this body's heading frame
    for slot in range(1, 3):
        for i in range(1, NP):
            x = REF[slot, i, 0]; z = REF[slot, i, 2]
            out[k] = -hz * x + hx * z; out[k + 1] = REF[slot, i, 1]; out[k + 2] = hx * x + hz * z; k += 3
    out[k] = REF[1, 0, 1] - P[0, 1]; k += 1                       # hips: how far up or down to go
    yaw = F[e, F_YAW]; sp = F[e, F_SPEED]
    vx = math.sin(yaw) * sp; vz = math.cos(yaw) * sp
    out[k] = -hz * vx + hx * vz; out[k + 1] = hx * vx + hz * vz; k += 2   # target speed, body frame
    tfx = math.sin(yaw); tfz = math.cos(yaw)
    out[k] = hx * tfz - hz * tfx; out[k + 1] = hx * tfx + hz * tfz; k += 2  # heading error (sin, cos)
    out[k] = F[e, F_YAWR]; k += 1
    for a in range(NA):
        out[k] = ref_act(T, Iv, F, e, a); k += 1
    out[k] = F[e, F_REC]; k += 1
    out[k] = F[e, F_HGT] - 1.75; out[k + 1] = F[e, F_HIP0] - 0.98; k += 2
    # privileged (critic only)
    priv[0] = F[e, F_FRIC] - 1.0; priv[1] = F[e, F_MSC] - 1.0; priv[2] = float(Iv[e, I_NI]) / 8.0
    priv[3] = min(3.0, F[e, F_HIT]); priv[4] = F[e, F_SPEED] / 5.0; priv[5] = F[e, F_ERRT]


# ---------------- commands (what the game asks the body to do) ----------------
def pick_clip(T, G, R, e, kr):
    u = R[e, kr]
    c = 0
    for q in range(T[7].shape[0]):
        if u < T[7][q]:
            c = q
            break
        c = q
    return c


def command(T, Iv, F, G, R, e, kr, first):
    """New clip / speed / turning, crossfading from the current one (the game blends 0.3 s)."""
    old = Iv[e, I_CLIP]; oph = F[e, F_PH]; orate = F[e, F_RATE]
    c = pick_clip(T, G, R, e, kr)
    spd = T[6][c]
    if spd > 0:
        lo = 0.75; hi = 1.35
        if spd > 3.0:
            lo = 0.8; hi = 0.8 + 0.45 * G[G_RUN]
        spd = spd * (lo + (hi - lo) * R[e, kr + 1])
        ts = spd / T[6][c]
    else:
        ts = 0.9 + 0.2 * R[e, kr + 1]
    rate = T[5][c] / 30.0 * ts
    ph = R[e, kr + 2] * float(T[4][c])
    # walk <-> run keep their phase (player.js syncs the two)
    if not first and T[6][old] > 0 and spd > 0:
        ph = (oph / float(T[4][old])) * float(T[4][c])
    if first:
        Iv[e, I_CLIP2] = c; F[e, F_BLEND] = 0.0; F[e, F_PH2] = ph; F[e, F_RATE2] = rate
    else:
        Iv[e, I_CLIP2] = old; F[e, F_PH2] = oph; F[e, F_RATE2] = orate; F[e, F_BLEND] = 1.0
    Iv[e, I_CLIP] = c; F[e, F_PH] = ph; F[e, F_RATE] = rate; F[e, F_SPEED] = spd
    F[e, F_YAWR] = (R[e, kr + 3] * 1.8 - 0.9) if (spd > 0 and R[e, kr + 4] < 0.5) else 0.0
    F[e, F_CMD] = 1.0 - 3.0 * math.log(max(1e-6, R[e, kr + 5]))       # next change in ~1-4 s


# ---------------- reset (reference state init) ----------------
def reset(T, P, O, IMv, RADv, stl, mnl, LENS, STR, INJ, PREV, REF, Iv, F, G, R, e):
    nb = T[10].shape[0]
    b = min(nb - 1, int(R[e, 0] * float(nb))); Iv[e, I_BODY] = b
    for s in range(stl.shape[0]):
        stl[s] = T[8][b, s]
    for s in range(mnl.shape[0]):
        mnl[s] = T[9][b, s]
    for s in range(NS):
        LENS[s] = T[13][b, s]
    dr = G[G_DR]
    msc = 1.0 + dr * (R[e, 1] * 0.2 - 0.1)
    for i in range(NP):
        RADv[i] = T[12][b, i]
        IMv[i] = IMv_BASE[i] / (msc * (1.0 + dr * (R[e, 2 + (i % 8)] * 0.12 - 0.06)))
    F[e, F_MSC] = msc
    F[e, F_THIGH] = T[10][b]; F[e, F_ARM] = T[11][b]; F[e, F_HIP0] = T[14][b]; F[e, F_HGT] = T[15][b]
    F[e, F_FRIC] = 1.0 + dr * (R[e, 10] * 0.4 - 0.2)
    nis = R[e, 11]
    Iv[e, I_NI] = 8 if nis < 0.5 else (6 if nis < 0.8 else 5)
    # injuries
    for g in range(NG):
        INJ[g] = 0.0
    F[e, F_PAIN] = 0.0; F[e, F_BLOOD] = 0.0
    if R[e, 12] < G[G_INJ]:
        g = min(NG - 1, int(R[e, 13] * float(NG)))
        INJ[g] = 0.25 + 0.5 * R[e, 14]
        F[e, F_PAIN] = R[e, 15]
        F[e, F_BLOOD] = 0.6 * R[e, 16] if R[e, 17] < 0.5 else 0.0
    set_strength(STR, INJ, F, e)
    F[e, F_HIT] = 1.0 - 2.0 * math.log(max(1e-6, R[e, 18]))
    F[e, F_REC] = 0.0; F[e, F_ERRT] = 0.0; F[e, F_T] = 0.0; F[e, F_EFF] = 0.0
    for a in range(NA):
        PREV[a] = 0.0
    Iv[e, I_CLIP] = 0
    command(T, Iv, F, G, R, e, 19, True)
    F[e, F_YAW] = R[e, 25] * 6.283185307 - 3.14159265
    # place the body in the target pose now, moving the way the target moves (one substep earlier = O)
    ref_pose(T, Iv, F, LENS, RADv, e, 0.0, REF, 0)
    ref_pose(T, Iv, F, LENS, RADv, e, -H, REF, 1)
    yaw = F[e, F_YAW]; sp = F[e, F_SPEED]
    vx = math.sin(yaw) * sp * H; vz = math.cos(yaw) * sp * H
    x0 = R[e, 26] * 4.0 - 2.0; z0 = R[e, 27] * 4.0 - 2.0
    for i in range(NP):
        P[i, 0] = x0 + REF[0, i, 0]; P[i, 1] = REF[0, i, 1] + (REF[0, 0, 1] if i > 0 else 0.0); P[i, 2] = z0 + REF[0, i, 2]
        O[i, 0] = x0 + REF[1, i, 0] - vx; O[i, 1] = REF[1, i, 1] + (REF[1, 0, 1] if i > 0 else 0.0); O[i, 2] = z0 + REF[1, i, 2] - vz
    # the rest lengths of this body are what the solver holds; the pose above is already on them


def set_strength(STR, INJ, F, e):
    base = (1.0 - 0.6 * F[e, F_BLOOD]) * (1.0 - 0.15 * F[e, F_PAIN])
    for g in range(NG):
        STR[g] = base * (1.0 - INJ[g])


# ---------------- one decision ----------------
def env_step(T, e, ACT, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, AP, REF, Iv, F, G, R,
             OBS, OBS_LAST, PRIV, PRIV_LAST, REW, DONE, INFO):
    Pe = P[e]; Oe = O[e]; pen = PEN[e]; IMv = IMa[e]; RADv = RADa[e]; prev = PREV[e]; ap = AP[e]
    ni = Iv[e, I_NI]
    pain = F[e, F_PAIN]
    # applied = the clip's own muscle targets + the brain's smoothed correction (+ pain tremor)
    for k in range(NA):
        sm = prev[k] + SMOOTH * (ACT[e, k] - prev[k])
        prev[k] = sm
        ap[k] = ref_act(T, Iv, F, e, k) + sm + (0.12 * pain * rnorm(R, e, 44 + k * 2) if pain > 0 else 0.0)
    # a hit lands
    F[e, F_HIT] -= DT
    if F[e, F_HIT] <= 0 and G[G_HIT] > 0:
        F[e, F_HIT] = 0.6 - 2.4 * math.log(max(1e-6, R[e, 34]))
        zone = min(7, int(R[e, 35] * 8.0))
        ip = ZN[zone, 0]
        ang = R[e, 36] * 6.283185307
        dx = math.cos(ang); dz = math.sin(ang); dy = R[e, 37] * 0.45 - 0.2
        l = math.sqrt(dx * dx + dy * dy + dz * dz); dx /= l; dy /= l; dz /= l
        force = G[G_HIT] * (0.4 + 4.1 * R[e, 38] * R[e, 38])        # mostly shoves and punches, some heavy hits
        impulse(Pe, Oe, IMv, Pe[ip, 0], Pe[ip, 1], Pe[ip, 2], dx, dy, dz, force, zone)
        F[e, F_REC] = min(1.0, 0.3 + force / 3.0)
        if R[e, 39] < G[G_INJ] * 0.4:
            g = ZONE_GROUP[zone]
            INJ[e, g] = min(0.85, INJ[e, g] + 0.15 + 0.35 * R[e, 40])
            F[e, F_PAIN] = min(1.0, pain + 0.2 + 0.4 * R[e, 41])
            set_strength(STR[e], INJ[e], F, e)
    F[e, F_EFF] = 0.0
    for s in range(SUB):
        substep(Pe, Oe, IMv, RADv, STL[e], MNL[e], pen, ap, STR[e], F, e, ni)
    # advance the clip, the heading and the commands
    F[e, F_PH] += F[e, F_RATE] * DT * 30.0
    F[e, F_PH2] += F[e, F_RATE2] * DT * 30.0
    F[e, F_BLEND] = max(0.0, F[e, F_BLEND] - DT / 0.3)
    F[e, F_YAW] += F[e, F_YAWR] * DT
    F[e, F_REC] = max(0.0, F[e, F_REC] - DT / 1.6)
    F[e, F_T] += 1.0
    F[e, F_CMD] -= DT
    if F[e, F_CMD] <= 0:
        command(T, Iv, F, G, R, e, 28, False)
    # keep the numbers small (flat ground: moving everything is free)
    if abs(Pe[0, 0]) > 25.0 or abs(Pe[0, 2]) > 25.0:
        sx = Pe[0, 0]; sz = Pe[0, 2]
        for i in range(NP):
            Pe[i, 0] -= sx; Oe[i, 0] -= sx; Pe[i, 2] -= sz; Oe[i, 2] -= sz
    # ---- reward: follow the clip; after a hit, keep your feet first ----
    REFe = REF[e]
    ref_pose(T, Iv, F, LENS[e], RADv, e, 0.0, REFe, 0)
    ox = Pe[0, 0]; oy = Pe[0, 1]; oz = Pe[0, 2]
    perr = 0.0; eerr = 0.0
    for i in range(1, NP):
        ex = (Pe[i, 0] - ox) - REFe[0, i, 0]; ey = (Pe[i, 1] - oy) - REFe[0, i, 1]; ez = (Pe[i, 2] - oz) - REFe[0, i, 2]
        d2 = ex * ex + ey * ey + ez * ez
        perr += d2
    for q in range(6):
        i = EE[q]
        ex = (Pe[i, 0] - ox) - REFe[0, i, 0]; ey = (Pe[i, 1] - oy) - REFe[0, i, 1]; ez = (Pe[i, 2] - oz) - REFe[0, i, 2]
        eerr += ex * ex + ey * ey + ez * ez
    r_pose = math.exp(-3.0 * perr)
    r_ee = math.exp(-6.0 * eerr)
    dh = oy - REFe[0, 0, 1]
    r_h = math.exp(-30.0 * dh * dh)
    cx = 0.0; cz = 0.0; cvx = 0.0; cvz = 0.0; m = 0.0
    for i in range(NP):
        mi = 1.0 / IMv[i]; m += mi
        cx += Pe[i, 0] * mi; cz += Pe[i, 2] * mi
        cvx += (Pe[i, 0] - Oe[i, 0]) * mi; cvz += (Pe[i, 2] - Oe[i, 2]) * mi
    cx /= m; cz /= m; cvx /= m * H; cvz /= m * H
    yaw = F[e, F_YAW]; sp = F[e, F_SPEED]
    tvx = math.sin(yaw) * sp; tvz = math.cos(yaw) * sp
    r_vel = math.exp(-0.8 * ((cvx - tvx) ** 2 + (cvz - tvz) ** 2))
    hx, hz = heading(Pe)
    cyaw = hx * math.sin(yaw) + hz * math.cos(yaw)
    r_yaw = math.exp(-2.0 * (1.0 - cyaw))
    rb0, rb1, rb2, ux, uy, uz, f0, f1, f2 = frame(Pe, 1, 3, 5, 8)
    r_up = math.exp(-4.0 * (1.0 - uy))
    sx = 0.25 * (Pe[13, 0] + Pe[14, 0] + Pe[17, 0] + Pe[18, 0])
    sz = 0.25 * (Pe[13, 2] + Pe[14, 2] + Pe[17, 2] + Pe[18, 2])
    r_com = math.exp(-40.0 * ((cx - sx) ** 2 + (cz - sz) ** 2))
    hip0 = F[e, F_HIP0]
    r_h0 = math.exp(-20.0 * (oy - 0.92 * hip0) ** 2) if oy < 0.92 * hip0 else 1.0
    # multiplicative: standing still in a safe crouch instead of playing the clip earns little
    imit = (0.45 * r_pose + 0.2 * r_ee + 0.15 * r_h + 0.2 * r_up) * (0.5 + 0.3 * r_vel + 0.2 * r_yaw)
    keep = 0.4 * r_up + 0.3 * r_h0 + 0.3 * r_com
    rec = F[e, F_REC]
    da = 0.0; res = 0.0
    for k in range(NA):
        da += (ACT[e, k] - prev[k]) ** 2
        res += prev[k] * prev[k]
    r = (1.0 - 0.7 * rec) * imit + 0.7 * rec * keep - 0.01 * F[e, F_EFF] / float(SUB) - 0.05 * da / float(NA) - 0.02 * res / float(NA)
    # ---- down? off the clip too long? ----
    fell = False
    for q in range(7):
        if pen[TORSO[q]] > 0:
            fell = True
    if oy < 0.55 * hip0:
        fell = True
    for i in range(NP):
        for c in range(3):
            if not math.isfinite(Pe[i, c]):
                fell = True
    if perr > 0.35 * G[G_TRACK] and rec < 0.05:
        F[e, F_ERRT] += DT
    else:
        F[e, F_ERRT] = max(0.0, F[e, F_ERRT] - DT)
    lost = F[e, F_ERRT] > 1.2
    t = F[e, F_T]
    INFO[e, 0] = 1.0 if fell else 0.0
    INFO[e, 1] = 1.0 if (t >= EP_LEN and not fell and not lost) else 0.0
    INFO[e, 2] = r_pose; INFO[e, 3] = r_vel; INFO[e, 4] = F[e, F_EFF] / float(SUB)
    INFO[e, 5] = 1.0 if lost else 0.0; INFO[e, 6] = perr; INFO[e, 7] = float(Iv[e, I_CLIP])
    REW[e] = 0.0 if (fell or lost) else r
    DONE[e] = 1.0 if (fell or lost or t >= EP_LEN) else 0.0
    if DONE[e] > 0:
        ref_pose(T, Iv, F, LENS[e], RADv, e, DT, REFe, 1)
        ref_pose(T, Iv, F, LENS[e], RADv, e, 4.0 * DT, REFe, 2)
        observe(T, Pe, Oe, pen, STR[e], prev, REFe, Iv, F, e, OBS_LAST[e], PRIV_LAST[e])
        reset(T, Pe, Oe, IMv, RADv, STL[e], MNL[e], LENS[e], STR[e], INJ[e], prev, REFe, Iv, F, G, R, e)
    ref_pose(T, Iv, F, LENS[e], RADv, e, DT, REFe, 1)
    ref_pose(T, Iv, F, LENS[e], RADv, e, 4.0 * DT, REFe, 2)
    observe(T, Pe, Oe, pen, STR[e], prev, REFe, Iv, F, e, OBS[e], PRIV[e])


def env_reset(T, e, P, O, PEN, IMa, RADa, STL, MNL, LENS, STR, INJ, PREV, REF, Iv, F, G, R, OBS, PRIV):
    reset(T, P[e], O[e], IMa[e], RADa[e], STL[e], MNL[e], LENS[e], STR[e], INJ[e], PREV[e], REF[e], Iv, F, G, R, e)
    for i in range(NP):
        PEN[e, i] = 0.0
    ref_pose(T, Iv, F, LENS[e], RADa[e], e, DT, REF[e], 1)
    ref_pose(T, Iv, F, LENS[e], RADa[e], e, 4.0 * DT, REF[e], 2)
    observe(T, P[e], O[e], PEN[e], STR[e], PREV[e], REF[e], Iv, F, e, OBS[e], PRIV[e])


ORDER = ["norm3", "rnd", "rnorm", "fix", "frame", "hinge", "joints", "muscles", "substep", "kick", "impulse",
         "clip_dir", "clip_val", "ref_pose", "ref_act", "heading", "observe", "pick_clip", "command", "set_strength",
         "reset", "env_step", "env_reset"]
