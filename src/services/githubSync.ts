import {
  DEFAULT_SYNC_BRANCH,
  DEFAULT_SYNC_PATH,
  DEFAULT_SYNC_REPO,
} from '../config/version';
import type { QingjiStoreData, SyncConfig } from '../types/models';
import { mergeStoreData } from './mergeData';
import { normalizeStoreData, serializeStoreToJSON } from './storage';

const GITHUB_API_BASE = 'https://api.github.com';

export interface GitHubFileResponse {
  sha: string;
  content: string;
  encoding?: string;
}

export interface SyncResult {
  mergedData: QingjiStoreData;
  sha: string;
  createdRemote: boolean;
  remoteHadData: boolean;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  fileExists?: boolean;
}

/**
 * Chunked UTF-8 -> Base64 encoder safe for large JSON files & CJK characters.
 */
export function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Chunked Base64 -> UTF-8 decoder safe for GitHub Contents API multi-line base64.
 */
export function decodeBase64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function sanitizePath(rawPath: string): string {
  const trimmed = (rawPath || DEFAULT_SYNC_PATH).trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed || trimmed.includes('..')) {
    return DEFAULT_SYNC_PATH;
  }
  return trimmed;
}

function encodeRepoPath(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function buildHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export function isSyncConfigReady(config: SyncConfig): boolean {
  return Boolean(
    config.enabled &&
      config.username.trim() &&
      (config.repo || DEFAULT_SYNC_REPO).trim() &&
      config.token.trim()
  );
}

function getNormalizedParams(config: SyncConfig) {
  return {
    owner: config.username.trim(),
    repo: (config.repo || DEFAULT_SYNC_REPO).trim(),
    branch: (config.branch || DEFAULT_SYNC_BRANCH).trim(),
    path: sanitizePath(config.path),
    token: config.token.trim(),
  };
}

/**
 * Verify GitHub PAT, repository access, and target file status without mutating anything.
 */
export async function testGitHubConnection(config: SyncConfig): Promise<ConnectionTestResult> {
  const { owner, repo, branch, path, token } = getNormalizedParams(config);
  if (!owner || !repo || !token) {
    return { ok: false, message: '请先填写 GitHub 用户名、仓库名和 Personal Access Token' };
  }

  try {
    const repoResp = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { headers: buildHeaders(token), cache: 'no-store' }
    );

    if (repoResp.status === 401) {
      return { ok: false, message: 'Token 无效或已过期（401），请检查 PAT 权限' };
    }
    if (repoResp.status === 403) {
      return { ok: false, message: '无权访问该仓库（403），请确认 PAT 已开启 Contents 读写权限' };
    }
    if (repoResp.status === 404) {
      return { ok: false, message: `找不到仓库 ${owner}/${repo}（404），请检查用户名或仓库名` };
    }
    if (!repoResp.ok) {
      return { ok: false, message: `仓库校验失败（HTTP ${repoResp.status}）` };
    }

    const repoInfo = (await repoResp.json()) as { permissions?: { push?: boolean } };
    if (repoInfo.permissions && repoInfo.permissions.push === false) {
      return { ok: false, message: '该 Token 仅有只读权限，请授予仓库 Contents 写权限' };
    }

    const fileUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
      repo
    )}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(branch)}`;
    const fileResp = await fetch(fileUrl, { headers: buildHeaders(token), cache: 'no-store' });

    if (fileResp.status === 404) {
      return {
        ok: true,
        fileExists: false,
        message: `连接成功！${repo}/${path} 尚未创建，首次同步时将自动创建（不会影响仓库内其他文件）。`,
      };
    }

    if (fileResp.ok) {
      return {
        ok: true,
        fileExists: true,
        message: `连接成功！已检测到云端数据文件 ${repo}/${path}，可立即安全增量合并。`,
      };
    }

    return { ok: false, message: `检查数据文件失败（HTTP ${fileResp.status}）` };
  } catch (err) {
    return {
      ok: false,
      message: `网络请求失败：${err instanceof Error ? err.message : '请检查网络连接'}`,
    };
  }
}

export async function fetchRemoteStoreFile(
  config: SyncConfig
): Promise<{ exists: false } | { exists: true; sha: string; data: QingjiStoreData }> {
  const { owner, repo, branch, path, token } = getNormalizedParams(config);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(branch)}`;

  const resp = await fetch(url, {
    headers: buildHeaders(token),
    cache: 'no-store',
  });

  if (resp.status === 404) {
    return { exists: false };
  }

  if (!resp.ok) {
    throw new Error(`拉取云端文件失败（HTTP ${resp.status}）`);
  }

  const json = (await resp.json()) as GitHubFileResponse;
  if (!json.content || !json.sha) {
    throw new Error('云端文件格式异常，缺少内容或 SHA');
  }

  const decoded = decodeBase64ToUtf8(json.content);
  const parsed = JSON.parse(decoded);
  return {
    exists: true,
    sha: json.sha,
    data: normalizeStoreData(parsed),
  };
}

