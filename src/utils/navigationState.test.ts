import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isOwnerRoute,
  parseCustomerTabFromHash,
  resolveInitialCustomerTab,
  resolveInitialOwnerTab,
  serializeCustomerTabHash,
} from './navigationState';

describe('navigationState — Tab Persistence Across Refresh', () => {
  it('identifies owner routes without colliding with customer tabs', () => {
    assert.equal(isOwnerRoute('/owner', ''), true);
    assert.equal(isOwnerRoute('/owner/', ''), true);
    assert.equal(isOwnerRoute('/', '#owner'), true);
    assert.equal(isOwnerRoute('/', '', '?owner=1'), true);
    assert.equal(isOwnerRoute('/', '#services'), false);
    assert.equal(isOwnerRoute('/', '#account/garage'), false);
  });

  it('parses valid customer tab hashes including My Account sub-tabs', () => {
    assert.deepEqual(parseCustomerTabFromHash('#services'), { tab: 'services' });
    assert.deepEqual(parseCustomerTabFromHash('#book-now'), { tab: 'book-now' });
    assert.deepEqual(parseCustomerTabFromHash('#account/garage'), {
      tab: 'account',
      accountSubTab: 'garage',
    });
    assert.deepEqual(parseCustomerTabFromHash('#account/rewards'), {
      tab: 'account',
      accountSubTab: 'rewards',
    });
    assert.deepEqual(parseCustomerTabFromHash('#account'), { tab: 'account' });
    assert.equal(parseCustomerTabFromHash('#owner'), null);
    assert.equal(parseCustomerTabFromHash('#unknown-tab'), null);
    assert.equal(parseCustomerTabFromHash(''), null);
  });

  it('serializes customer tabs cleanly to URL hash fragments', () => {
    assert.equal(serializeCustomerTabHash('home', 'appointments'), '');
    assert.equal(serializeCustomerTabHash('services', 'appointments'), '#services');
    assert.equal(serializeCustomerTabHash('book-now', 'appointments'), '#book-now');
    assert.equal(serializeCustomerTabHash('account', 'garage'), '#account/garage');
    assert.equal(serializeCustomerTabHash('account', 'rewards'), '#account/rewards');
  });

  it('resolves initial tab preferring valid URL hash over session storage and defaulting safely', () => {
    assert.deepEqual(
      resolveInitialCustomerTab({
        hash: '#faq',
        storedTab: 'services',
        storedAccountSubTab: 'garage',
      }),
      { tab: 'faq', accountSubTab: 'garage' }
    );

    assert.deepEqual(
      resolveInitialCustomerTab({
        hash: '',
        storedTab: 'book-now',
        storedAccountSubTab: 'rewards',
      }),
      { tab: 'book-now', accountSubTab: 'rewards' }
    );

    assert.deepEqual(
      resolveInitialCustomerTab({
        hash: '#account/garage',
        storedTab: 'home',
        storedAccountSubTab: 'appointments',
      }),
      { tab: 'account', accountSubTab: 'garage' }
    );

    assert.deepEqual(
      resolveInitialCustomerTab({
        hash: '#invalid',
        storedTab: 'bogus',
        storedAccountSubTab: 'nope',
      }),
      { tab: 'home', accountSubTab: 'appointments' }
    );
  });

  it('resolves stored owner tab safely with fallback to dispatch', () => {
    assert.equal(resolveInitialOwnerTab('accounting'), 'accounting');
    assert.equal(resolveInitialOwnerTab('schedule'), 'schedule');
    assert.equal(resolveInitialOwnerTab('invalid'), 'dispatch');
    assert.equal(resolveInitialOwnerTab(null), 'dispatch');
  });
});
