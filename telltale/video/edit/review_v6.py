#!/usr/bin/env python3
"""Check the original v6 cut or the subtitled v6.2 deliveries (--story)."""
import argparse
import json
import shutil
import subprocess

from build_v6 import FF,FPS,HERE,OUT,PREVIEW,SILENT,STEM,STILLS,W,check,probe,run
from review_v4 import BEATS

TICKS = [(i*FPS+1)//2 for i in range(55)]
KEYS = {'beat-0':55,'wow-xray':225,'wow-gate':470,'mode-unfollow':504,
        'wow-unfollow':515,'retry':570,'match-before':599,'wow-match':600,
        'surround-last':674,'first-live':675,'endcard':4375}
KEYS.update({f'beat-{i}':round((BEATS[i]+7)*FPS) for i in range(1,10)})


def video_packets(file):
    out = subprocess.check_output(['ffprobe','-v','error','-select_streams','v',
         '-show_packets','-show_entries','packet=pts_time,size,data_hash','-show_data_hash',
         'sha256','-of','json',file])
    return sorted(json.loads(out)['packets'],key=lambda packet:float(packet['pts_time']))


def verify(story=None):
    movies = (story.SILENT,story.SFX,story.TEMP) if story else (SILENT,PREVIEW)
    packet_lists = []
    for f in movies:
        check(f,4450)
        info = probe(f)
        video,audio = info['streams']
        assert float(info['format']['duration']) == float(video['duration']) == 178
        assert audio['codec_name']=='aac' and int(audio['sample_rate'])==48000 and audio['channels']==2
        assert abs(float(audio['duration'])-178)<.001
        print(f.name,'duration',info['format']['duration'],'container bps',info['format']['bit_rate'])
        packets = video_packets(f)
        assert len(packets)==4450 and all(float(p['pts_time'])==i/25 for i,p in enumerate(packets))
        packet_lists.append(packets)
        opening = sum(int(p['size']) for p in packets[:675])*8/27e6
        print('Opening Mbit/s',round(opening,3))
        assert opening>=25
    assert all(packets == packet_lists[0] for packets in packet_lists[1:])
    # The concat demuxer repeats SPS/PPS on keyframes. Compare decoded pixels
    # against the upscaled reference instead of comparing codec headers.
    def decoded(file,start):
        output = subprocess.check_output([*FF,'-xerror','-ss',str(start),'-i',file,
            '-map','0:v:0','-fps_mode','passthrough','-f','framemd5','-'],text=True)
        return [line.split(',')[-1] for line in output.splitlines() if not line.startswith('#')]
    if story:
        assert packet_lists[0][675:4150] == video_packets(SILENT)[675:4150]
        assert decoded(story.STORY/'closing.mp4',0)==decoded(movies[0],166)
    else:
        reference = decoded(W/'body.mp4',0)
        assert len(reference)==3775 and reference==decoded(SILENT,27)
    frames = json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v',
        '-show_frames','-show_entries','frame=pts_time,color_space,color_primaries,color_transfer,'
        'chroma_location','-of','json',movies[0]]))['frames']
    assert len(frames)==4450
    for n,frame in enumerate(frames):
        assert float(frame['pts_time'])==n/FPS and frame['chroma_location']=='center', (n,frame)
        assert all(frame[k]=='bt709' for k in ['color_primaries','color_transfer','color_space']), (n,frame)
    for f in movies[:2]:
        pcm = subprocess.check_output([*FF,'-xerror','-i',f,'-vn','-f','s16le','-'])
        assert len(pcm)>=178*48000*4
        nonzero = [i for i in range(178) if any(pcm[i*192000:(i+1)*192000])]
        assert nonzero == ([] if f==movies[0] else list(range(27))), nonzero
    assert probe(STEM)['streams'][0]['bits_per_sample']==24
    print('All video tracks, complete body, presentation times, colour and audio windows passed.')


