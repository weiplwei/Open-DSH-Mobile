import type {
  HostSettingsMutateResponse,
  HostSettingsOp,
  HostSettingsResponse,
  SessionProjections,
} from './types';

export type PermissionPresetKind = 'read-only' | 'workspace-write' | 'danger-full-access' | 'custom';

export type PermissionPresetOption = {
  id: string;
  label: string;
  description?: string;
  kind: PermissionPresetKind;
};

export type HostPermissionSettings = {
  defaultPreset?: string;
  presets: PermissionPresetOption[];
  revision?: number;
  writable: boolean;
  hasNamespace: boolean;
};

const STANDARD_ORDER = ['read-only', 'workspace-write', 'danger-full-access'] as const;

const KNOWN_LABELS: Record<string, string> = {
  'read-only': '仅可查看',
  readonly: '仅可查看',
  'view-only': '仅可查看',
  'workspace-write': '工作区内修改',
  workspace_write: '工作区内修改',
  'danger-full-access': '完全权限',
  'full-access': '完全权限',
  full: '完全权限',
};

export const DEFAULT_PERMISSION_PRESETS: PermissionPresetOption[] = [
  { id: 'read-only', label: '仅可查看', kind: 'read-only' },
  { id: 'workspace-write', label: '工作区内修改', kind: 'workspace-write' },
  { id: 'danger-full-access', label: '完全权限', kind: 'danger-full-access' },
];

/** Maps a permission preset identifier or alias to its visual shield variant. */
export function classifyPermissionPresetKind(id: string): PermissionPresetKind {
  const normalized = id.trim().toLowerCase();
  if (normalized === 'read-only' || normalized === 'readonly' || normalized === 'view-only') {
    return 'read-only';
  }
  if (normalized === 'workspace-write' || normalized === 'workspace_write') {
    return 'workspace-write';
  }
  if (normalized === 'danger-full-access' || normalized === 'full-access' || normalized === 'full') {
    return 'danger-full-access';
  }
  return 'custom';
}

function localizedLabelFor(id: string, rawName?: string): string {
  const normalized = id.trim().toLowerCase();
  if (KNOWN_LABELS[normalized]) return KNOWN_LABELS[normalized];
  if (rawName && rawName.trim()) return rawName.trim();
  return id;
}

/** Extracts permission preset catalog and host default preset from `/host-settings`. */
export function extractHostPermissionSettings(response: HostSettingsResponse | null | undefined): HostPermissionSettings {
  const ns = response?.namespaces?.find((item) => item && item.ns === 'permission');
  if (!ns) {
    return {
      defaultPreset: undefined,
      presets: DEFAULT_PERMISSION_PRESETS,
      revision: undefined,
      writable: response?.writable !== false,
      hasNamespace: false,
    };
  }

  const value = ns.value && typeof ns.value === 'object' ? ns.value : {};
  const defaultPreset = typeof value.defaultPreset === 'string' && value.defaultPreset.trim()
    ? value.defaultPreset.trim()
    : undefined;
  const rawPresets = value.presets && typeof value.presets === 'object' && !Array.isArray(value.presets)
    ? (value.presets as Record<string, unknown>)
    : null;

  const built: PermissionPresetOption[] = [];
  if (rawPresets) {
    for (const [id, entry] of Object.entries(rawPresets)) {
      if (!id) continue;
      const meta = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
      const rawName = typeof meta.name === 'string' ? meta.name : undefined;
      const description = typeof meta.description === 'string' && meta.description.trim()
        ? meta.description.trim()
        : undefined;
      built.push({
        id,
        label: localizedLabelFor(id, rawName),
        ...(description ? { description } : {}),
        kind: classifyPermissionPresetKind(id),
      });
    }
  }

  const ordered = built.length > 0
    ? [...built].sort((a, b) => {
        const ai = STANDARD_ORDER.indexOf(a.id as (typeof STANDARD_ORDER)[number]);
        const bi = STANDARD_ORDER.indexOf(b.id as (typeof STANDARD_ORDER)[number]);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.id.localeCompare(b.id);
      })
    : DEFAULT_PERMISSION_PRESETS;

  return {
    defaultPreset,
    presets: ordered,
    revision: typeof ns.revision === 'number' ? ns.revision : undefined,
    writable: response?.writable !== false,
    hasNamespace: true,
  };
}

