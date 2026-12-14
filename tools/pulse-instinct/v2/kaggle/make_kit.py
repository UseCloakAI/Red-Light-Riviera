"""Builds the Kaggle kit for LGE: Pulse Instinct 2.

    python3 tools/pulse-instinct/v2/kaggle/make_kit.py [out_dir]

out_dir (default /mnt/project-files/pulse-instinct-2) gets:
    pulse-instinct-2-code.zip   upload as a Kaggle Dataset (code + the game's animation data, nothing else)
    pulse-instinct-2.ipynb      import as a Kaggle Notebook, attach the dataset, GPU T4 x2 (or P100), Save & Run All
    HOW-TO.txt                  the same steps in plain words
"""
import json
import os
import shutil
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
V2 = os.path.dirname(HERE)
PI = os.path.dirname(V2)
REPO = os.path.dirname(os.path.dirname(PI))
sys.path.insert(0, V2)

FILES = ["tools/pulse-instinct/sim.py",
         "tools/pulse-instinct/v2/core.py", "tools/pulse-instinct/v2/backend.py", "tools/pulse-instinct/v2/motion.py",
         "tools/pulse-instinct/v2/train.py", "tools/pulse-instinct/v2/tests/equivalence.py",
         "tools/pulse-instinct/v2/tests/precision.py",
         "lowtide/assets/human/motion.json"]

HOURS = 10.0


def md(*lines):
    return dict(cell_type="markdown", metadata={}, source="\n".join(lines))


def code(src):
    return dict(cell_type="code", metadata={}, execution_count=None, outputs=[], source=src.strip("\n"))


def notebook():
    cells = [
        md("# LGE: Pulse Instinct 2: training run",
           "",
           "Trains the Ludo Games Engine's smart ragdolls for The Vela Keys: a **male** and a **female** body that play the",
           "game's own animations with real physics, fight to stay up when they're hit, then fall back into the animation.",
           "Each gets two browser-ready versions, shrunk to 8-bit numbers: **Mac** (bigger, smoother) and **Chromebook** (small).",
           "",
           "**Settings (right panel):** Accelerator **GPU T4 x2** (P100 works too) · Internet can stay off · attach the dataset `pulse-instinct-2-code`.",
           "",
           "On **T4 x2** the male and female bodies train side by side, one per GPU, with float32 physics (T4s are slow at float64).",
           "On a single P100 they train one after the other with float64 physics. The notebook picks this by itself.",
           "",
           "**Run:** *Save Version* → *Save & Run All (Commit)*. About 10 hours; you can close the tab.",
           "",
           "**When it's done:** open the version's **Output** tab and download `pulse-instinct-2-output.zip`, then send it back in Claude Duet.",
           "Nothing in this notebook signs in anywhere or uploads anything."),
        code(f"""
HOURS = {HOURS}          # total training time; keep at or under 10.5 so the 12-hour Kaggle limit is never hit
import glob, os, shutil, subprocess, sys, time
hits = glob.glob('/kaggle/input/**/tools/pulse-instinct/v2/train.py', recursive=True)
assert hits, 'Attach the pulse-instinct-2-code dataset (Add Input, right panel).'
root = hits[0].split('/tools/pulse-instinct/')[0]
SRC = '/kaggle/working/src'
if os.path.exists(SRC): shutil.rmtree(SRC)
shutil.copytree(root, SRC)
V2 = SRC + '/tools/pulse-instinct/v2'
OUT = '/kaggle/working/out'
os.makedirs(OUT, exist_ok=True)
if os.path.exists(V2 + '/motion_bank.npz') and not os.path.exists(OUT + '/motion_bank.npz'):
    shutil.copy(V2 + '/motion_bank.npz', OUT + '/motion_bank.npz')
print('code from', root)
if shutil.which('nvidia-smi'):
    print(subprocess.run(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv'], capture_output=True, text=True).stdout)
else:
    print('no GPU in this session: set Accelerator to GPU T4 x2 in the right panel')
"""),
        md("### 1. GPU check"),
        code("""
import numba, torch
print('numba', numba.__version__, '| torch', torch.__version__, '| cuda', torch.cuda.is_available())
def numba_gpu_ok():
    try:
        from numba import cuda
        return cuda.is_available()
    except Exception as e:
        print('numba.cuda:', e); return False
GPU_SIM = numba_gpu_ok()
if not GPU_SIM:
    # newer numba moved the GPU part to its own package; this needs Internet on (Settings > Internet)
    r = subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'numba-cuda[cu12]'], capture_output=True, text=True)
    print(r.stdout[-500:], r.stderr[-500:])
    GPU_SIM = numba_gpu_ok()
DEVICE = 'cuda' if (GPU_SIM and torch.cuda.is_available()) else 'cpu'
NGPU = torch.cuda.device_count() if DEVICE == 'cuda' else 0
sys.path.insert(0, V2); sys.path.insert(0, os.path.dirname(V2))
import train, backend
PREC = train.pick_prec(DEVICE); backend.PREC = PREC
print('physics on', 'GPU' if GPU_SIM else 'CPU (slow fallback: turn on GPU T4 x2, or Internet so numba-cuda can install)')
if DEVICE == 'cuda':
    print(NGPU, 'GPU(s):', ', '.join(torch.cuda.get_device_name(i) for i in range(NGPU)),
          '| physics', 'float64' if PREC == 'f64' else 'float32',
          '| male and female side by side' if NGPU >= 2 else '| male, then female')
"""),
        md("### 2. The GPU physics must match the CPU physics (same game ragdoll)"),
        code("""
for gpu in range(min(NGPU, 2)):
    r = subprocess.run([sys.executable, 'tests/equivalence.py'], cwd=V2, capture_output=True, text=True,
                       env=dict(os.environ, BANK=OUT + '/motion_bank.npz', N='64', STEPS='20', PREC=PREC,
                                CUDA_VISIBLE_DEVICES=str(gpu)))
    print('GPU', gpu, r.stdout[-2000:], r.stderr[-3000:])
    assert 'ok' in r.stdout, 'GPU and CPU physics disagree; send this output back'
"""),
        md("### 3. Speed check"),
        code("""
bank = backend.load_bank(OUT + '/motion_bank.npz')
n = 8192 if DEVICE == 'cuda' else 512
env = backend.Env(n, 'male', DEVICE, bank=bank)
env.reset(); a = torch.zeros(n, 16, device=DEVICE)
for _ in range(3): env.step(a)
if DEVICE == 'cuda': torch.cuda.synchronize()
t = time.time()
for _ in range(60): env.step(a)
if DEVICE == 'cuda': torch.cuda.synchronize()
sps = n * 60 / (time.time() - t)
lanes = 2 if NGPU >= 2 else 1
share = 0.72 * lanes if lanes == 2 else 0.65
print(f'{sps:,.0f} body-decisions per second per GPU ({sps * 3600 * HOURS * share / 1e9:.1f} billion over the teacher stages)')
ENVS = n
del env
"""),
        md("### 4. Train (teachers, then Mac + Chromebook students, int8, eval, export)",
           "Progress prints every few minutes. `falls_per_min` should drop and `level` (hits, run speed) should climb to 1."),
        code("""
cmd = [sys.executable, '-u', 'train.py', 'all', '--hours', str(HOURS), '--out', OUT, '--device', DEVICE, '--envs', str(ENVS),
       '--prec', PREC]
p = subprocess.Popen(cmd, cwd=V2, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
last = 0
for line in p.stdout:
    if 'teacher' in line and "'it'" in line and time.time() - last < 120: continue   # keep the log short
    last = time.time(); print(line, end='')
print('exit code', p.wait())
"""),
        md("### 5. Results"),
        code("""
from IPython.display import Markdown, Image, display
if os.path.exists(OUT + '/REPORT.md'): display(Markdown(open(OUT + '/REPORT.md').read()))
for f in ['training.png', 'male-chromebook.gif', 'female-chromebook.gif']:
    if os.path.exists(OUT + '/' + f): display(Image(filename=OUT + '/' + f))
print(sorted(os.listdir(OUT + '/game')))
z = '/kaggle/working/pulse-instinct-2-output.zip'
print('download this from the Output tab:', z, f'{os.path.getsize(z) / 1e6:.1f} MB' if os.path.exists(z) else '(missing: send the log above back)')
shutil.rmtree(SRC, ignore_errors=True)   # keep the Output tab to the results
"""),
    ]
    return dict(cells=cells, metadata=dict(kernelspec=dict(display_name="Python 3", language="python", name="python3"),
                                           language_info=dict(name="python"),
                                           kaggle=dict(accelerator="gpu", isGpuEnabled=True, isInternetEnabled=False)),
                nbformat=4, nbformat_minor=5)


