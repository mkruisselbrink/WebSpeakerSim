// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded session & IndexedDB persistence runtime (`wss-session-runtime.ts`)
 * isolating `stagebus/session`, `stagebus/session/browser`, and `idb-repository.ts`
 * out of the initial entry bundle.
 */

import {
  DocumentSessionManager,
  IdbAssetStore,
  IdbDraftStore,
  type DocumentReplacedReason,
  type SessionStateSnapshot,
} from 'stagebus/session';
import { BrowserSessionEnv, createTextFilePickerDriver } from 'stagebus/session/browser';
import type { StoragePersistenceError } from 'stagebus/state';
import type { SbusToastVariant } from 'stagebus/ui/controllers';
import type { SessionConflictAction } from 'stagebus/ui/session-conflict-dialog';
import { slugifyFilename } from 'stagebus/utils';
import {
  SessionStorageRepository,
  createWssSessionIdbRepository,
} from '../persistence/idb-repository.js';
import { WSS_PROJECT_PICKER_TYPES } from '../persistence/project-file-io.js';
import {
  wssProjectCodec,
  type WssDraftExtras,
  type WssDraftMeta,
  type WssSessionDocument,
} from '../persistence/wss-project-codec.js';
import { loadDemoPresetScene } from '../presets/preset-index.js';
import type { ProjectStore } from '../state/project-store.js';

/** Maximum retention window (14 days) for orphaned `'embedded'` drafts in `wss-session-db`. */
export const WSS_EMBEDDED_DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/** Shared IndexedDB stores provisioned for `?embed=1` Event Sim and Speaker Card modes. */
export interface WssEmbedPersistence {
  readonly repo: ReturnType<typeof createWssSessionIdbRepository>;
  readonly draftStore: IdbDraftStore<WssSessionDocument, WssDraftExtras>;
  readonly assetStore: IdbAssetStore;
  readonly filePicker: ReturnType<typeof createTextFilePickerDriver>;
}

/** Complete standalone multi-tab session runtime wired to `wss-session-db` v1. */
export interface WssSessionRuntime extends WssEmbedPersistence {
  readonly speakerRepo: SessionStorageRepository;
  readonly session: DocumentSessionManager<
    WssSessionDocument,
    WssDraftMeta,
    string,
    WssDraftExtras
  >;
}

/** Configuration options for {@link createWssSessionRuntime}. */
export interface WssSessionRuntimeOptions {
  readonly preferFallback?: () => boolean;
  readonly onStorageError?: (error: StoragePersistenceError) => void;
  readonly onDocumentReplaced?: (
    doc: WssSessionDocument | null,
    reason: DocumentReplacedReason,
  ) => void;
}

/** Type alias for the standalone session snapshot emitted by `DocumentSessionManager`. */
export type WssSessionSnapshot = SessionStateSnapshot<
  WssSessionDocument,
  WssDraftMeta,
  string,
  WssDraftExtras
>;

/** Creates the shared `wss-session-db` v1 stores and fallback-capable text file picker for embed mode. */
export function createWssEmbedPersistence(options?: {
  readonly preferFallback?: () => boolean;
  readonly onStorageError?: (error: StoragePersistenceError) => void;
}): WssEmbedPersistence {
  const repo = createWssSessionIdbRepository({
    onError: options?.onStorageError,
  });
  const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
  const assetStore = new IdbAssetStore(repo);
  const filePicker = createTextFilePickerDriver({
    mimeType: 'application/json',
    inputAccept: '.wss-project.json,.json,application/json',
    fallbackOpenName: 'project.wss-project.json',
    openTypes: WSS_PROJECT_PICKER_TYPES,
    saveTypes: WSS_PROJECT_PICKER_TYPES,
    preferFallback: options?.preferFallback,
  });
  return { repo, draftStore, assetStore, filePicker };
}

/** Creates the standalone multi-tab `DocumentSessionManager` runtime backed by `wss-session-db` v1. */
export function createWssSessionRuntime(options: WssSessionRuntimeOptions): WssSessionRuntime {
  const base = createWssEmbedPersistence({
    preferFallback: options.preferFallback,
    onStorageError: options.onStorageError,
  });
  const speakerRepo = new SessionStorageRepository(base.repo);
  const session = new DocumentSessionManager<
    WssSessionDocument,
    WssDraftMeta,
    string,
    WssDraftExtras
  >({
    codec: wssProjectCodec,
    draftStore: base.draftStore,
    assetStore: base.assetStore,
    env: new BrowserSessionEnv({
      tabStorageKey: 'wss.tab.docId',
      lockPrefix: 'wss-doc-',
      docQueryParam: 'doc',
    }),
    filePicker: base.filePicker,
    channelName: 'wss-session-presence',
    fileExtension: '.wss-project.json',
    draftScope: 'standalone',
    pruneEmbeddedDraftsMaxAgeMs: WSS_EMBEDDED_DRAFT_MAX_AGE_MS,
    onDocumentReplaced: options.onDocumentReplaced,
  });
  return { ...base, speakerRepo, session };
}

