# LGE: Pulse Instinct 2

Animation-matching ragdoll brains: a **male** and a **female** body that play the game's own clips
(idle, walk, run, agree, headShake from `lowtide/assets/human/motion.json`) with real physics, fight to keep
their feet when hit, then settle back into the clip and hand back to the animation. Two browser sizes per sex,
int8 weights: **mac** (281-256-256-16) and **chromebook** (281-96-96-16).

| File | What |
|---|---|
| `motion.py` | Clips -> per-frame segment directions + muscle targets (`instinct-motion.json` for the game) |
| `core.py` | One body: the game's ragdoll physics (sim.py) + the task (follow the clip, hits, injuries, reward) |
| `backend.py` | Compiles core.py for CPU (numba) or NVIDIA GPU (numba.cuda), in float64 or float32 (T4); batched env on torch tensors |
| `train.py` | `all` = PPO teacher per sex -> DAgger students -> int8 QAT -> eval -> export + zip. Two GPUs: male and female side by side (`lane` stage) |
| `tests/equivalence.py` | CPU and GPU physics agree (`NUMBA_ENABLE_CUDASIM=1` without a GPU; `PREC=f32` for the float32 build) |
| `tests/precision.py` | The float32 build has no float64 math left and behaves like float64 on average |
| `tests/parity_ref.py`, `tests/parity.mjs` | The game's `lowtide/lge/pulse/instinct2.js` builds the same observation and gets the same action |
| `kaggle/make_kit.py` | Builds the Kaggle dataset zip + notebook (free GPU, ~10 h) |

Quick checks (CPU, a few minutes):

    python3 train.py all --smoke --out /tmp/pi2
    python3 train.py all --smoke --lanes 2 --prec f32 --out /tmp/pi2-t4
    NUMBA_ENABLE_CUDASIM=1 python3 tests/equivalence.py
    NUMBA_ENABLE_CUDASIM=1 PREC=f32 python3 tests/equivalence.py
    python3 tests/precision.py
    python3 tests/parity_ref.py /tmp/pi2 male chromebook /tmp/p.json
    node --import ../three-loader.mjs tests/parity.mjs /tmp/pi2/game/instinct2-male-chromebook.json /tmp/pi2/game/instinct-motion.json /tmp/p.json

The real run: `python3 kaggle/make_kit.py`, upload the zip as a Kaggle Dataset, import the notebook, GPU T4 x2
(or P100), Save & Run All. `--prec auto` picks float32 physics on T4s and float64 on P100s. Output: `pulse-instinct-2-output.zip` (`game/` holds the files the game loads).
