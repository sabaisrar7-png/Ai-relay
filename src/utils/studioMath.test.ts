import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanvasFilterString,
  createEmptyVideoDocument,
  createOverlaysFromLines,
  createTeamPresetSteps,
  extractCaptionLines,
  findActiveClipAt,
  formatTimecode,
  getCanvasDimensions,
  getClipEffectiveDuration,
  getTotalTimelineDuration,
  isProviderReady,
  parseMarkdownSegments,
  pickNextReadyProvider,
  splitClipAtPlayhead,
} from './studioMath.ts';
import { VideoClipItem } from '../types.ts';

const sampleClip: VideoClipItem = {
  id: 'c1',
  name: 'Demo',
  kind: 'sample',
  sampleTheme: 'showcase',
  color: '#E11D48',
  durationSec: 6,
  trimStartSec: 0,
  trimEndSec: 6,
  speed: 1,
  scale: 1,
  rotation: 0,
  opacity: 1,
  volume: 1,
};

test('getCanvasDimensions matches all 3 aspect presets', () => {
  assert.deepEqual(getCanvasDimensions('9:16'), { width: 720, height: 1280 });
  assert.deepEqual(getCanvasDimensions('16:9'), { width: 1280, height: 720 });
  assert.deepEqual(getCanvasDimensions('1:1'), { width: 900, height: 900 });
});

test('getClipEffectiveDuration accounts for trim and speed', () => {
  assert.equal(getClipEffectiveDuration(sampleClip), 6);
  assert.equal(
    getClipEffectiveDuration({ ...sampleClip, trimStartSec: 1, trimEndSec: 5, speed: 2 }),
    2,
  );
  assert.equal(getTotalTimelineDuration([sampleClip, { ...sampleClip, id: 'c2', speed: 2 }]), 9);
});

test('splitClipAtPlayhead splits cleanly into two valid clips', () => {
  const { clips, createdId } = splitClipAtPlayhead([sampleClip], 2.5);
  assert.ok(createdId);
  assert.equal(clips.length, 2);
  assert.equal(clips[0].trimEndSec, 2.5);
  assert.equal(clips[1].trimStartSec, 2.5);
  assert.equal(clips[1].trimEndSec, 6);
});

test('findActiveClipAt maps timeline time to local media time', () => {
  const hit = findActiveClipAt([sampleClip, { ...sampleClip, id: 'c2', speed: 2 }], 7);
  assert.ok(hit);
  assert.equal(hit.clip.id, 'c2');
  assert.equal(hit.localMediaSec, 2);
});

test('buildCanvasFilterString combines preset and manual sliders', () => {
  assert.equal(
    buildCanvasFilterString({ preset: 'normal', brightness: 100, contrast: 100, saturation: 100 }),
    'none',
  );
  const str = buildCanvasFilterString({
    preset: 'bw',
    brightness: 120,
    contrast: 100,
    saturation: 100,
  });
  assert.match(str, /grayscale\(1\)/);
  assert.match(str, /brightness\(1.2\)/);
});

test('formatTimecode formats MM:SS.t accurately', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(65.4), '01:05.4');
});

test('provider readiness and fallback selection skip unconfigured models', () => {
  assert.equal(isProviderReady('gemini', {}, true), true);
  assert.equal(isProviderReady('chatgpt', {}, true), false);
  const endpoints = {
    claude: { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'sk-1', model: 'anthropic/claude-3.5-sonnet' },
  };
  assert.equal(pickNextReadyProvider('gemini', endpoints, true), 'claude');
  assert.equal(pickNextReadyProvider('claude', endpoints, true), 'gemini');
  assert.equal(pickNextReadyProvider('gemini', {}, false), null);
});

test('team presets, caption extraction, overlay generation, and markdown parsing work', () => {
  assert.equal(createTeamPresetSteps('video').length, 3);
  assert.equal(createTeamPresetSteps('code').length, 3);
  const lines = extractCaptionLines('1. Watch this trick\n- Zero lag editing\n\nExport in seconds');
  assert.equal(lines.length, 3);
  const overlays = createOverlaysFromLines(lines, 9);
  assert.equal(overlays.length, 3);
  assert.equal(overlays[0].startSec, 0);
  assert.equal(overlays[2].endSec, 9);
  const segs = parseMarkdownSegments('Hello\n```js\nconsole.log(1)\n```');
  assert.equal(segs.length, 2);
  assert.equal(segs[1].type, 'code');
  assert.equal(createEmptyVideoDocument().clips.length, 0);
});
