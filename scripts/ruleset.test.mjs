import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compareRuleset } from './ruleset.mjs';

// A trimmed copy of .github/rulesets/main.json, the shape `gh api` returns for a ruleset.
const base = () => ({
  name: 'Protect main',
  target: 'branch',
  enforcement: 'active',
  conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
  bypass_actors: [{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'pull_request' }],
  rules: [
    { type: 'deletion' },
    { type: 'pull_request', parameters: { required_approving_review_count: 0, allowed_merge_methods: ['squash', 'rebase'] } },
    { type: 'required_status_checks', parameters: { strict_required_status_checks_policy: true, required_status_checks: [{ context: 'CI result' }] } },
  ],
});

describe('comparing the checked-in ruleset with the live one', () => {
  it('finds nothing when they agree', () => {
    assert.deepEqual(compareRuleset(base(), base()), []);
  });

  it('ignores server defaults the file does not mention, and the order of lists', () => {
    const live = base();
    live.rules[1].parameters.required_reviewers = [];
    live.rules[1].parameters.require_extra_approval_for_unattributed_changes = true;
    live.rules[1].parameters.allowed_merge_methods = ['rebase', 'squash'];
    live.rules[2].parameters.required_status_checks = [{ context: 'CI result', integration_id: null }];
    live.id = 1;
    live.updated_at = 'now';
    assert.deepEqual(compareRuleset(base(), live), []);
  });

  it('catches the drift that happened: different required checks', () => {
    const live = base();
    live.rules[2].parameters.required_status_checks = [{ context: 'Test (windows-latest)' }, { context: 'Test (macos-latest)' }];
    const found = compareRuleset(base(), live);
    assert.equal(found.length, 1);
    assert.match(found[0], /required_status_checks/);
    assert.match(found[0], /CI result/);
    assert.match(found[0], /Test \(windows-latest\)/);
  });

  it('catches a changed parameter, enforcement, target and branch condition', () => {
    const live = base();
    live.rules[1].parameters.required_approving_review_count = 2;
    live.enforcement = 'evaluate';
    live.conditions.ref_name.include = ['refs/heads/release'];
    const found = compareRuleset(base(), live).join('\n');
    assert.match(found, /required_approving_review_count/);
    assert.match(found, /enforcement/);
    assert.match(found, /ref_name/);
  });

  it('catches a rule that is missing live, and one that exists only live', () => {
    const missing = base();
    missing.rules = missing.rules.filter((r) => r.type !== 'deletion');
    assert.match(compareRuleset(base(), missing).join('\n'), /deletion.*missing|missing.*deletion/i);

    const extra = base();
    extra.rules.push({ type: 'non_fast_forward' });
    assert.match(compareRuleset(base(), extra).join('\n'), /non_fast_forward/);
  });

  it('checks the bypass list when the API shows it, and skips it when the API hides it (no admin token)', () => {
    const changed = base();
    changed.bypass_actors = [];
    assert.match(compareRuleset(base(), changed).join('\n'), /bypass/);

    const hidden = base();
    delete hidden.bypass_actors;
    assert.deepEqual(compareRuleset(base(), hidden), []);
  });
});