/** Captures a serializable `WssSessionDocument` snapshot from `ProjectStore`. */
export function captureStoreSessionDocument(store: ProjectStore): WssSessionDocument {
  return {
    scene: store.scene,
    colormap: store.view.colormap,
    customSpeakers: store.speakers.getCustom(),
  };
}

/** Serializes a `WssSessionDocument` and suggests a clean `.wss-project.json` filename. */
export function serializeWssExportBundle(doc: WssSessionDocument): {
  readonly content: string;
  readonly suggestedName: string;
} {
  return {
    content: wssProjectCodec.serialize(doc) as string,
    suggestedName: `${slugifyFilename(wssProjectCodec.getTitle(doc), 'project')}.wss-project.json`,
  };
}

/** Resolves a `<sbus-session-conflict-dialog>` user action against `DocumentSessionManager`. */
export async function dispatchConflictResolution(
  session: WssSessionRuntime['session'],
  action: SessionConflictAction,
): Promise<void> {
  const actions: Record<SessionConflictAction, () => Promise<unknown>> = {
    open_as_copy: () => session.openAsCopy(),
    view_read_only: () => session.viewReadOnly(),
    take_over: () => session.takeOver(),
    reload_from_disk: () => session.reloadFromDisk(),
    overwrite_disk: () => session.overwriteDisk(),
    save_as_copy: () => session.saveAsToDisk(),
    back_to_start: () => session.returnToPicker(),
    dismiss: () => session.dismissConflict(),
  };
  await actions[action]();
}

/** Loads a demo venue preset by ID and activates it in `DocumentSessionManager`. */
export async function openPresetInSession(
  rt: WssSessionRuntime,
  store: ProjectStore,
  presetId: string,
): Promise<void> {
  const scene = await loadDemoPresetScene(presetId);
  await rt.session.openFromTemplate({
    scene,
    colormap: store.view.colormap,
    customSpeakers: store.speakers.getCustom(),
  });
}

/** Performs standalone/embedded disk save or Save As export with user toast feedback. */
export async function executeSessionFileSave(params: {
  readonly rt: WssSessionRuntime;
  readonly store: ProjectStore;
  readonly isAs: boolean;
  readonly isEmbedded: boolean;
  readonly isReadOnly: boolean;
  readonly embedSave?: () => Promise<unknown>;
  readonly onToast: (message: string, variant?: SbusToastVariant, durationMs?: number) => void;
}): Promise<void> {
  if (params.isAs) {
    if (params.isEmbedded) {
      const { content, suggestedName } = serializeWssExportBundle(
        captureStoreSessionDocument(params.store),
      );
      const res = await params.rt.filePicker.saveFileAs(content, suggestedName);
      if (res.saved) params.onToast('Exported .wss-project.json', 'success', 2500);
      return;
    }
    const saved = await params.rt.session.saveAsToDisk();
    if (saved) params.onToast('Saved copy to .wss-project.json', 'success', 2500);
    return;
  }
  if (params.isEmbedded) {
    if (params.isReadOnly) {
      params.onToast('View-only session: saving is disabled.', 'error', 3600);
      return;
    }
    await params.embedSave?.();
    return;
  }
  if (params.isReadOnly) {
    params.onToast('Read-only session: Open as Copy or Take Over to edit.', 'error', 3600);
    return;
  }
  const saved = await params.rt.session.saveToDisk();
  if (saved) params.onToast('Saved .wss-project.json', 'success', 2500);
}

/** Performs standalone/embedded `.wss-project.json` file open or import. */
export async function executeSessionFileOpen(params: {
  readonly rt: WssSessionRuntime;
  readonly isEmbedded: boolean;
  readonly isReadOnly: boolean;
  readonly embedImport?: (filename: string, content: string) => Promise<unknown>;
  readonly onToast: (message: string, variant?: SbusToastVariant, durationMs?: number) => void;
}): Promise<void> {
  if (params.isEmbedded) {
    if (params.isReadOnly) {
      params.onToast('View-only session: import is disabled.', 'error', 3600);
      return;
    }
    const opened = await params.rt.filePicker.openFile();
    if (opened) await params.embedImport?.(opened.name, opened.content);
    return;
  }
  await params.rt.session.openFileFromPicker();
}
