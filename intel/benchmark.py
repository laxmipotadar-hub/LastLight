"""Benchmark the Last Light AI models on every Intel device in this PC.

    python intel/benchmark.py              # 300 inferences per model per device
    python intel/benchmark.py --runs 1000

Prints a table and writes intel/benchmark_results.md, ready for the README or slides.
"""
import argparse
import datetime
import platform
import statistics
import time
from pathlib import Path

import numpy as np
import openvino as ov

HERE = Path(__file__).resolve().parent
MODELS = ["face-detection-retail-0004", "head-pose-estimation-adas-0001", "facial-landmarks-35-adas-0002",
          "gaze-estimation-adas-0002", "emotions-recognition-retail-0003"]


def bench(core, model_path, device, runs):
    model = core.read_model(model_path)
    t0 = time.perf_counter()
    compiled = core.compile_model(model, device, {"PERFORMANCE_HINT": "LATENCY"})
    compile_s = time.perf_counter() - t0
    req = compiled.create_infer_request()
    data = {i: np.random.rand(*[int(d) for d in inp.shape]).astype(np.float32) * 255 for i, inp in enumerate(compiled.inputs)}
    for _ in range(20):                                   # warm-up
        req.infer(data)
    times = []
    for _ in range(runs):
        t = time.perf_counter()
        req.infer(data)
        times.append((time.perf_counter() - t) * 1000)
    return statistics.median(times), float(np.percentile(times, 95)), compile_s


def bench_llm(devices):
    path = HERE / "models" / "llm"
    if not (path / "openvino_model.xml").exists():
        print("  (no LLM downloaded: run download_models.py --genai)")
        return []
    import openvino_genai as ov_genai
    rows = []
    for d in devices:
        try:
            t = time.perf_counter()
            pipe = ov_genai.LLMPipeline(str(path), d, CACHE_DIR=str(HERE / ".ovcache" / "llm"))
            load = time.perf_counter() - t
            n, first = [0], [None]
            def streamer(_s):
                if first[0] is None:
                    first[0] = time.perf_counter()
                n[0] += 1
                return False
            cfg = ov_genai.GenerationConfig(); cfg.max_new_tokens = 64; cfg.min_new_tokens = 64
            t0 = time.perf_counter()
            pipe.generate("Write a short story about a rescue boat in a storm.", cfg, streamer)
            t1 = time.perf_counter()
            ft = (first[0] - t0) * 1000
            tps = (n[0] - 1) / max(1e-3, t1 - first[0])
            rows.append((d, ft, tps, load))
            print(f"  LLM {d:4s} first token {ft:6.0f} ms   {tps:5.1f} tokens/s   (load {load:.1f} s)")
            del pipe
        except Exception as e:
            rows.append((d, None, None, None))
            print(f"  LLM {d:4s} not supported: {str(e).splitlines()[0][:80]}")
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=300)
    ap.add_argument("--llm", action="store_true", help="also benchmark Leela's radio LLM on each device (slow)")
    args = ap.parse_args()
    core = ov.Core()
    devices = [d for d in ("NPU", "GPU", "CPU") if d in core.available_devices]
    names = {d: core.get_property(d, "FULL_DEVICE_NAME") for d in devices}
    print(f"OpenVINO {ov.get_version()}")
    for d in devices:
        print(f"  {d}: {names[d]}")
    rows = []
    for m in MODELS:
        xml = HERE / "models" / f"{m}.xml"
        if not xml.exists():
            print(f"  (skipping {m}: not downloaded)")
            continue
        for d in devices:
            try:
                med, p95, comp = bench(core, xml, d, args.runs)
                rows.append((m, d, med, p95, 1000 / med, comp))
                print(f"  {m:32s} {d:4s} median {med:6.2f} ms   p95 {p95:6.2f} ms   {1000 / med:7.0f} inferences/s")
            except Exception as e:
                rows.append((m, d, None, None, None, None))
                print(f"  {m:32s} {d:4s} not supported: {str(e).splitlines()[0][:80]}")

    llm_rows = bench_llm(devices) if args.llm else []
    lines = [
        "# Last Light: OpenVINO benchmark on this Intel AI PC", "",
        f"- Date: {datetime.datetime.now():%Y-%m-%d %H:%M}",
        f"- OpenVINO: {ov.get_version()}",
        f"- OS: {platform.system()} {platform.release()}", "",
        "| Device | Full name |", "| --- | --- |", *[f"| {d} | {names[d]} |" for d in devices], "",
        f"Median and 95th-percentile latency over {args.runs} inferences per model (single request, latency hint).", "",
        "| Model | Device | Median (ms) | p95 (ms) | Inferences/s |", "| --- | --- | --- | --- | --- |",
    ]
    for m, d, med, p95, ips, _ in rows:
        lines.append(f"| {m} | {d} | {med:.2f} | {p95:.2f} | {ips:.0f} |" if med else f"| {m} | {d} | not supported | | |")
    if llm_rows:
        lines += ["", "Leela's radio LLM (OpenVINO GenAI), 64 new tokens:", "",
                  "| Device | First token (ms) | Tokens/s | Load (s) |", "| --- | --- | --- | --- |"]
        lines += [f"| {d} | {ft:.0f} | {tps:.1f} | {ld:.1f} |" if tps else f"| {d} | not supported | | |" for d, ft, tps, ld in llm_rows]
    out = HERE / "benchmark_results.md"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\nSaved {out}")


if __name__ == "__main__":
    main()
