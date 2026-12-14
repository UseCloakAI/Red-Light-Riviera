"""Dumps sim states + observations + network outputs for tests/parity.mjs (the game's JS must see the same).
    python3 tests/parity_ref.py <out_dir_with_students> <sex> <tier> /tmp/parity.json"""
import json, os, sys
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import backend, core
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # v2/train.py, not the v1 one
import train

out, sex, tier, dst = sys.argv[1:5]
bank = backend.load_bank(os.path.join(out, "motion_bank.npz"))
st = train.load_student(os.path.join(out, f"student_{sex}_{tier}.pt"), "cpu")
names = [str(n) for n in bank["names"]]
recs = []
for seed in range(5):
    env = backend.Env(1, sex, "cpu", bank=bank, seed=seed, hit=0.0, inj=0.0)
    obs, _ = env.reset(); env.F[:, core.F_T] = 0; env.F[:, core.F_CMD] = 99; env.F[:, core.F_BLEND] = 0
    env.F[:, core.F_REC] = 0.9; env.F[:, core.F_YAWR] = 0.3 * (seed % 3 - 1)
    env.F[:, core.F_PAIN] = 0.2 * seed / 4
    # refresh the observation after those edits (one decision with no correction)
    obs, *_ = env.step(torch.zeros(1, 16))
    for k in range(25):
        with torch.no_grad():
            a = st(obs)
        e = 0; F = env.F[e]
        recs.append(dict(P=env.P[e].tolist(), O=env.O[e].tolist(), pen=env.PEN[e].tolist(), rad=env.RADa[e].tolist(),
                         lens=env.LENS[e].tolist(), clip=names[int(env.Iv[e, 0])], phase=float(F[core.F_PH]),
                         rate=float(F[core.F_RATE]), speed=float(F[core.F_SPEED]), yaw=float(F[core.F_YAW]),
                         yawr=float(F[core.F_YAWR]), rec=float(F[core.F_REC]), hgt=float(F[core.F_HGT]), hip0=float(F[core.F_HIP0]),
                         str=env.STR[e].tolist(), pain=float(F[core.F_PAIN]), blood=float(F[core.F_BLOOD]),
                         prev=env.PREV[e].tolist(), obs=obs[e].tolist(), act=a[e].tolist()))
        obs, _, _, done, *_ = env.step(a)
        if done[0]:
            break
json.dump(recs, open(dst, "w"))
print(len(recs), "states")
