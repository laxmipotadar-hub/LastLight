"""Benchmark the Last Light head-tracking models on every Intel device in this PC.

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
MODELS = ["face-detection-retail-0004", "head-pose-estimation-adas-0001", "facial-landmarks-35-adas-0002"]


def bench(core, model_path, device, runs):
    model = core.read_model(model_path)
    t0 = time.perf_counter()
    compiled = core.compile_model(model, device, {"PERFORMANCE_HINT": "LATENCY"})
    compile_s = time.perf_counter() - t0
    req = compiled.create_infer_request()
    shape = [int(d) for d in compiled.inputs[0].shape]
    data = np.random.rand(*shape).astype(np.float32) * 255
    for _ in range(20):                                   # warm-up
        req.infer({0: data})
    times = []
    for _ in range(runs):
        t = time.perf_counter()
        req.infer({0: data})
        times.append((time.perf_counter() - t) * 1000)
    return statistics.median(times), float(np.percentile(times, 95)), compile_s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=300)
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
            raise SystemExit(f"Missing {xml}. Run: python intel/download_models.py")
        for d in devices:
            try:
                med, p95, comp = bench(core, xml, d, args.runs)
                rows.append((m, d, med, p95, 1000 / med, comp))
                print(f"  {m:32s} {d:4s} median {med:6.2f} ms   p95 {p95:6.2f} ms   {1000 / med:7.0f} inferences/s")
            except Exception as e:
                rows.append((m, d, None, None, None, None))
                print(f"  {m:32s} {d:4s} not supported: {str(e).splitlines()[0][:80]}")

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
    out = HERE / "benchmark_results.md"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\nSaved {out}")


if __name__ == "__main__":
    main()