HOWTO = """LGE: Pulse Instinct 2: Kaggle steps (free GPUs, about 10 hours, no sign-in from Claude)

1. kaggle.com > Create > New Dataset > upload pulse-instinct-2-code.zip > name it pulse-instinct-2-code > Create (private is fine).
2. kaggle.com > Create > New Notebook > File > Import Notebook > pulse-instinct-2.ipynb.
3. Right panel: Add Input > your pulse-instinct-2-code dataset. Accelerator: GPU T4 x2 (P100 also works).
4. Save Version > Save & Run All (Commit). You can close the tab; it runs on Kaggle.
5. When the version finishes, open it > Output > download pulse-instinct-2-output.zip and send it back in Claude Duet.

If step 1 of the notebook says numba-cuda is missing, turn Internet on in the right panel (needs a verified phone on Kaggle) and run again.
On T4 x2 the male and female bodies train at the same time, one per GPU. The notebook sets this up by itself.
Uses about 10 hours of your free weekly Kaggle GPU time (Kaggle shows what is left). Nothing costs money.
"""


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/pulse-instinct-2"
    os.makedirs(out, exist_ok=True)
    import backend
    bank_path = os.path.join(out, "motion_bank.npz")
    backend.load_bank(bank_path)
    zp = os.path.join(out, "pulse-instinct-2-code.zip")
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for f in FILES:
            z.write(os.path.join(REPO, f), f)
        z.write(bank_path, "tools/pulse-instinct/v2/motion_bank.npz")
    os.remove(bank_path)
    nb = os.path.join(out, "pulse-instinct-2.ipynb")
    json.dump(notebook(), open(nb, "w"), indent=1)
    shutil.copy(nb, os.path.join(HERE, "pulse-instinct-2.ipynb"))
    open(os.path.join(out, "HOW-TO.txt"), "w").write(HOWTO)
    print(zp, os.path.getsize(zp)); print(nb)


if __name__ == "__main__":
    main()
