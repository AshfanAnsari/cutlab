// Behaviour tests for the pure edit-op engine (src/services/editOps.ts).
// The engine's contract, from its own header: it mutates a plain Project
// JSON document and nothing else; applyEditOp never mutates its input;
// applyEditOps is atomic; edit ops may reference media but never change
// the media registry.
import { describe, it, expect } from 'vitest';
import { applyEditOp, applyEditOps, EDIT_OPS } from '../src/services/editOps';
import type { Project, VideoClip, AudioClip } from '../src/types';

function makeProject(): Project {
  return {
    version: 1,
    name: 'Fixture',
    canvas: { w: 1920, h: 1080, fps: 30 },
    media: [
      { id: 'm1', src: 'clip-a.mp4', kind: 'video', duration: 20 },
      { id: 'a1', src: 'song.mp3', kind: 'audio', duration: 60 },
    ],
    tracks: [
      { id: 'v1', kind: 'video', clips: [] },
      { id: 'au1', kind: 'audio', clips: [] },
      { id: 't1', kind: 'text', clips: [] },
    ],
    markers: [],
  };
}

/** Project with one video clip (id c1) on track v1: start 0, in 2, out 12, speed 1. */
function projectWithClip(): Project {
  const p = makeProject();
  return applyEditOp(p, { op: 'add_clip', mediaId: 'm1', clipId: 'c1', start: 0, in: 2, out: 12 });
}

function videoClip(p: Project, id: string): VideoClip {
  for (const t of p.tracks) {
    const c = t.clips.find((c) => c.id === id);
    if (c) return c as VideoClip;
  }
  throw new Error(`clip ${id} not found`);
}

describe('purity and atomicity', () => {
  it('applyEditOp never mutates its input', () => {
    const p = makeProject();
    const before = JSON.stringify(p);
    const out = applyEditOp(p, { op: 'set_canvas', w: 1280 });
    expect(JSON.stringify(p)).toBe(before);
    expect(out).not.toBe(p);
    expect(out.canvas.w).toBe(1280);
  });

  it('a failing batch applies nothing at all', () => {
    const p = makeProject();
    expect(() =>
      applyEditOps(p, [
        { op: 'add_marker', t: 3, label: 'ok' },
        { op: 'trim_clip', clipId: 'missing', in: 0, out: 1 },
      ]),
    ).toThrow(/whole batch was refused/);
    expect(p.markers).toHaveLength(0);
  });

  it('applyEditOps rejects an empty batch', () => {
    expect(() => applyEditOps(makeProject(), [])).toThrow(/non-empty ops array/);
  });
});

describe('vocabulary guards', () => {
  it('refuses media-registry ops by name', () => {
    expect(() => applyEditOp(makeProject(), { op: 'add_media' })).toThrow(/media registry/);
    expect(() => applyEditOp(makeProject(), { op: 'delete_project' })).toThrow(/media registry/);
  });

  it('refuses job-queueing ops', () => {
    expect(() => applyEditOp(makeProject(), { op: 'transcribe' })).toThrow(/queues a server job/);
  });

  it('rejects unknown ops and names the vocabulary', () => {
    expect(() => applyEditOp(makeProject(), { op: 'make_coffee' })).toThrow(/Unknown edit op 'make_coffee'/);
  });

  it('every EDIT_OPS entry is a non-empty snake_case name', () => {
    expect(EDIT_OPS.length).toBeGreaterThan(40);
    for (const name of EDIT_OPS) expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
  });
});

describe('project ops', () => {
  it('set_canvas updates only the given fields and validates positivity', () => {
    const out = applyEditOp(makeProject(), { op: 'set_canvas', w: 720, fps: 24 });
    expect(out.canvas).toEqual({ w: 720, h: 1080, fps: 24 });
    expect(() => applyEditOp(makeProject(), { op: 'set_canvas', w: 0 })).toThrow(/canvas w must be > 0/);
    expect(() => applyEditOp(makeProject(), { op: 'set_canvas' })).toThrow(/at least one of w, h, fps, bg/);
  });

  it('set_canvas accepts a nested args object', () => {
    const out = applyEditOp(makeProject(), { op: 'set_canvas', args: { h: 1920 } });
    expect(out.canvas.h).toBe(1920);
    expect(out.canvas.w).toBe(1920);
  });

  it('set_timeline_range enforces in < out and supports clear', () => {
    const p = applyEditOp(makeProject(), { op: 'set_timeline_range', rangeIn: 5, rangeOut: 15 });
    expect(p.rangeIn).toBe(5);
    expect(p.rangeOut).toBe(15);
    expect(() =>
      applyEditOp(makeProject(), { op: 'set_timeline_range', rangeIn: 15, rangeOut: 5 }),
    ).toThrow(/must be after rangeIn/);
    const cleared = applyEditOp(p, { op: 'set_timeline_range', clear: true });
    expect(cleared.rangeIn).toBeUndefined();
    expect(cleared.rangeOut).toBeUndefined();
  });

  it('markers are kept sorted by time and removable by index', () => {
    let p = applyEditOp(makeProject(), { op: 'add_marker', t: 10, label: 'late' });
    p = applyEditOp(p, { op: 'add_marker', t: 2, label: 'early' });
    expect(p.markers.map((m) => m.label)).toEqual(['early', 'late']);
    p = applyEditOp(p, { op: 'remove_marker', index: 0 });
    expect(p.markers.map((m) => m.label)).toEqual(['late']);
    expect(() => applyEditOp(makeProject(), { op: 'add_marker', t: -1 })).toThrow(/must be >= 0/);
  });
});