async function putRemoteStoreFile(
  config: SyncConfig,
  data: QingjiStoreData,
  sha?: string,
  commitMessage?: string
): Promise<{ status: number; sha?: string; errorText?: string }> {
  const { owner, repo, branch, path, token } = getNormalizedParams(config);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${encodeRepoPath(path)}`;

  const body: Record<string, string> = {
    message: commitMessage || `chore(qingji): sync data (${new Date().toISOString()})`,
    content: encodeUtf8ToBase64(serializeStoreToJSON(data)),
    branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (resp.ok) {
    const json = (await resp.json()) as { content?: { sha?: string } };
    return { status: resp.status, sha: json.content?.sha || sha };
  }

  let errorText = `HTTP ${resp.status}`;
  try {
    const errJson = (await resp.json()) as { message?: string };
    if (errJson.message) errorText = `${resp.status}: ${errJson.message}`;
  } catch {
    // ignore
  }
  return { status: resp.status, errorText };
}

/**
 * Full safe two-way sync strictly scoped to `pwa-data/qingji/qingji.json`:
 * 1. Fetch remote file (404 -> will auto-create).
 * 2. Record-level incremental merge via id + updatedAt + deletedAt.
 * 3. PUT merged payload back with SHA; on 409 Conflict, re-fetch latest SHA, re-merge, and retry up to 3 times.
 */
export async function syncWithGitHub(
  config: SyncConfig,
  localData: QingjiStoreData,
  options?: {
    mode?: 'sync' | 'pull' | 'push';
    onBeforeFirstMerge?: () => void;
  }
): Promise<SyncResult> {
  const mode = options?.mode ?? 'sync';
  let currentLocal = localData;
  let hasCalledSnapshotHook = false;

  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remote = await fetchRemoteStoreFile(config);

    if (!remote.exists) {
      if (mode === 'pull') {
        throw new Error(`云端尚不存在 ${config.path || DEFAULT_SYNC_PATH}，请先推送或执行同步`);
      }
      const putRes = await putRemoteStoreFile(
        config,
        currentLocal,
        undefined,
        `chore(qingji): initialize ${sanitizePath(config.path)}`
      );
      if (putRes.status === 200 || putRes.status === 201) {
        return {
          mergedData: currentLocal,
          sha: putRes.sha || '',
          createdRemote: true,
          remoteHadData: false,
        };
      }
      if (putRes.status === 409 || putRes.status === 422) {
        // Race condition: file was created concurrently; retry loop
        continue;
      }
      throw new Error(`创建云端数据失败（${putRes.errorText}）`);
    }

    // Remote file exists
    if (!hasCalledSnapshotHook && options?.onBeforeFirstMerge) {
      options.onBeforeFirstMerge();
      hasCalledSnapshotHook = true;
    }

    const merged = mode === 'push' ? currentLocal : mergeStoreData(currentLocal, remote.data);

    if (mode === 'pull') {
      return {
        mergedData: merged,
        sha: remote.sha,
        createdRemote: false,
        remoteHadData: true,
      };
    }

    const putRes = await putRemoteStoreFile(config, merged, remote.sha);
    if (putRes.status === 200 || putRes.status === 201) {
      return {
        mergedData: merged,
        sha: putRes.sha || remote.sha,
        createdRemote: false,
        remoteHadData: true,
      };
    }

    if ((putRes.status === 409 || putRes.status === 422) && attempt < maxAttempts) {
      // Conflict detected: preserve merged state as new local base and re-fetch latest remote SHA
      currentLocal = merged;
      await new Promise((r) => setTimeout(r, 250 * attempt));
      continue;
    }

    throw new Error(`云端写入失败（${putRes.errorText}）`);
  }

  throw new Error('云端同步多次冲突，请稍后重试');
}
