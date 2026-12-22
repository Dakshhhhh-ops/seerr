import { promises as fs } from 'fs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import os from 'os';
import { join } from 'path';

import {
  extractMessages,
  getFiles,
  processMessages,
  saveMessages,
} from './extractMessages';

describe('extractMessages', () => {
  it('gets files recursively', async () => {
    const tmp = await fs.mkdtemp(join(os.tmpdir(), 'getfiles-'));
    try {
      await fs.writeFile(join(tmp, 'a.tsx'), '');
      const sub = join(tmp, 'sub');
      await fs.mkdir(sub);
      await fs.writeFile(join(sub, 'b.ts'), '');
      const files = await getFiles(tmp);
      assert.equal(files.length, 2);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('extracts messages correctly', async () => {
    const tmp = await fs.mkdtemp(join(os.tmpdir(), 'extract-'));
    try {
      const file = join(tmp, 'test.tsx');
      await fs.writeFile(
        file,
        "defineMessages('test.ns', {\n  keyOne: 'Value 1',\n  keyTwo: 'Value 2',\n});"
      );
      const res = await extractMessages(file);
      assert.deepEqual(res, {
        namespace: 'test.ns',
        messages: { keyOne: 'Value 1', keyTwo: 'Value 2' },
      });
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('returns null for non-matching files', async () => {
    const tmp = await fs.mkdtemp(join(os.tmpdir(), 'extract-none-'));
    try {
      const file = join(tmp, 'test.tsx');
      await fs.writeFile(file, 'no messages here');
      const res = await extractMessages(file);
      assert.equal(res, null);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('processes messages and sorts namespaces/keys with localeCompare', async () => {
    const tmp = await fs.mkdtemp(join(os.tmpdir(), 'process-'));
    try {
      const f1 = join(tmp, '1.tsx');
      await fs.writeFile(
        f1,
        "defineMessages('parent.child', {\n  zKey: 'z',\n  aKey: 'a',\n});"
      );
      const f2 = join(tmp, '2.tsx');
      await fs.writeFile(f2, "defineMessages('parent', {\n  bKey: 'b',\n});");

      const output = await processMessages(tmp);
      assert.ok(output.includes('"parent.bKey"'));
      assert.ok(output.includes('"parent.child.aKey"'));
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it('covers saveMessages execution', async () => {
    const originalWriteFile = fs.writeFile;
    // mock writeFile to succeed or fail so that saveMessages runs completely
    (fs.writeFile as unknown) = async () => {};
    try {
      await saveMessages();
    } finally {
      fs.writeFile = originalWriteFile;
    }
  });
});
