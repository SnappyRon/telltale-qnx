#!/usr/bin/env python3
"""Cue-driven voice placement (VIDEO-REVIEW-v2.md Fix #1).

Splits each beat's voice file at sentence pauses (silencedetect=n=-40dB:d=0.25),
places each sentence clip at max(0, cue_start - 0.3 s) via adelay (giving J-cuts),
mixes with amix=normalize=0, and runs two-pass loudnorm (I=-16 LUFS, TP=-1.5 dB, LRA=11).

Also provides --test-dummy to verify placement drift and loudness with synthetic
TTS-free tone bursts before real voice recordings arrive.
"""

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
        text=True,
    ).strip()
    return float(out) if out else 0.0


def find_vo(vo_dir: Path, beat_num: int) -> Path | None:
    pad = f"{beat_num:02d}"
    for name in (
        f"beat-{beat_num}.m4a",
        f"beat-{pad}.m4a",
        f"beat-{beat_num}.wav",
        f"beat-{pad}.wav",
        f"beat-{beat_num}.mp3",
    ):
        p = vo_dir / name
        if p.is_file():
            return p
    return None


def detect_speech_segments(wav_path: Path, dur: float) -> list[tuple[float, float]]:
    """Use ffmpeg silencedetect to find speech intervals separated by >=0.25 s pauses."""
    res = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(wav_path), "-af", "silencedetect=n=-40dB:d=0.25", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    silences: list[tuple[float, float]] = []
    cur_start: float | None = None
    for line in res.stderr.splitlines():
        m_s = re.search(r"silence_start:\s*([0-9.]+)", line)
        m_e = re.search(r"silence_end:\s*([0-9.]+)", line)
        if m_s:
            cur_start = float(m_s.group(1))
        elif m_e and cur_start is not None:
            silences.append((cur_start, float(m_e.group(1))))
            cur_start = None
    if cur_start is not None:
        silences.append((cur_start, dur))

    speech: list[tuple[float, float]] = []
    t = 0.0
    for s0, s1 in silences:
        if s0 - t >= 0.15:
            speech.append((t, s0))
        t = max(t, s1)
    if dur - t >= 0.15:
        speech.append((t, dur))
    return speech or [(0.0, dur)]


def map_segments_to_cues(segments: list[tuple[float, float]], n_cues: int) -> list[tuple[float, float]]:
    """Map detected speech segments to exactly n_cues intervals (merge shortest gaps or split longest)."""
    segs = list(segments)
    while len(segs) > n_cues:
        # Merge the pair separated by the smallest silence gap
        best_i = min(range(len(segs) - 1), key=lambda i: segs[i + 1][0] - segs[i][1])
        segs[best_i] = (segs[best_i][0], segs[best_i + 1][1])
        segs.pop(best_i + 1)
    while len(segs) < n_cues:
        # Split the longest segment in half
        best_i = max(range(len(segs)), key=lambda i: segs[i][1] - segs[i][0])
        a, b = segs[best_i]
        mid = (a + b) / 2.0
        segs[best_i : best_i + 1] = [(a, mid), (mid, b)]
    return segs


def run_loudnorm_two_pass(raw_wav: Path, out_m4a: Path) -> dict:
    p1 = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(raw_wav), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p1.stderr, re.S)
    if m:
        d = json.loads(m.group(0))
        ln = (
            f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={d['input_i']}:measured_TP={d['input_tp']}:"
            f"measured_LRA={d['input_lra']}:measured_thresh={d['input_thresh']}:offset={d['target_offset']}:linear=true"
        )
    else:
        ln = "loudnorm=I=-16:TP=-1.5:LRA=11"
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw_wav), "-af", ln, "-ar", "48000", "-ac", "2", "-c:a", "aac", "-b:a", "192k", str(out_m4a)],
        check=True,
    )
    # Measure final output loudness with ebur128
    p2 = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(out_m4a), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    i_m = re.search(r"I:\s*(-?[0-9.]+)\s*LUFS", p2.stderr)
    tp_m = re.search(r"Peak:\s*(-?[0-9.]+)\s*dBFS", p2.stderr)
    return {
        "integrated_lufs": float(i_m.group(1)) if i_m else -70.0,
        "true_peak_dbfs": float(tp_m.group(1)) if tp_m else -70.0,
    }


