import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

interface Parser {
  parseNpmDistTags: (report: unknown, packageName: string) => Record<string, string>;
}

async function parser(): Promise<Parser> {
  return import(pathToFileURL(resolve(__dirname, '../../../scripts/npm-dist-tags.mjs')).href) as Promise<Parser>;
}

describe('npm release dist-tags', () => {
  const name = '@currentspace/http3';
  const tags = { latest: '1.0.0', canary: '0.8.3' };

  it('reads the npm 11 map and npm 12 single-package array', async () => {
    const { parseNpmDistTags } = await parser();
    assert.deepEqual(parseNpmDistTags(tags, name), tags);
    assert.deepEqual(parseNpmDistTags([tags], name), tags);
    assert.deepEqual(parseNpmDistTags({}, name), {});
  });

  it('rejects ambiguous results and malformed maps', async () => {
    const { parseNpmDistTags } = await parser();
    for (const report of [[], [tags, { latest: '2.0.0' }], [[tags]], null,
      [null], '1.0.0', { latest: '' }, { latest: 1 }, { [name]: tags }]) {
      assert.throws(() => parseNpmDistTags(report, name), /Invalid npm dist-tags/u);
    }
  });
});
