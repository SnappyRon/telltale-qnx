"""Retime the v4 evidence and add editorial labels in empty space only."""
import json
import subprocess

import numpy as np

from build_v6 import FF, OUT, run
from timeline_v72 import BODY, CARD, CHECK, END, frame

# Local frame in the 25 fps evidence panel -> presentation seconds.
# The endpoints bracket holds. Interior anchors fix the first changed frame,
# including the simultaneous console and mode change at gate frame 120.
CUTS = {
    'live': [(0,BODY),(60,43.44)],
    'processes': [(0,43.44),(130,49.12)],
    'paths': [(0,49.12),(110,53.08)],
    'inputs': [(0,53.08),(125,56.32)],
    'findings': [(0,56.32),(40,60.28),(80,62.60),(82,62.68),(138,66.00)],
    'block': [(0,66.00),(75,70.36),(137,73.44)],
    'unfollow': [(0,73.44),(46,75.00),(275,82.08)],
    'retry': [(0,82.08),(109,85.16),(154,86.32),(194,87.48),(249,88.64),(300,89.48)],
    'pulse': [(0,89.48),(84,94.16),(165,99.72)],
    'timings': [(0,99.72),(105,101.96),(235,104.16)],
    'cutoff': [(0,104.16),(150,108.32)],
    'death': [(0,108.32),(105,110.88),(220,114.96)],
    'restored': [(0,114.96),(180,122.40)],
    'request': [(0,122.40),(25,126.00),(100,127.60)],
    'gate': [(0,127.60),(12,128.68),(120,132.00),(130,133.44),(300,136.24)],
    'verify': [(0,136.24),(200,139.12)],
    'copy': [(0,139.12),(14,139.68),(120,142.96)],
    'compare': [(0,142.96),(155,148.92)],
    'reject': [(0,148.92),(100,158.80)],
    'gemini': [(0,149.92),(275,160.92)],
    'proof': [(0,160.92),(150,CARD)],
}
# Full-size amber outlines, always in the margins outside the text.
FOCUS = [
    ('retry',85.52,86.80,(1340,372,522,148)),
    ('pulse',94.16,96.36,(338,712,1184,70)),
    ('timings',101.48,102.76,(242,684,436,120)),
    ('restored',116.08,117.40,(1414,374,154,152)),
    ('restored',117.44,118.72,(248,298,444,80)),
]

# Native panel frames. Text lives only in measured gaps between the captured rows.
NOTES = [
    ('timings',0,235,(1090,842,460,46),'1320|865|27|BAD0E1|this run · QEMU, emulated'),
    ('gate',120,300,(1420,240,444,26),'1642|252|21|FFB556|the in-car tool runs as user 205'),
    ('gate',0,120,(1516,380,100,28),'1566|394|21|BAD0E1|(UTC)'),
    ('gate',120,300,(1516,408,100,28),'1566|422|21|BAD0E1|(UTC)'),
]

V4 = OUT/'v4'
W,H = 1920,1080
RAIL = 922
SIZE = W*H*3//2
# Native coordinates in the accepted example. The next word begins at x=820.
AI_RECT = (700,392,116,44)


