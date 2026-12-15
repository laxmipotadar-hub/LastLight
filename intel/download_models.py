"""Download the Intel models used by Last Light's Intel AI PC engine.

    python intel/download_models.py           # the 5 vision models (about 10 MB)
    python intel/download_models.py --genai   # + the small LLM for Leela's radio (about 1 GB, OpenVINO GenAI)

Vision models (Intel Open Model Zoo, OpenVINO IR, FP16):
  face-detection-retail-0004        finds the face in the webcam frame
  head-pose-estimation-adas-0001    yaw / pitch / roll of the head, in degrees
  facial-landmarks-35-adas-0002     35 face points (mouth-open brake, eye crops)
  gaze-estimation-adas-0002         where the eyes are looking (aims the searchlight)
  emotions-recognition-retail-0003  neutral / happy / sad / surprise / anger (smile to calm survivors)
LLM (OpenVINO pre-converted INT4 model from Hugging Face): see LLM_REPOS below.
"""
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

MODELS = ["face-detection-retail-0004", "head-pose-estimation-adas-0001", "facial-landmarks-35-adas-0002",
          "gaze-estimation-adas-0002", "emotions-recognition-retail-0003"]
REQUIRED = MODELS[:3]
# First one that downloads wins. The "-cw-" (channel-wise symmetric INT4) builds are the ones meant for the NPU.
LLM_REPOS = ["OpenVINO/Qwen2.5-1.5B-Instruct-int4-cw-ov", "OpenVINO/Qwen2.5-1.5B-Instruct-int4-ov", "OpenVINO/TinyLlama-1.1B-Chat-v1.0-int4-ov"]
OUT = Path(__file__).resolve().parent / "models"
# Open Model Zoo has published the same IR files under a few release folders over the years.
RELEASES = ["2023.0", "2022.3", "2022.1", "2021.4"]
BUCKETS = ["1", "2", "3"]
BASE = "https://storage.openvinotoolkit.org/repositories/open_model_zoo/{rel}/models_bin/{b}/{name}/FP16/{name}.{ext}"


def fetch(url: str, dest: Path) -> bool:
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "LastLight/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
            shutil.copyfileobj(r, f)
        return dest.stat().st_size > 1000
    except Exception:
        if dest.exists():
            dest.unlink()
        return False


def try_omz(name: str) -> bool:
    """Fallback: Intel's own omz_downloader (pip install openvino-dev)."""
    exe = shutil.which("omz_downloader")
    if not exe:
        return False
    tmp = OUT / "_omz"
    subprocess.run([exe, "--name", name, "--precisions", "FP16", "-o", str(tmp)], check=False)
    found = list(tmp.rglob(f"FP16/{name}.xml"))
    if not found:
        return False
    for ext in ("xml", "bin"):
        shutil.copy(found[0].with_suffix("." + ext), OUT / f"{name}.{ext}")
    return True


def get_llm(repo=None) -> bool:
    dest = OUT / "llm"
    if (dest / "openvino_model.xml").exists():
        print(f"  [ok] LLM already downloaded ({(dest / 'SOURCE.txt').read_text().strip() if (dest / 'SOURCE.txt').exists() else dest})")
        return True
    try:
        from huggingface_hub import snapshot_download
    except ImportError:
        print("  [!!] pip install huggingface_hub  (needed for the LLM download)")
        return False
    for r in ([repo] if repo else LLM_REPOS):
        try:
            print(f"  downloading {r} (about 1 GB, one time only)...")
            snapshot_download(r, local_dir=str(dest))
            if (dest / "openvino_model.xml").exists():
                (dest / "SOURCE.txt").write_text(r)
                print(f"  [ok] LLM {r}")
                return True
        except Exception as e:
            print(f"  [..] {r}: {str(e).splitlines()[0][:100]}")
    print("  [!!] could not download an LLM. Leela's radio will use her scripted lines.")
    return False


def main() -> int:
    OUT.mkdir(exist_ok=True)
    args = sys.argv[1:]
    if "--genai" in args:
        repo = args[args.index("--repo") + 1] if "--repo" in args else None
        get_llm(repo)
    ok_all = True
    for name in MODELS:
        if (OUT / f"{name}.xml").exists() and (OUT / f"{name}.bin").exists():
            print(f"  [ok] {name} (already downloaded)")
            continue
        done = False
        for rel in RELEASES:
            for b in BUCKETS:
                xml = BASE.format(rel=rel, b=b, name=name, ext="xml")
                if fetch(xml, OUT / f"{name}.xml") and fetch(BASE.format(rel=rel, b=b, name=name, ext="bin"), OUT / f"{name}.bin"):
                    print(f"  [ok] {name}  <- {rel}/models_bin/{b}")
                    done = True
                    break
            if done:
                break
        if not done and try_omz(name):
            print(f"  [ok] {name}  <- omz_downloader")
            done = True
        if not done:
            if name in REQUIRED:
                ok_all = False
            print(f"  [!!] could not download {name}" + ("" if name in REQUIRED else " (optional: that feature stays off)"))
    if not ok_all:
        print("\nSome models are missing. Options:\n"
              "  1) pip install openvino-dev  then run this script again (it will use omz_downloader)\n"
              f"  2) download the FP16 .xml and .bin files manually into: {OUT}")
        return 1
    print(f"\nAll models ready in {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