def optical_checks(movie=SILENT,work=W,report_y=1980):
    # Compare the solid cores of reference type to decoded luma, independently
    # of the animated background. Check the whole illustrated frame range.
    def mask(f,x,y,w,h):
        pixels = subprocess.check_output([*FF,'-i',work/f'graphics/g{f:04}.png','-vf',
            f'crop={w}:{h}:{x}:{y},format=rgba','-f','rawvideo','-'])
        return int.from_bytes(bytes(int(g>235 and a>232)
                    for g,a in zip(pixels[1::4],pixels[3::4])),'little')
    def score(bits,m):
        bright = bytes(int(v>172) for v in range(256))
        return (int.from_bytes(bits.translate(bright),'little') & m).bit_count()/m.bit_count()
    def luma(start,num,rect):
        w,h,x,y = rect
        cmd = [*FF,'-ss',str(start/FPS),'-i',movie,'-vf',f'crop={w}:{h}:{x}:{y},extractplanes=y',
               '-an','-frames:v',str(num),'-f','rawvideo','-']
        data = subprocess.check_output(cmd)
        assert len(data)==num*w*h
        for i in range(num):
            yield data[i*w*h:(i+1)*w*h]
    lab = mask(0,110,100,990,72)
    report = mask(225,300,report_y,3240,80)
    live = mask(612,860,214,2120,96)
    assert min(lab.bit_count(),report.bit_count(),live.bit_count())>2000
    label_rect = (990,72,110,100)
    lo = 1
    for m,start,num,rect in [(lab,0,600,label_rect),(report,159,110,(3240,80,300,report_y)),
                             (live,600,75,(2120,96,860,214))]:
        lo = min(lo,min(score(frame,m) for frame in luma(start,num,rect)))
    print('Minimum text mask coverage',round(lo,4))
    assert lo>.96

    # Compare decoded letter brightness with f599 and the empty background.
    # At 25 fps the centre of f612 is 24.50 s. The backing must also be gone.
    strokes = [i for i,v in enumerate(lab.to_bytes(990*72,'little')) if v]
    region = list(luma(599,76,label_rect))
    levels = [sum(frame[i] for i in strokes)/len(strokes) for frame in region]
    dark = levels[-1]
    assert dark<35 and levels[0]>215
    for i in range(12):
        alpha = (levels[i+1]-dark)/(levels[0]-dark)
        assert abs(alpha-(1-(i+0.5)/(FPS*0.5)))<0.025, (600+i,alpha)
    for n,frame in enumerate(region[13:],612):
        assert max(frame)-min(frame)<5, ('illustration residue',n)
    print('Illustration through f599, half-second fade and live title through f674 passed.')


def stills(movie=SILENT,work=W,keys=KEYS):
    STILLS.mkdir(parents=True,exist_ok=True)
    def select(indices):
        return "select='"+'+'.join(f'eq(n,{n})' for n in indices)+"'"
    run(*FF,'-xerror','-i',movie,'-vf',select(TICKS)+
        ',scale=384:216:flags=lanczos,tile=5x11','-frames:v','1',work/'sheet.png')
    run('swiftc','-module-cache-path',OUT/'modules','-O',HERE/'render_graphics.swift','-o',work/'contact')
    run(work/'contact','contact',work/'sheet.png',STILLS/'intro-contact.png',*map(str,TICKS))
    (STILLS/'intro-index.tsv').write_text('sample_s\tframe\tactual_s\n'+''.join(
        f'{i/2:.2f}\t{n}\t{n/25:.2f}\n' for i,n in enumerate(TICKS)))
    indices = sorted(set(keys.values()))
    run(*FF,'-xerror','-i',movie,'-vf',select(indices)+',format=rgb24','-fps_mode','passthrough',
        '-start_number','0',work/'selected-%02d.png')
    for name,n in keys.items():
        file = STILLS/f'{name}.png'
        shutil.copyfile(work/f'selected-{indices.index(n):02}.png',file)
        v = probe(file)['streams'][0]
        assert (v['width'],v['height'])==(3840,2160)
    print(len(TICKS),'contact cells,',len(keys),'stills.')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--story',action='store_true',help='review the three v6.2 exports')
    if parser.parse_args().story:
        import build_v62 as story
        from build_v6 import PYTHON
        verify(story)
        optical_checks(story.SILENT,story.STORY,258)
        run(PYTHON,HERE/'review_story.py')
        indices = {f"sub-{c['id']:02}":(c['first']+c['end'])//2 for c in story.cues()}
        stills(story.SILENT,story.STORY,indices)
    else:
        verify()
        optical_checks()
        stills()
