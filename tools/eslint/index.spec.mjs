import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Linter } from 'eslint';
import config from './audit.mjs';

function check(body, filename = 'libs/frontend/demo/src/example.ts') {
  const code = `
    import { Component as View, inject as use, effect, signal } from '@angular/core';
    import { HttpClient as Http, httpResource } from '@angular/common/http';
    import * as gql from 'apollo-angular';
    import { patchState } from '@ngrx/signals';
    import { form } from '@angular/forms/signals';
    @View({}) class Example { ${body} }
  `;
  return new Linter().verify(code, config, { filename }).map((m) => m.ruleId);
}

for (const [body, rule] of [
  ['api = use(Http)', 'no-api-in-component'],
  ['api = use(gql.Apollo)', 'no-api-in-component'],
  ['constructor(private api: Http) {}', 'no-api-in-component'],
  ['data = httpResource(() => url)', 'no-api-in-component'],
  ['save(){ patchState(store, {}) }', 'signal-store'],
  ['fields = form(model, path => validate(path))', 'signal-form-schema'],
  [
    'count = signal(0); sync = effect(() => this.count.update(n => n+1))',
    'no-signal-write-in-effect',
  ],
  ['\n'.repeat(201), 'component-max-lines'],
])
  test(body.trim() || rule, () =>
    assert.deepEqual(check(body), ['agentic/' + rule]),
  );

test('services, imported schemas, local names and Map.set are allowed', () => {
  assert.deepEqual(
    check(`
    api = use(PostService); fields = form(model, sharedSchema);
    cache = new Map(); sync = effect(() => this.cache.set(key, value));
    save(use) { return use(Http) }
  }
  class Service { api = use(Http) `),
    [],
  );
});

test('only structural violations block CI', () => {
  const messages = new Linter().verify(
    `
    import { Component, inject, effect, signal } from '@angular/core';
    import { HttpClient } from '@angular/common/http';
    import { patchState } from '@ngrx/signals';
    import { form } from '@angular/forms/signals';
    @Component({}) class Example {
      api = inject(HttpClient);
      fields = form(model, () => {});
      save() { patchState(store, {}) }
      count = signal(0);
      sync = effect(() => this.count.set(1));
    }
  `,
    config,
    { filename: 'apps/frontend/demo/src/example.ts' },
  );
  assert.deepEqual(
    messages.map((m) => m.severity),
    [2, 2, 2, 1],
  );
});

test('specs, generated clients, e2e and backend are outside the frontend checks', () => {
  for (const filename of [
    'libs/frontend/demo/x.spec.ts',
    'libs/frontend/demo/x.generated.ts',
    'apps/frontend/demo-e2e/x.ts',
    'apps/backend/demo/x.ts',
  ]) {
    assert.ok(
      !check('api = use(Http)', filename).some((id) =>
        id?.startsWith('agentic/'),
      ),
    );
  }
});