function readPresetString(candidate: unknown): string | undefined {
  if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return undefined;
  const record = candidate as Record<string, unknown>;
  for (const key of ['preset', 'current', 'id', 'value', 'mode', 'sandbox']) {
    const nested = record[key];
    if (typeof nested === 'string' && nested.trim()) return nested.trim();
  }
  return undefined;
}

/** Extracts an explicit permission preset identifier from session projections if present. */
export function extractExplicitSessionPermissionPreset(projections: SessionProjections | null | undefined): string | undefined {
  if (!projections || typeof projections !== 'object') return undefined;
  for (const field of ['permissionPreset', 'permission', 'permissions', 'sandbox'] as const) {
    const value = readPresetString(projections[field]);
    if (value) return value;
  }
  return undefined;
}

/** Reads the active session permission preset defensively from session projections. */
export function extractSessionPermissionPreset(
  projections: SessionProjections | null | undefined,
  fallbackDefault?: string,
): string {
  const explicit = extractExplicitSessionPermissionPreset(projections);
  if (explicit) return explicit;
  if (fallbackDefault && fallbackDefault.trim()) return fallbackDefault.trim();
  return 'workspace-write';
}

/** Returns the human-readable localized label for a permission preset identifier. */
export function permissionPresetLabel(presetId: string | undefined, options?: PermissionPresetOption[]): string {
  if (!presetId) return '工作区内修改';
  const matched = options?.find((item) => item.id === presetId);
  if (matched) return matched.label;
  return localizedLabelFor(presetId);
}

export type HostSettingsClient = {
  getHostSettings: () => Promise<HostSettingsResponse>;
  mutateHostSettings: (ns: string, ops: HostSettingsOp[], expectedRevision?: number) => Promise<HostSettingsMutateResponse>;
};

function mergeMutatedPermissionNamespace(
  current: HostPermissionSettings | null,
  mutated: HostSettingsMutateResponse,
  fallbackPresetId: string,
): HostPermissionSettings {
  const base = current ?? {
    presets: DEFAULT_PERMISSION_PRESETS,
    writable: true,
    hasNamespace: true,
  };
  const nextDefault = typeof mutated.namespace?.value?.defaultPreset === 'string' && mutated.namespace.value.defaultPreset.trim()
    ? mutated.namespace.value.defaultPreset.trim()
    : fallbackPresetId;
  return {
    ...base,
    defaultPreset: nextDefault,
    revision: typeof mutated.namespace?.revision === 'number' ? mutated.namespace.revision : base.revision,
    hasNamespace: true,
  };
}

function isSettingsConflictError(cause: unknown): boolean {
  if (!cause || typeof cause !== 'object') return false;
  const code = (cause as { code?: unknown }).code;
  if (code === 'settings-conflict') return true;
  const message = (cause as { message?: unknown }).message;
  return typeof message === 'string' && message.includes('settings-conflict');
}

/** Updates host `permission.defaultPreset`, retrying once with a fresh revision on `settings-conflict`. */
export async function saveDefaultPermissionPreset(
  api: HostSettingsClient,
  current: HostPermissionSettings | null,
  presetId: string,
): Promise<HostPermissionSettings> {
  const ops: HostSettingsOp[] = [{ op: 'set', path: ['defaultPreset'], value: presetId }];
  try {
    const mutated = await api.mutateHostSettings('permission', ops, current?.revision);
    return mergeMutatedPermissionNamespace(current, mutated, presetId);
  } catch (cause) {
    if (!isSettingsConflictError(cause)) throw cause;
    const latest = extractHostPermissionSettings(await api.getHostSettings());
    const mutated = await api.mutateHostSettings('permission', ops, latest.revision);
    return mergeMutatedPermissionNamespace(latest, mutated, presetId);
  }
}
