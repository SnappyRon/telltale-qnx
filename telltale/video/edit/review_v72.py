"""Decode the check cut, verify the locked subtitles and compare to the original takes."""
import json
import os
import subprocess

import numpy as np

from build_v6 import FF, FPS, HERE, probe
from mix_v62 import RATE, meter, read
from mix_v72 import dialogue
from picture_v72 import AI_RECT, CUTS, NOTES, V4, ai_panel, answer_offset, annotate, focus, notes, planes
from review_v6 import video_packets
from timeline_v72 import BODY, CARD, CHECK, END, LIVE, MASTER, PHRASES, STARTS, cues, digest, frame, source

# The evidence, annotation bounds and type layout are specified on the
# capture's 1920 x 1080 grid. Sample the decoded master on that grid too.
GRID='scale=1920:1080:flags=lanczos'


def check_voice(movie):
    audit=json.loads((CHECK/'audio.json').read_text())
    voice=read(CHECK/'voice.wav')
    mix=read(CHECK/'mix.wav')
    effects=read(CHECK/'effects.wav')
    decoded=read(movie)[:len(mix)]
    assert len(mix)==len(voice)==len(decoded)==round(END*RATE)
    assert len(effects)==round(BODY*RATE)
    assert not effects[round(26.64*RATE):round(LIVE*RATE)].any()
    scores=[]
    for i,(clip,t) in enumerate(zip(audit['clips'],STARTS,strict=True)):
        start,end=clip['start'],clip['end']
        raw=dialogue(i)
        assert clip['clip']==source(i).name and digest(source(i))==clip['sha256']
        assert start==round(t*RATE) and len(raw)==end-start
        # Each full take must correlate at zero lag, from first to last sample.
        scores.append(np.corrcoef(voice[start:end,0],raw)[0,1])
        scores.append(np.corrcoef(decoded[start:end,0],mix[start:end,0])[0,1])
        if i:
            gap=clip['onset']-audit['clips'][i-1]['last']
            assert .30<=gap<=.50
        if i<=1:
            for a,b,_ in PHRASES[i]:
                x,y=round((t+a)*RATE),min(len(effects),round((t+b)*RATE))
                if x<y:
                    np.testing.assert_allclose(mix[x:y]-voice[x:y],
                        effects[x:y]*10**(-9/20),atol=6e-7)
    assert min(scores)>.985
    assert LIVE==STARTS[1]
    assert END-audit['clips'][-1]['last']>=3 and np.max(abs(decoded[-3*RATE:]))<1e-4
    print('Minimum audio correlation',round(min(scores),5))
    for name,pcm in [('Dialogue',voice),('Decoded mix',decoded)]:
        lu,peak=meter(pcm)
        assert abs(lu+16)<=.25 and peak<=-1.5
        print(name,lu,'LUFS',peak,'dBTP',flush=True)


def gray(path):
    data=subprocess.check_output([*FF,'-i',path,'-frames:v','1','-vf',GRID,
                                  '-pix_fmt','gray','-f','rawvideo','-'])
    return np.frombuffer(data,np.uint8).reshape(1080,1920)


def glyphs(image,top,bottom,left=0,right=1920,level=228):
    y,x=np.where(image[top:bottom,left:right]>level)
    assert y.size>125, (top,bottom)
    return (y+top,x+left)


def phone_visible(n):
    # Fully in place, excluding the slide and the dissolve into the chip.
    return (frame(6.36)<=n<frame(10.08) or frame(12.64)<=n<(365 if MASTER else frame(17.04))
            or frame(30.84)<=n<frame(LIVE))


def app_masks(image):
    screen=image[195:905,1381:1699]
    # Time, status glyphs, navigation bar, title, state, two lines of detail,
    # both action buttons and home indicator. Check each independently.
    boxes=[(8,34,22,79,200),(8,34,212,298,200),(54,90,24,294,204),
           (512,552,0,208,200),(515,551,220,306,138 if MASTER else 150),(554,581,0,318,172),
           (581,607,0,318,140),(625,671,16,151,180),(625,671,167,302,180),
           (691,705,95,220,180)]
    for box in boxes:
        y,x=glyphs(screen,*box)
        assert x.min()>8 and x.max()<310,box
        # Include antialiased edges of the tiny amber letters when
        # sampling UHD on the capture grid. Keep the same contrast floor.
        yield (y+195,x+1381),115 if box[0]==515 else box[-1]-35


