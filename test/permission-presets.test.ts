import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyPermissionPresetKind,
  DEFAULT_PERMISSION_PRESETS,
  extractExplicitSessionPermissionPreset,
  extractHostPermissionSettings,
  extractSessionPermissionPreset,
  permissionPresetLabel,
  saveDefaultPermissionPreset,
} from '../src/lib/permission-presets';

test('classifyPermissionPresetKind handles standard IDs, aliases, and custom IDs', () => {
  assert.equal(classifyPermissionPresetKind('read-only'), 'read-only');
  assert.equal(classifyPermissionPresetKind('readonly'), 'read-only');
  assert.equal(classifyPermissionPresetKind('view-only'), 'read-only');
  assert.equal(classifyPermissionPresetKind('workspace-write'), 'workspace-write');
  assert.equal(classifyPermissionPresetKind('danger-full-access'), 'danger-full-access');
  assert.equal(classifyPermissionPresetKind('full-access'), 'danger-full-access');
  assert.equal(classifyPermissionPresetKind('full'), 'danger-full-access');
  assert.equal(classifyPermissionPresetKind('enterprise-custom'), 'custom');
});

test('extractHostPermissionSettings orders standard presets, preserves custom presets, and tracks revision', () => {
  const parsed = extractHostPermissionSettings({
    ok: true,
    writable: true,
    namespaces: [
      { ns: 'ui-chat', value: { enabled: true }, revision: 1 },
      {
        ns: 'permission',
        revision: 4,
        value: {
          defaultPreset: 'danger-full-access',
          presets: {
            'danger-full-access': { name: 'Full access', description: 'Unrestricted' },
            'custom-sandbox': { name: 'Custom Sandbox', description: 'Restricted network' },
            'workspace-write': { name: 'Workspace Write' },
            'read-only': { name: 'Read Only' },
          },
        },
      },
    ],
  });

  assert.equal(parsed.hasNamespace, true);
  assert.equal(parsed.writable, true);
  assert.equal(parsed.revision, 4);
  assert.equal(parsed.defaultPreset, 'danger-full-access');
  assert.deepEqual(
    parsed.presets.map((item) => [item.id, item.label, item.kind]),
    [
      ['read-only', '仅可查看', 'read-only'],
      ['workspace-write', '工作区内修改', 'workspace-write'],
      ['danger-full-access', '完全权限', 'danger-full-access'],
      ['custom-sandbox', 'Custom Sandbox', 'custom'],
    ],
  );
  assert.equal(parsed.presets[2]?.description, 'Unrestricted');
});

test('extractHostPermissionSettings falls back to standard presets when presets catalog is empty or absent', () => {
  const missingNs = extractHostPermissionSettings({ ok: true, writable: false, namespaces: [] });
  assert.equal(missingNs.hasNamespace, false);
  assert.equal(missingNs.writable, false);
  assert.deepEqual(missingNs.presets, DEFAULT_PERMISSION_PRESETS);

  const emptyPresets = extractHostPermissionSettings({
    ok: true,
    namespaces: [{ ns: 'permission', revision: 2, value: { defaultPreset: 'read-only' } }],
  });
  assert.equal(emptyPresets.hasNamespace, true);
  assert.equal(emptyPresets.defaultPreset, 'read-only');
  assert.deepEqual(emptyPresets.presets, DEFAULT_PERMISSION_PRESETS);
});

test('extractSessionPermissionPreset supports string and object projection shapes and fallbacks', () => {
  assert.equal(extractSessionPermissionPreset({ permissionPreset: 'danger-full-access' }), 'danger-full-access');
  assert.equal(extractSessionPermissionPreset({ permission: { current: 'read-only' } }), 'read-only');
  assert.equal(extractSessionPermissionPreset({ permissions: { preset: 'workspace-write' } }), 'workspace-write');
  assert.equal(extractSessionPermissionPreset({ sandbox: { mode: 'danger-full-access' } }), 'danger-full-access');
  assert.equal(extractSessionPermissionPreset({}, 'danger-full-access'), 'danger-full-access');
  assert.equal(extractSessionPermissionPreset(null), 'workspace-write');
});

test('permissionPresetLabel resolves option labels, built-in Chinese labels, and custom raw IDs', () => {
  assert.equal(permissionPresetLabel('read-only'), '仅可查看');
  assert.equal(permissionPresetLabel('workspace-write'), '工作区内修改');
  assert.equal(permissionPresetLabel('danger-full-access'), '完全权限');
  assert.equal(
    permissionPresetLabel('custom-id', [{ id: 'custom-id', label: '自定义档', kind: 'custom' }]),
    '自定义档',
  );
  assert.equal(permissionPresetLabel('unknown-tier'), 'unknown-tier');
  assert.equal(extractExplicitSessionPermissionPreset({}), undefined);
  assert.equal(extractExplicitSessionPermissionPreset({ permissionPreset: 'read-only' }), 'read-only');
});

test('saveDefaultPermissionPreset updates defaultPreset and retries once on settings-conflict', async () => {
  let mutateCalls = 0;
  const api = {
    async getHostSettings() {
      return {
        ok: true,
        writable: true,
        namespaces: [
          {
            ns: 'permission',
            revision: 9,
            value: {
              defaultPreset: 'workspace-write',
              presets: { 'read-only': {}, 'workspace-write': {}, 'danger-full-access': {} },
            },
          },
        ],
      };
    },
    async mutateHostSettings(_ns: string, _ops: { op: string; path: string[]; value?: unknown }[], expectedRevision?: number) {
      mutateCalls += 1;
      if (mutateCalls === 1) {
        assert.equal(expectedRevision, 3);
        throw Object.assign(new Error('settings-conflict'), { code: 'settings-conflict' });
      }
      assert.equal(expectedRevision, 9);
      return {
        ok: true,
        namespace: { ns: 'permission', revision: 10, value: { defaultPreset: 'danger-full-access' } },
      };
    },
  };

  const current = extractHostPermissionSettings({
    ok: true,
    writable: true,
    namespaces: [{ ns: 'permission', revision: 3, value: { defaultPreset: 'workspace-write' } }],
  });
  const next = await saveDefaultPermissionPreset(api, current, 'danger-full-access');
  assert.equal(mutateCalls, 2);
  assert.equal(next.defaultPreset, 'danger-full-access');
  assert.equal(next.revision, 10);
});
