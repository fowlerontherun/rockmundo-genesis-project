import {describe,expect,it,vi} from 'vitest';
import * as T from 'three';
import {buildStageScreenFeed,screenFeedPose,screenFeedSubject,SCREEN_FEED_INTERVAL,SCREEN_FEED_SIZE} from './stageScreenFeed';

const subjects=[
  {id:'singer',role:'vocals',position:[0,1,-1] as const,visible:true,vocals:true},
  {id:'guitar',role:'guitar',position:[2,1,-2] as const,visible:true,vocals:false},
  {id:'drummer',role:'drums',position:[0,1,-4] as const,visible:true,vocals:false},
];
describe('live concert screen feed',()=>{
  it('selects vocalists, instrumentalists and featured soloists',()=>{
    expect(screenFeedSubject(subjects,0,'verse',null)?.id).toBe('singer');
    expect(screenFeedSubject(subjects,7,'verse',null)?.id).toBe('guitar');
    expect(screenFeedSubject(subjects,7,'solo','drummer')?.id).toBe('drummer');
    expect(screenFeedSubject(subjects,0,'breakdown',null)?.id).toBe('drummer');
    expect(screenFeedSubject(subjects.map(s=>({...s,visible:false})),0,'verse',null)).toBeUndefined();
    expect(screenFeedPose(subjects[0]).target).toEqual([0,2.24,-1]);
    expect(screenFeedPose(subjects[2]).target[1]).toBe(2);
  });
  it('shares one render target, throttles captures, restores visibility and falls back to branding',()=>{
    const scene=new T.Scene(),geometry=new T.BoxGeometry(),original=new T.MeshStandardMaterial();
    const left=new T.Mesh(geometry,original),right=new T.Mesh(geometry,original);
    left.name='stage-side-screen--1-display';right.name='stage-side-screen-1-display';
    const crowd=new T.Group();crowd.name='venue-distant-audience';
    const hidden=new T.Group();hidden.name='concert-stage-mist';hidden.visible=false;
    scene.add(left,right,crowd,hidden);
    const previous=new T.WebGLRenderTarget(16,16);
    let current:T.WebGLRenderTarget|null=previous;
    const renderer={
      getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
      setRenderTarget:vi.fn((next:T.WebGLRenderTarget|null)=>{current=next;}),
      clear:vi.fn(),shadowMap:{autoUpdate:true,needsUpdate:true},
      render:vi.fn(()=>{
        expect(left.visible).toBe(false);expect(right.visible).toBe(false);
        expect(crowd.visible).toBe(false);
        expect(current?.width).toBe(SCREEN_FEED_SIZE);
      })
    };
    const feed=buildStageScreenFeed(scene,renderer as unknown as T.WebGLRenderer)!;
    feed.update(1,subjects[0],true);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(left.material).toBe(right.material);
    expect(left.material).not.toBe(original);
    expect(current).toBe(previous);
    expect(crowd.visible).toBe(true);expect(hidden.visible).toBe(false);
    expect(renderer.shadowMap).toEqual({autoUpdate:true,needsUpdate:true});
    feed.update(1+SCREEN_FEED_INTERVAL/2,subjects[0],true);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    feed.update(2,subjects[0],true);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    feed.update(1,subjects[0],true);
    expect(renderer.render).toHaveBeenCalledTimes(3);
    renderer.render.mockImplementationOnce(()=>{throw Error('capture failed');});
    feed.update(3,subjects[0],true);
    expect(left.material).toBe(original);expect(right.material).toBe(original);
    expect(current).toBe(previous);expect(crowd.visible).toBe(true);
    feed.update(4,subjects[0],true);
    feed.update(4,undefined,false);
    expect(left.material).toBe(original);
    feed.dispose();previous.dispose();geometry.dispose();original.dispose();
  });
  it('does not allocate a feed without eligible wing screens',()=>{
    expect(buildStageScreenFeed(new T.Scene(),{} as T.WebGLRenderer)).toBeNull();
  });
});