def build_aligned_audio(cues: list[dict], vo_dir: Path, total_dur: float, out_m4a: Path, work: Path) -> dict:
    by_beat: dict[int, list[dict]] = {}
    for c in cues:
        by_beat.setdefault(int(c["beat"]), []).append(c)

    placed_clips: list[tuple[Path, float]] = []
    max_drift_ms = 0.0
    vo_beats_found = 0

    for beat_num in sorted(by_beat):
        vfile = find_vo(vo_dir, beat_num)
        if not vfile:
            continue
        vo_beats_found += 1
        beat_cues = by_beat[beat_num]

        # 1. Trim lead & tail silence (1 s padding from recording guide) + highpass 80 Hz
        trimmed = work / f"vo-trim-{beat_num}.wav"
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(vfile),
                "-af", "highpass=f=80,silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=48000,aformat=channel_layouts=stereo",
                str(trimmed),
            ],
            check=True,
        )
        tdur = probe_duration(trimmed)
        speech_segs = detect_speech_segments(trimmed, tdur)
        mapped = map_segments_to_cues(speech_segs, len(beat_cues))

        for idx, ((s0, s1), cue) in enumerate(zip(mapped, beat_cues)):
            target_start = max(0.0, float(cue["start"]) - 0.3)
            # Available slot until next cue (or beat end)
            slot_end = float(beat_cues[idx + 1]["start"]) - 0.15 if idx + 1 < len(beat_cues) else float(cue["end"]) + 0.35
            avail = max(0.5, slot_end - target_start)
            seg_dur = max(0.1, s1 - s0)
            tempo = 1.0
            if seg_dur > avail:
                tempo = min(1.08, seg_dur / avail)
            out_clip = work / f"vo-b{beat_num}-c{idx}.wav"
            final_dur = min(avail, seg_dur / tempo)
            af_parts = [f"atrim={s0:.3f}:{s1:.3f}", "asetpts=PTS-STARTPTS"]
            if tempo > 1.001:
                af_parts.append(f"atempo={tempo:.4f}")
            af_parts.append("afade=t=in:st=0:d=0.01")
            af_parts.append(f"afade=t=out:st={max(0.0, final_dur - 0.012):.3f}:d=0.01")
            af_parts.append(f"atrim=0:{final_dur:.3f}")
            subprocess.run(
                ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(trimmed), "-af", ",".join(af_parts), str(out_clip)],
                check=True,
            )
            delay_ms = round(target_start * 1000.0)
            actual_start = delay_ms / 1000.0
            drift_ms = abs(actual_start - target_start) * 1000.0
            max_drift_ms = max(max_drift_ms, drift_ms)
            placed_clips.append((out_clip, actual_start))

    if not placed_clips:
        # Silent 48 kHz stereo AAC matching exact video duration
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={total_dur:.3f}",
                "-c:a", "aac", "-b:a", "192k", str(out_m4a),
            ],
            check=True,
        )
        return {"vo_beats_found": 0, "placed_cues": 0, "max_drift_ms": 0.0, "integrated_lufs": -70.0, "true_peak_dbfs": -70.0}

    # Mix all delayed sentence clips onto a total_dur silent bed (normalize=0 preserves relative levels)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={total_dur:.3f}",
    ]
    filters = []
    mix_ins = ["[0:a]"]
    for i, (clip_path, start_s) in enumerate(placed_clips, start=1):
        cmd.extend(["-i", str(clip_path)])
        ms = int(round(start_s * 1000))
        filters.append(f"[{i}:a]adelay={ms}|{ms}[a{i}]")
        mix_ins.append(f"[a{i}]")
    filters.append(f"{''.join(mix_ins)}amix=inputs={len(mix_ins)}:duration=first:normalize=0,atrim=0:{total_dur:.3f}[mix]")

    raw_wav = work / "aligned_mix.wav"
    cmd.extend(["-filter_complex", ";".join(filters), "-map", "[mix]", "-c:a", "pcm_s16le", str(raw_wav)])
    subprocess.run(cmd, check=True)

    loud = run_loudnorm_two_pass(raw_wav, out_m4a)
    return {
        "vo_beats_found": vo_beats_found,
        "placed_cues": len(placed_clips),
        "max_drift_ms": round(max_drift_ms, 2),
        **loud,
    }


