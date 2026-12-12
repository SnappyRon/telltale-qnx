#!/usr/bin/env python3
"""Generate Beat 0 (10.5 s illustrated cold open, 1920x1080, 25 fps, bt709).

Uses only original ffmpeg lavfi shapes + render_graphics.swift text overlays.
No logos, brands, real maps, real places, people or OS notifications.
"""

import subprocess
import sys
from pathlib import Path


def build_beat0(renderer: Path, work: Path, out_mp4: Path, dur: float = 10.5) -> None:
    lbl_png = work / "b0_label.png"
    src_png = work / "b0_source.png"
    shotb_png = work / "b0_shotb.png"
    shotc_png = work / "b0_shotc.png"
    subprocess.run([str(renderer), "coldopen", "label", str(lbl_png)], check=True)
    subprocess.run([str(renderer), "coldopen", "source", str(src_png)], check=True)
    subprocess.run([str(renderer), "coldopen", "shotb", str(shotb_png)], check=True)
    subprocess.run([str(renderer), "coldopen", "shotc", str(shotc_png)], check=True)

    # Piecewise car path (smoothstep per leg):
    #   Leg 1 (0..2.2 s): x 200 -> 760, y = 540
    #   Leg 2 (2.2..4.2 s): x = 760, y 540 -> 220
    #   Leg 3 (4.2..6.5 s): x 760 -> 1320, y = 220 (then holds at 760,220 for Shot C elbow diagram)
    def smooth_x(t_expr: str) -> str:
        p1 = f"clip(({t_expr})/2.2,0,1)"
        e1 = f"({p1}*{p1}*(3-2*{p1}))"
        p3 = f"clip((({t_expr})-4.2)/2.3,0,1)"
        e3 = f"({p3}*{p3}*(3-2*{p3}))"
        return f"if(lt({t_expr},2.2),200+560*{e1},if(lt({t_expr},4.2),760,if(lt({t_expr},6.5),760+560*{e3},760)))"

    def smooth_y(t_expr: str) -> str:
        p2 = f"clip((({t_expr})-2.2)/2.0,0,1)"
        e2 = f"({p2}*{p2}*(3-2*{p2}))"
        return f"if(lt({t_expr},2.2),540,if(lt({t_expr},4.2),540-320*{e2},220))"

    car_x = smooth_x("t")
    car_y = smooth_y("t")
    fol_x = smooth_x("max(0,t-1.2)")
    fol_y = smooth_y("max(0,t-1.2)")

    # Dotted amber trail squares along the path during Shot B (3.5..6.5 s)
    trail_boxes = []
    for k in range(10):
        px = 260 + k * 52
        t_on = 3.5 + k * 0.14
        trail_boxes.append(f"drawbox=x={px}:y=537:w=7:h=7:color=0xF5A623@0.85:t=fill:enable='between(t,{t_on:.2f},6.5)'")
    for k in range(5):
        py = 490 - k * 56
        t_on = 4.9 + k * 0.14
        trail_boxes.append(f"drawbox=x=757:y={py}:w=7:h=7:color=0xF5A623@0.85:t=fill:enable='between(t,{t_on:.2f},6.5)'")
    # Dashed pings from car to App server (x 1350..1600, y=220) in Shot B
    for k in range(6):
        px = 1350 + k * 42
        trail_boxes.append(f"drawbox=x={px}:y=218:w=16:h=4:color=0xF5A623@0.9:t=fill:enable='between(t,{3.8 + k*0.18:.2f},6.5)'")
    trail_str = ",".join(trail_boxes)

    fc = (
        # Base dark grid + 3 orthogonal roads + Shot B trail + Shot C dim (65% black)
        f"[0:v]drawgrid=w=160:h=160:t=1:c=0x161C23,"
        f"drawbox=x=0:y=532:w=1920:h=16:color=0x232B34:t=fill,"
        f"drawbox=x=752:y=0:w=16:h=1080:color=0x232B34:t=fill,"
        f"drawbox=x=0:y=212:w=1920:h=16:color=0x232B34:t=fill,"
        f"{trail_str},"
        f"drawbox=x=0:y=0:w=1920:h=1080:color=0x0B0E11@0.68:t=fill:enable='gte(t,6.5)'[map];"
        # Expanding ping ring (once per second, 0..6.5 s)
        f"[1:v]format=rgba,geq=r=92:g=200:b=255:a='220*(lte(abs(hypot(X-120,Y-120)-mod(T,1)*105),3))*(1-mod(T,1))'[ring];"
        # White car dot (32x32)
        f"[2:v]format=rgba,geq=r=245:g=247:b=250:a='255*lte(hypot(X-16,Y-16),13)'[car];"
        # Amber follower dot (32x32, active 3.5..6.5 s)
        f"[3:v]format=rgba,geq=r=245:g=166:b=35:a='240*lte(hypot(X-16,Y-16),12)'[fol];"
        # Composite ring, follower, car
        f"[map][ring]overlay=x='{car_x}-120':y='{car_y}-120':enable='lt(t,6.5)'[m1];"
        f"[m1][fol]overlay=x='{fol_x}-16':y='{fol_y}-16':enable='between(t,3.5,6.5)'[m2];"
        f"[m2][car]overlay=x='{car_x}-16':y='{car_y}-16'[m3];"
        # Shot B overlay (App server box, 3.6..6.4 s)
        f"[m3][6:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,3.6,6.4)'[m4];"
        # Shot C overlay (2 recipient boxes + amber branch to title, fade in 6.5..6.8 s)
        f"[7:v]loop=loop=-1:size=1:start=0,setpts=PTS-STARTPTS,fps=25,format=rgba,fade=t=in:st=6.5:d=0.3:alpha=1[c_fade];"
        f"[m4][c_fade]overlay=0:0:shortest=1:enable='gte(t,6.5)'[m5];"
        # Plain-text NYT source tag (0.5 s to end of Beat 0)
        f"[m5][5:v]overlay=0:0:eof_action=repeat:shortest=0:enable='between(t,0.5,9.8)'[m6];"
        # Persistent top-left ILLUSTRATION label (0..9.8 s)
        f"[m6][4:v]overlay=0:0:eof_action=repeat:shortest=0:enable='lt(t,9.8)',setsar=1[v]"
    )

    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "lavfi", "-i", f"color=c=0x0B0E11:s=1920x1080:r=25:d={dur}",
            "-f", "lavfi", "-i", f"color=c=black@0.0:s=240x240:r=25:d={dur}",
            "-f", "lavfi", "-i", f"color=c=black@0.0:s=32x32:r=25:d={dur}",
            "-f", "lavfi", "-i", f"color=c=black@0.0:s=32x32:r=25:d={dur}",
            "-i", str(lbl_png),
            "-i", str(src_png),
            "-i", str(shotb_png),
            "-i", str(shotc_png),
            "-filter_complex", fc,
            "-map", "[v]", "-t", str(dur),
            "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "25",
            "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
            "-an", str(out_mp4),
        ],
        check=True,
    )


if __name__ == "__main__":
    build_beat0(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), float(sys.argv[4]) if len(sys.argv) > 4 else 10.5)