def planes(data, height=H):
    luma = W*height
    uv = luma//4
    return (data[:luma].reshape(height,W), data[luma:luma+uv].reshape(height//2,W//2),
            data[luma+uv:].reshape(height//2,W//2))


def decode(name):
    raw = subprocess.check_output([*FF,'-xerror','-i',V4/f'{name}.mp4',
        '-pix_fmt','yuv420p','-f','rawvideo','-'])
    movie = np.frombuffer(raw,np.uint8).reshape(-1,SIZE)
    assert len(movie)==CUTS[name][-1][0], name
    return movie


def motion(movie):
    # Inspect only the evidence area. Ignore the old subtitles and tolerate
    # small codec noise on a repeated still. Protect changes in any plane.
    peaks = np.zeros(len(movie),dtype=np.int16)
    prev = None
    for k,src in enumerate(movie):
        current = [p[:920//scale] for p,scale in zip(planes(src),(1,2,2))]
        if k:
            peaks[k] = max(int(np.max(np.abs(p.astype(np.int16)-q))) for p,q in zip(current,prev))
        prev = current
    return peaks


def remap(name, peaks):
    # Distribute any trims proportionally over runs of still frames only.
    # Never skip a changed state or interpolate the values on the dashboard.
    anchors = [(k,frame(at)) for k,at in CUTS[name]]
    chosen = []
    for (a,start),(b,end) in zip(anchors,anchors[1:]):
        assert len(chosen)==start-anchors[0][1]
        duration=end-start
        segment=peaks[a:b]
        changes=np.flatnonzero(segment>8)
        fixed=np.unique(np.r_[0,changes,len(segment)-1])
        spare=np.setdiff1d(np.arange(len(segment)),fixed)
        if duration<len(segment):
            n=duration-len(fixed)
            assert n>=0,(name,a,b,duration,len(fixed))
            extra=spare[((np.arange(n)+.5)*len(spare)/max(n,1)).astype(int)]
            chosen.extend(a+np.sort(np.r_[fixed,extra]))
        else:
            # Lengthen the quietest part of this hold, before the movement.
            n=duration-len(segment)
            if not len(spare):
                # Let the incoming dashboard fade finish before holding the
                # settled console. Never freeze its dark first frame.
                spare=np.array([len(segment)-1])
            runs=np.split(spare,np.flatnonzero(np.diff(spare)>1)+1)
            still=max(runs,key=len)
            extra=np.full(n,still[len(still)//2])
            chosen.extend(a+np.sort(np.r_[np.arange(len(segment)),extra]))
    kept=np.array(chosen,dtype=int)
    assert (np.diff(kept)>=0).all() and set(np.flatnonzero(peaks>8))<=set(kept)
    for k,at in anchors[:-1]:
        assert kept[at-anchors[0][1]]==k
    return kept


def solid():
    data=subprocess.check_output([*FF,'-f','lavfi','-i','color=c=0x0B0E11:s=1920x1080:r=25',
        '-frames:v','1','-pix_fmt','yuv420p','-f','rawvideo','-'])
    return np.frombuffer(data,np.uint8)


def graphics(items):
    renderer=CHECK/'type'
    run(renderer,'endcard','github.com/SnappyRon/telltale-qnx',CHECK/'card.png')
    card=np.frombuffer(subprocess.check_output([*FF,'-i',CHECK/'card.png',
        '-vf','scale=out_color_matrix=bt709:out_chroma_loc=center,format=yuv420p',
        '-frames:v','1','-f','rawvideo','-']),np.uint8)
    base=solid()
    rails={}
    for cue in items:
        if cue['end']<=frame(BODY):
            continue
        png=CHECK/f"cap-{cue['id']:02}.png"
        run(renderer,'caption','bottom',png,*cue['lines'])
        # v4 uses a dedicated 158-pixel rail. A fresh matte removes its
        # old lettering, including across the handoff and the proof fade.
        raw=subprocess.check_output([*FF,'-f','lavfi','-i','color=c=0x0B0E11:s=1920x1080:r=25',
            '-i',png,'-filter_complex',f'overlay,crop={W}:{H-RAIL}:0:{RAIL}',
            '-frames:v','1','-pix_fmt','yuv420p','-f','rawvideo','-'])
        label=planes(np.frombuffer(raw,np.uint8),H-RAIL)
        for n in range(max(frame(BODY),cue['first']),cue['end']):
            assert n not in rails
            rails[n]=label
    empty=[p[RAIL//k:] for k,p in zip((1,2,2),planes(base))]
    return rails,empty,base,card


def notes():
    # Only blend where the type has coverage. Work in native 4:2:0 planes
    # so the console and the timing card are never resampled.
    for i,(name,a,b,box,text) in enumerate(NOTES):
        x,y,w,h=box
        png=CHECK/f'note-{i}.png'
        run(CHECK/'type','plate','',png,text)
        raw=subprocess.check_output([*FF,'-i',png,'-vf','format=yuva420p',
            '-frames:v','1','-f','rawvideo','-'])
        array=np.frombuffer(raw,np.uint8)
        matte=array[SIZE:].reshape(H,W)
        assert matte[110:].sum()==matte[y:y+h,x:x+w].sum()>0, text
        alpha=matte[y:y+h,x:x+w].astype(np.float32)/255
        chroma=alpha.reshape(h//2,2,w//2,2).mean(axis=(1,3))
        patches=[]
        for k,plane,mask in zip((1,2,2),planes(array[:SIZE]),(alpha,chroma,chroma)):
            region=np.s_[y//k:(y+h)//k,x//k:(x+w)//k]
            patches.append((region,plane[region].copy(),mask))
        yield name,a,b,patches


def annotate(data,name,k,labels):
    for shot,a,b,patches in labels:
        if shot==name and a<=k<b:
            for i,(plane,(region,ink,mask)) in enumerate(zip(planes(data),patches)):
                before=plane[region]
                if i==0:
                    assert before.max()<50,(name,k,region,before.max())
                before[:]=np.rint(before*(1-mask)+ink*mask)


def focus(data,name,n):
    for shot,a,b,(x,y,w,h) in FOCUS:
        if name==shot and frame(a)<=n<frame(b):
            for p,q,ink in zip(planes(data),(1,2,2),(175,76,165)):
                outline=p[y//q:(y+h)//q,x//q:(x+w)//q]
                width=4//q
                if q==1:
                    # A dashboard state change can move a whole row. Protect
                    # its text even if the emphasis moves to a different cue.
                    assert max(outline[:width].max(),outline[-width:].max(),
                               outline[:,:width].max(),outline[:,-width:].max())<50,(name,n)
                outline[:width]=outline[-width:]=ink
                outline[:,:width]=outline[:,-width:]=ink


def ai_panel():
    # Use the original v4 plate renderer, matte and label style. Match the
    # right edge of the old word at x=810 to keep the space before "answer".
    png=CHECK/'ai.png'
    run(CHECK/'type','plate','',png,'798|414|33|62DFA0|AI')
    raw=subprocess.check_output([*FF,'-f','lavfi','-i','color=c=0x0B0E11:s=1920x1080:r=25',
        '-i',png,'-filter_complex','overlay','-frames:v','1','-pix_fmt','yuv420p','-f','rawvideo','-'])
    x,y,w,h=AI_RECT
    assert not any(v%2 for v in AI_RECT)  # Include whole 4:2:0 chroma samples.
    return [p[y//k:(y+h)//k,x//k:(x+w)//k].copy()
            for k,p in zip((1,2,2),planes(np.frombuffer(raw,np.uint8)))]


def settle(n):
    t=np.clip((n-frame(CUTS['reject'][-1][1]))/20,0,1)
    return t*t*(3-2*t)


def answer_offset(n):
    return 212-2*round(106*settle(n))


def examples(dst,rejected,accepted,n,panel):
    # Keep both examples for comparison. Release the rejected example on
    # "only approved wording" and centre the accepted synthetic summary.
    offset=answer_offset(n)
    pipe_y=128+2*round(47*settle(n))
    for i,(k,p) in enumerate(zip((1,2,2),planes(dst))):
        def strip(src,y1,y2,y):
            q=planes(src)[i]
            p[y//k:(y+y2-y1)//k] = q[y1//k:y2//k]
        header=rejected if accepted is None else accepted
        strip(header,0,102,0)
        strip(header,222,348,pipe_y)
        if rejected is not None:
            strip(rejected,454,750,266)
        if accepted is not None:
            strip(accepted,382,678,382+offset)
            # Apply at native resolution in the shared body before any upscale.
            x,y,w,h=AI_RECT
            y+=offset
            p[y//k:(y+h)//k,x//k:(x+w)//k]=panel[i]


def render(items,command):
    rails,empty,base,card=graphics(items)
    labels=list(notes())
    log={}
    next_frame=frame(BODY)
    with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
        def emit(n,data):
            nonlocal next_frame
            assert next_frame==n, (next_frame,n)
            for plane,k,strip in zip(planes(data),(1,2,2),rails.get(n,empty)):
                plane[RAIL//k:]=strip
            encoder.stdin.write(data)
            next_frame+=1
        def panel(name):
            movie=decode(name)
            peaks=motion(movie)
            idx=remap(name,peaks)
            start=frame(CUTS[name][0][1])
            removed=np.setdiff1d(np.arange(len(movie)),idx)
            log[name]=dict(first=start,indices=idx.tolist(),count=len(movie),
                           max_dropped_delta=int(peaks[removed].max(initial=0)))
            print(name,start,len(movie),'->',len(idx),log[name]['max_dropped_delta'],flush=True)
            return movie,idx,start
        for name in CUTS:
            if name=='reject':
                rejected,rdx,begin=panel(name)
            elif name=='gemini':
                accepted,adx,start=panel(name)
                cover=ai_panel()
                for n in range(begin,start+len(adx)):
                    data=base.copy()
                    prev=rejected[rdx[n-begin]] if n<begin+len(rdx) else None
                    new=accepted[adx[n-start]] if n>=start else None
                    examples(data,prev,new,n,cover)
                    emit(n,data)
                del rejected,accepted
            else:
                movie,idx,start=panel(name)
                for n,k in enumerate(idx,start):
                    data=movie[k].copy()
                    annotate(data,name,k,labels)
                    focus(data,name,n)
                    emit(n,data)
                del movie
        for n in range(frame(CARD),frame(END)):
            a=min(1,(n-frame(CARD)+1)/12)
            data=card.copy() if a==1 else np.rint(base*(1-a)+card*a).astype(np.uint8)
            emit(n,data)
        encoder.stdin.close()
    assert encoder.returncode==0 and next_frame==frame(END)
    (CHECK/'frames.json').write_text(json.dumps(log,indent=2))