def test_dummy(cues_path: Path, total_dur: float) -> None:
    """Generate synthetic TTS-free tone bursts with 1 s lead/tail + 0.4 s pauses, run full alignment + loudnorm."""
    cues = json.loads(cues_path.read_text())
    by_beat: dict[int, list[dict]] = {}
    for c in cues:
        by_beat.setdefault(int(c["beat"]), []).append(c)

    with tempfile.TemporaryDirectory(prefix="telltale-vo-test.") as td:
        work = Path(td)
        vo_dir = work / "dummy-vo"
        vo_dir.mkdir()
        for beat_num, bcues in sorted(by_beat.items()):
            # Build: 1.0s silence + (tone for each cue separated by 0.4s silence) + 1.0s silence
            parts = []
            sil1 = work / f"sil1-{beat_num}.wav"
            sil_gap = work / f"silg-{beat_num}.wav"
            subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=1.0", str(sil1)], check=True)
            subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=0.4", str(sil_gap)], check=True)
            parts.append(sil1)
            for idx, c in enumerate(bcues):
                # Synthetic sentence duration = 70% of cue window (realistic read with spare time)
                sd = max(0.8, (float(c["end"]) - float(c["start"])) * 0.72)
                tone = work / f"tone-{beat_num}-{idx}.wav"
                freq = 320 + (beat_num * 30) + (idx * 15)
                subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", f"sine=frequency={freq}:sample_rate=48000:duration={sd:.2f}", "-af", "volume=0.18,aformat=channel_layouts=stereo", str(tone)], check=True)
                parts.append(tone)
                if idx + 1 < len(bcues):
                    parts.append(sil_gap)
            parts.append(sil1)
            lst = work / f"list-{beat_num}.txt"
            lst.write_text("\n".join(f"file '{p}'" for p in parts) + "\n")
            subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst), "-c:a", "aac", "-b:a", "128k", str(vo_dir / f"beat-{beat_num}.m4a")], check=True)

        out_m4a = work / "aligned_test.m4a"
        stats = build_aligned_audio(cues, vo_dir, total_dur, out_m4a, work)
        # Independently verify placed onset times in aligned_test.m4a via silencedetect
        out_wav = work / "aligned_test.wav"
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(out_m4a), str(out_wav)], check=True)
        detected = detect_speech_segments(out_wav, probe_duration(out_wav))
        # Compare each cue's expected onset (cue_start - 0.3) against nearest detected speech start
        onsets = [s[0] for s in detected]
        measured_drifts = []
        for c in cues:
            expected = max(0.0, float(c["start"]) - 0.3)
            nearest = min(onsets, key=lambda t: abs(t - expected))
            measured_drifts.append(abs(nearest - expected) * 1000.0)
        stats["measured_max_onset_drift_ms"] = round(max(measured_drifts), 1)
        stats["detected_segments"] = len(detected)
        print(json.dumps(stats, indent=2))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cues", required=True)
    ap.add_argument("--vo-dir", default="")
    ap.add_argument("--total-dur", type=float, required=True)
    ap.add_argument("--out", default="")
    ap.add_argument("--work", default="")
    ap.add_argument("--test-dummy", action="store_true")
    args = ap.parse_args()

    if args.test_dummy:
        test_dummy(Path(args.cues), args.total_dur)
        return

    cues = json.loads(Path(args.cues).read_text())
    stats = build_aligned_audio(cues, Path(args.vo_dir), args.total_dur, Path(args.out), Path(args.work))
    print(json.dumps(stats))


if __name__ == "__main__":
    main()
