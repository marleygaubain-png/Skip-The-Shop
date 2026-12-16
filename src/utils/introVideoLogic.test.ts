import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_VIDEO_SESSION_KEY,
  markIntroVideoPlayed,
  shouldPlayIntroVideo,
} from './introVideoLogic';

test('plays intro video when a brand-new tab opens the website', () => {
  const store = new Map<string, string>();
  const result = shouldPlayIntroVideo({
    isOwnerRoute: false,
    search: '',
    navigationType: 'navigate',
    getSessionItem: (key) => store.get(key) ?? null,
  });
  assert.equal(result, true);
});

test('does NOT replay intro video when the same tab is refreshed', () => {
  const store = new Map<string, string>();
  markIntroVideoPlayed((k, v) => store.set(k, v));

  assert.equal(store.get(INTRO_VIDEO_SESSION_KEY), '1');

  // Even if navigationType is missing or 'navigate', sessionStorage blocks replay in same tab
  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '',
      navigationType: 'navigate',
      getSessionItem: (key) => store.get(key) ?? null,
    }),
    false
  );

  // Explicit browser reload also blocks replay even if sessionStorage were empty
  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '',
      navigationType: 'reload',
      getSessionItem: () => null,
    }),
    false
  );
});

test('plays intro video again in a second independent new tab', () => {
  const tab1Store = new Map<string, string>();
  markIntroVideoPlayed((k, v) => tab1Store.set(k, v));

  // New tab gets its own clean sessionStorage
  const tab2Store = new Map<string, string>();
  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '',
      navigationType: 'navigate',
      getSessionItem: (key) => tab2Store.get(key) ?? null,
    }),
    true
  );
});

test('skips intro video on Owner Portal route and autostart/skipIntro query flags', () => {
  const emptyGet = () => null;

  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: true,
      search: '',
      navigationType: 'navigate',
      getSessionItem: emptyGet,
    }),
    false
  );

  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '?autostart=1',
      navigationType: 'navigate',
      getSessionItem: emptyGet,
    }),
    false
  );

  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '?skipIntro=1',
      navigationType: 'navigate',
      getSessionItem: emptyGet,
    }),
    false
  );
});

test('handles restricted sessionStorage gracefully without throwing', () => {
  const throwingGet = () => {
    throw new Error('SecurityError');
  };
  const throwingSet = () => {
    throw new Error('SecurityError');
  };

  assert.doesNotThrow(() => markIntroVideoPlayed(throwingSet));
  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '',
      navigationType: 'navigate',
      getSessionItem: throwingGet,
    }),
    true
  );
  assert.equal(
    shouldPlayIntroVideo({
      isOwnerRoute: false,
      search: '',
      navigationType: 'reload',
      getSessionItem: throwingGet,
    }),
    false
  );
});