def references(items):
    # Use Swift's uncompressed type as the reference. No OCR substitution.
    samples={i['id']:(i['first']+i['end'])//2 for i in items if i['beat']==0}
    subprocess.run([CHECK/'composite',*map(str,sorted({0,192,830,1025,*samples.values()}))],
                   env=dict(os.environ,TELLTALE_RECORDED='1'),check=True,cwd=HERE)
    def original(n):
        return gray(CHECK/f'test-{n:03d}.png')
    label=glyphs(original(0),50,85,60,540)
    shared=original(192)
    credit=glyphs(shared,120,164,58,1255)
    phone=glyphs(shared,120,164,1302,1778)
    app=[list(app_masks(image)) for image in (shared,original(830))]
    title=glyphs(original(1025),110,152,422,1498)
    # The cyan URL strokes peak at 174 in the reference luma channel.
    card=gray(CHECK/'card.png')
    end_type=[glyphs(card,523,575,level=203),glyphs(card,670,740,level=162)]
    assert card[740:920].max()<40
    captions={}
    for item in items:
        k=item['id']
        if item['beat']==0:
            gate=item['end']>frame(17.04) and item['first']<frame(30.84)
            image=original(samples[k])
            top,bottom=(1001,1057) if gate else (971,1039)
            mask=glyphs(image,top,bottom,110,1810)
        else:
            image=gray(CHECK/f'cap-{k:02}.png')
            mask=glyphs(image,922,1044)
            assert image[:922].max(initial=0)<150
        assert min(mask[1])>65 and max(mask[1])<1855
        for n in range(item['first'],item['end']):
            assert n not in captions
            captions[n]=mask
    return captions,label,credit,phone,app,title,end_type


def check_panels(audit):
    # Verify the index of each recorded event before looking at its pixels.
    assert set(audit)==set(CUTS)
    anchors={}
    for name,keys in CUTS.items():
        shot=audit[name]
        indices=shot['indices']
        assert len(indices)==frame(keys[-1][1])-shot['first']
        assert indices==sorted(indices) and shot['max_dropped_delta']<=8
        assert indices[0]==0 and indices[-1]+1==shot['count']==keys[-1][0]
        if name in ('reject','gemini'):
            assert set(indices)==set(range(shot['count']))
            continue
        for k,time in keys[:-1]:
            assert indices[frame(time)-shot['first']]==k
            anchors[frame(time)]=(name,k)
    return anchors


def check_video(movie,items):
    movie_info=probe(movie)
    v,a=movie_info['streams']
    assert float(movie_info['format']['duration'])==float(v['duration'])==float(a['duration'])==END<=178.5
    assert (v['width'],v['height'])==((3840,2160) if MASTER else (1920,1080))
    assert (v['codec_name'],v['r_frame_rate'])==('h264','25/1')
    assert all(v[k]=='bt709' for k in ('color_space','color_primaries','color_transfer'))
    assert (a['codec_name'],a['sample_rate'],a['channels'])==('aac','48000',2)
    assert [float(p['pts_time']) for p in video_packets(movie)]==[n/FPS for n in range(frame(END))]
    audit=json.loads((CHECK/'frames.json').read_text())
    anchors=check_panels(audit)
    ink=list(notes())
    annotations={}
    for i,(name,a,b,(x0,y0,w0,h0),text) in enumerate(NOTES):
        raw=subprocess.check_output([*FF,'-i',CHECK/f'note-{i}.png','-vf','alphaextract',
                                     '-frames:v','1','-f','rawvideo','-'])
        alpha=np.frombuffer(raw,np.uint8).reshape(1080,1920)
        mask=glyphs(alpha,y0,y0+h0,x0,x0+w0,level=209)
        for n,k in enumerate(audit[name]['indices'],audit[name]['first']):
            if a<=k<b:
                annotations.setdefault(n,[]).append(mask)
    captions,label,credit,phone,app,live,end_type=references(items)
    ai=ai_panel()[0].astype(np.int16)
    assert np.count_nonzero(ai>125)>200
    x,top,w,h=AI_RECT
    first,last=(frame(t) for _,t in CUTS['gemini'])
    levels,coverage,errors=[],[],[]
    cmd=[*FF,'-xerror','-i',movie,'-an','-vf',GRID+',format=yuv420p,extractplanes=y','-f','rawvideo','-']
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as dec:
        for n in range(frame(END)):
            y=np.frombuffer(dec.stdout.read(1920*1080),np.uint8).reshape(1080,1920)
            if first<=n<last:
                # Include the dark part of the matte to catch any old lettering
                # peeking through during the move from two examples to one.
                row=top+answer_offset(n)
                delta=np.abs(y[row:row+h,x:x+w]-ai)
                assert delta.max()<40 and delta.mean()<3,('AI panel',n,delta.max(),delta.mean())
            for mask in annotations.get(n,[]):
                assert np.mean(y[mask]>125)>.95,('overlay',n)
            marks=[]
            if n in captions:
                marks.append(captions[n])
            elif n>=frame(BODY):
                assert np.max(y[928:1044])<115, ('old caption',n)
            if n<frame(LIVE):
                marks.append(label)
            elif n<frame(BODY):
                marks.append(live)
            if frame(5.52)<=n<frame(10.08):
                marks.append(credit)
            if phone_visible(n):
                marks.append(phone)
                for mask,minimum in app[n>=frame(30.84)]:
                    assert np.mean(y[mask]>minimum)>.94,('phone UI',n,minimum)
            if frame(LIVE)-1<=n<=frame(LIVE)+14:
                levels.append(y[label].mean())
            if n>=frame(CARD)+12:
                assert y[742:920].max()<55,n
                for mask in end_type:
                    assert np.mean(y[mask]>128)>.94,n
            for mask in marks:
                score=np.mean(y[mask]>168)
                assert score>.94,(n,score)
                coverage.append(score)
            if n in anchors:
                name,k=anchors[n]
                raw=subprocess.check_output([*FF,'-ss',str(k/FPS),'-i',V4/f'{name}.mp4',
                    '-pix_fmt','yuv420p','-frames:v','1','-f','rawvideo','-'])
                # Check the intended picture including the outlines and notes.
                before=np.frombuffer(raw,np.uint8).copy()
                annotate(before,name,k,ink)
                focus(before,name,n)
                ref=planes(before)[0][:920]
                err=np.mean(np.abs(y[:920].astype(np.int16)-ref))
                assert err<1.8,(n,name,k,err)
                errors.append(err)
        assert not dec.stdout.read(1)
    assert dec.returncode==0
    assert max(levels[13:])<40
    fade=(np.asarray(levels[1:13])-levels[-1])/(levels[0]-levels[-1])
    np.testing.assert_allclose(fade,1-(np.arange(12)+.5)/12.5,atol=.05)
    print('Decoded',frame(END),'frames,',len(items),'cues,',len(captions),'captioned frames')
    print('Verified editorial labels on',len(annotations),'frames and AI panel on frames',first,'through',last-1)
    print('Minimum lettering coverage',round(min(coverage),4),
          'source anchors',len(errors),'maximum mean luma error',round(max(errors),4))


def check_maps(movie):
    """Measure the two amber fixes in the encoded maps, then check the freeze."""
    # Isolate the white core inside the coloured ring. The handset uses
    # 40% of the main projection.
    def centre(rgb,predicted,k):
        x,y=np.rint(predicted).astype(int)
        r=round(12*k)
        window=rgb[y-r:y+r,x-r:x+r]
        j,i=np.indices(window.shape[:2])
        selected=(np.hypot(i-r+.5,j-r+.5)<r)&(window.min(2)>207)
        assert selected.sum()>60*k*k,(n,k,selected.sum())
        red,green,blue=window.astype(int).transpose(2,0,1)
        assert ((red>210)&(green>112)&(green<204)&(blue<100)).sum()>100*k*k,n
        return np.array([x-r+.5+i[selected].mean(),y-r+.5+j[selected].mean()])

    keys=np.asarray(json.loads((CHECK/'clock.json').read_text()))
    roof=np.array(json.loads((HERE/'out/v6/track.json').read_text())[96]['gnss'])
    pool=np.array(json.loads((CHECK/'route.json').read_text())[1][-1])
    wide=1.12*pool+[-30,-105]
    offsets=[]
    stale=None
    shifts=[]
    cmd=[*FF,'-xerror','-i',movie,'-an','-frames:v',str(frame(LIVE)),
         '-vf',GRID,'-pix_fmt','rgb24','-f','rawvideo','-']
    with subprocess.Popen(cmd,stdout=subprocess.PIPE) as dec:
        for n in range(frame(LIVE)):
            rgb=np.frombuffer(dec.stdout.read(1920*1080*3),np.uint8).reshape(1080,1920,3)
            if frame(6.36)<=n<frame(10.08):
                optical=np.interp(n/FPS,keys[:,0],keys[:,1])
                u=np.clip((optical-9.60)/3.2,0,1)
                expected=wide+(roof-wide)*u*u*(3-2*u)
                main=centre(rgb,expected,1)
                app=centre(rgb,expected*.4+[1285,334],.4*1.32)
                offsets.append(np.linalg.norm(main*.4+[1285,334]-app))
            if n in (frame(10.08)-1,frame(10.08)):
                assert rgb[332:341,818:827].min(2).max()>216
            if n<frame(10.08) or n>=frame(30.84):
                assert rgb[::8,::8].mean()<85,('night map',n)
            if phone_visible(n):
                assert rgb[209:221,1534:1546].mean()<65,n
                r,g,b=rgb[718:744,1605:1683].astype(int).transpose(2,0,1)
                amber=((r>180)&(g>115)&(r-b>60)).sum()
                assert (amber>60 if n<frame(30.84) else amber==0),('status pill',n,amber)
            if n>=frame(30.84):
                view=rgb[304:680,1385:1695].astype(np.int16)
                if stale is None:
                    stale=view
                shifts.append(np.abs(view-stale).mean())
                assert np.ptp(view,axis=2).mean()<3,n
                if n>=frame(38.60):
                    r,g,b=rgb[64:344,857:1260].astype(int).transpose(2,0,1)
                    assert ((r<70)&(g>145)&(b>180)).sum()>3000,n
        assert not dec.stdout.read(1)
    assert dec.returncode==0
    assert max(offsets)<1.5 and max(shifts)<1.9,(max(offsets),max(shifts))
    print('Maximum phone dot offset',round(max(offsets),3),'px over',len(offsets),
          'frames. Maximum frozen map mean change',round(max(shifts),3))


def review_cut(movie):
    items=cues()
    assert items==json.loads((CHECK/'cues.json').read_text())
    check_voice(movie)
    check_video(movie,items)
    check_maps(movie)
