import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BucketObject,
  DownloadBucketObjectCommand,
  S3SyncClient,
  SyncLocalWithBucketCommandOutput,
} from '..';

// Stands in for S3 so these tests run without AWS credentials or network access.
function createFakeS3Client(keys: string[]): S3Client {
  const lastModified = new Date('2023-01-01T00:00:00.000Z');
  return {
    send: async (command) => {
      if (command instanceof ListObjectsV2Command) {
        const { Bucket, Prefix = '' } = command.input;
        const matching = keys.filter((key) => key.startsWith(Prefix));
        return {
          $metadata: {},
          Contents: matching.map((Key) => ({
            Key,
            LastModified: lastModified,
            Size: 7,
            ETag: '"etag"',
            StorageClass: 'STANDARD',
          })),
          IsTruncated: false,
          KeyCount: matching.length,
          MaxKeys: 1000,
          Name: Bucket,
          Prefix,
        };
      }
      if (command instanceof GetObjectCommand) {
        return {
          $metadata: {},
          Body: Readable.from([Buffer.from('content')]),
          ContentLength: 7,
          ContentType: 'application/octet-stream',
          ETag: '"etag"',
          LastModified: lastModified,
        };
      }
      throw new Error(`unexpected command ${command.constructor.name}`);
    },
  } as unknown as S3Client;
}

function download(localDir: string, id: string): Promise<void> {
  return new DownloadBucketObjectCommand({
    bucketObject: new BucketObject({
      id,
      key: `prefix/${id}`,
      bucket: 'bucket',
      size: 7,
      lastModified: 0,
    }),
    localDir,
  }).execute(createFakeS3Client([`prefix/${id}`]));
}

// Files below dir as sorted posix paths relative to dir.
function listFiles(dir: string, subDir = ''): string[] {
  return fs
    .readdirSync(path.join(dir, subDir), { withFileTypes: true })
    .flatMap((entry) => {
      const file = subDir === '' ? entry.name : `${subDir}/${entry.name}`;
      return entry.isDirectory() ? listFiles(dir, file) : [file];
    })
    .sort();
}

test('download local paths', async (t) => {
  // Every escape below climbs at most 2 levels, so it stays inside root.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 's3-sync-client-'));
  const localDir = path.join(root, 'a', 'b', 'local');
  fs.mkdirSync(localDir, { recursive: true });
  try {
    await t.test(
      'refuses object ids that resolve outside of the local directory',
      async () => {
        // '/../x.txt' is the leading-slash bypass fixed in the AWS CLI in 2026.
        const ids = [
          '../x.txt',
          '../../x.txt',
          'c/../../x.txt',
          '/../x.txt',
          'c/..',
          '..',
        ];
        if (process.platform === 'win32') ids.push('..\\x.txt', 'D:/x.txt');
        // eslint-disable-next-line no-restricted-syntax
        for (const id of ids) {
          await assert.rejects(download(localDir, id), /local directory/, id);
        }
        assert.deepEqual(listFiles(root), []);
      }
    );

    await t.test(
      'downloads object ids that resolve inside of the local directory',
      async () => {
        const cases = [
          { id: 'index.html', file: 'index.html' },
          { id: 'c/../d.txt', file: 'd.txt' },
          { id: '..backup/file.txt', file: '..backup/file.txt' },
          { id: '/leading-slash.txt', file: 'leading-slash.txt' },
        ];
        // eslint-disable-next-line no-restricted-syntax
        for (const { id } of cases) {
          await download(localDir, id);
        }
        assert.deepEqual(
          listFiles(localDir),
          cases.map(({ file }) => file).sort()
        );
      }
    );

    await t.test(
      'sync skips and warns about a key that climbs out of the synced prefix, like the AWS CLI',
      async () => {
        const warnings: string[] = [];
        const { emitWarning } = process;
        process.emitWarning = (warning: string) => {
          warnings.push(warning);
        };
        const syncDir = path.join(root, 'site', 'public');
        const client = new S3SyncClient({
          client: createFakeS3Client([
            'assets/site/index.html',
            'assets/site/../lib/config.mjs',
          ]),
        });
        let output: SyncLocalWithBucketCommandOutput;
        try {
          output = (await client.sync(
            's3://bucket/assets/site',
            syncDir
          )) as SyncLocalWithBucketCommandOutput;
        } finally {
          process.emitWarning = emitWarning;
        }
        assert.deepEqual(
          output.created.map(({ id }) => id),
          ['index.html']
        );
        assert.deepEqual(listFiles(path.join(root, 'site')), [
          'public/index.html',
        ]);
        assert.equal(warnings.length, 1);
        assert.match(
          warnings[0],
          /s3:\/\/bucket\/assets\/site\/\.\.\/lib\/config\.mjs/
        );
      }
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