describe('track ops', () => {
  it('add_track validates kind and id uniqueness; remove_track by snake_case id', () => {
    const p = applyEditOp(makeProject(), { op: 'add_track', kind: 'video', trackId: 'v2' });
    expect(p.tracks.map((t) => t.id)).toContain('v2');
    expect(() => applyEditOp(p, { op: 'add_track', kind: 'video', trackId: 'v2' })).toThrow(/already exists/);
    expect(() => applyEditOp(p, { op: 'add_track', kind: 'subtitle' })).toThrow(/must be video, audio or text/);
    const q = applyEditOp(p, { op: 'remove_track', track_id: 'v2' });
    expect(q.tracks.map((t) => t.id)).not.toContain('v2');
    expect(() => applyEditOp(p, { op: 'remove_track', trackId: 'nope' })).toThrow(/No track with id 'nope'/);
  });
});

describe('clip ops', () => {
  it('add_clip builds a video clip from a media reference with sane defaults', () => {
    const p = projectWithClip();
    const c = videoClip(p, 'c1');
    expect(c.media).toBe('m1');
    expect(c.start).toBe(0);
    expect(c.in).toBe(2);
    expect(c.out).toBe(12);
    expect(c.speed).toBe(1);
    expect(c.volume).toBe(1);
    expect(c.transform).toEqual({ x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 });
  });

  it('add_clip defaults out to the media duration and appends after the last clip', () => {
    let p = applyEditOp(makeProject(), { op: 'add_clip', mediaId: 'm1', clipId: 'c1' });
    expect(videoClip(p, 'c1').out).toBe(20);
    p = applyEditOp(p, { op: 'add_clip', mediaId: 'm1', clipId: 'c2' });
    expect(videoClip(p, 'c2').start).toBe(20);
  });

  it('add_clip routes audio media to an audio clip on the audio track', () => {
    const p = applyEditOp(makeProject(), { op: 'add_clip', mediaId: 'a1', clipId: 'ac1' });
    const track = p.tracks.find((t) => t.id === 'au1')!;
    expect(track.clips).toHaveLength(1);
    const c = track.clips[0] as AudioClip;
    expect(c.media).toBe('a1');
    expect(c.fadeIn).toBe(0);
    expect(c.out).toBe(60);
  });

  it('add_clip refuses unknown media and text tracks', () => {
    expect(() => applyEditOp(makeProject(), { op: 'add_clip', mediaId: 'ghost' })).toThrow(
      /no media 'ghost' in the project media registry/,
    );
    expect(() =>
      applyEditOp(makeProject(), { op: 'add_clip', mediaId: 'm1', trackId: 't1' }),
    ).toThrow(/cannot go on a text track/);
  });

  it('trim_clip moves the in/out window and rejects an empty window', () => {
    const p = applyEditOp(projectWithClip(), { op: 'trim_clip', clipId: 'c1', in: 4, out: 9 });
    const c = videoClip(p, 'c1');
    expect(c.in).toBe(4);
    expect(c.out).toBe(9);
    expect(() => applyEditOp(projectWithClip(), { op: 'trim_clip', clipId: 'c1', in: 9, out: 9 })).toThrow(
      /needs 0 <= in < out/,
    );
  });

  it('split_clip cuts a clip at an interior point, preserving source continuity', () => {
    const p = applyEditOp(projectWithClip(), { op: 'split_clip', clipId: 'c1', at: 4 });
    const track = p.tracks.find((t) => t.id === 'v1')!;
    expect(track.clips).toHaveLength(2);
    const [left, right] = track.clips as VideoClip[];
    expect(left.out).toBe(6); // in(2) + offset(4) at speed 1
    expect(right.in).toBe(6);
    expect(right.start).toBe(4);
    expect(right.out).toBe(12);
    expect(right.id).not.toBe('c1');
  });

  it('split_clip accounts for clip speed when computing the source cut point', () => {
    let p = applyEditOp(makeProject(), { op: 'add_clip', mediaId: 'm1', clipId: 'c1', in: 0, out: 20, speed: 2 });
    p = applyEditOp(p, { op: 'split_clip', clipId: 'c1', at: 5 });
    const track = p.tracks.find((t) => t.id === 'v1')!;
    const [left, right] = track.clips as VideoClip[];
    expect(left.out).toBe(10); // 5 timeline seconds at 2x = 10 source seconds
    expect(right.in).toBe(10);
  });

  it('split_clip rejects points outside the clip span', () => {
    expect(() => applyEditOp(projectWithClip(), { op: 'split_clip', clipId: 'c1', at: 99 })).toThrow(
      /not inside clip 'c1'/,
    );
  });

  it('duplicate_clip places the copy right after the original with a fresh id', () => {
    const p = applyEditOp(projectWithClip(), { op: 'duplicate_clip', clipId: 'c1', newClipId: 'c2' });
    const copy = videoClip(p, 'c2');
    expect(copy.start).toBe(10); // original start 0 + duration (12-2)/1
    expect(copy.in).toBe(2);
    expect(copy.out).toBe(12);
  });

  it('remove_clip deletes exactly the named clip', () => {
    let p = projectWithClip();
    p = applyEditOp(p, { op: 'add_clip', mediaId: 'm1', clipId: 'c2', start: 30 });
    p = applyEditOp(p, { op: 'remove_clip', clipId: 'c1' });
    const track = p.tracks.find((t) => t.id === 'v1')!;
    expect(track.clips.map((c) => c.id)).toEqual(['c2']);
  });

  it('set_clip_volume clamps to 0..1', () => {
    const p = applyEditOp(projectWithClip(), { op: 'set_clip_volume', clipId: 'c1', volume: 1.7 });
    expect(videoClip(p, 'c1').volume).toBe(1);
    const q = applyEditOp(projectWithClip(), { op: 'set_clip_volume', clipId: 'c1', volume: 0.25 });
    expect(videoClip(q, 'c1').volume).toBe(0.25);
  });
});
