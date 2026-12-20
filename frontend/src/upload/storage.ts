/*
 * Saved analyses, stored per account in IndexedDB.
 * Nothing leaves the browser.
 */

import type { DemoData } from "../types";
import type { PipelineReport } from "./pipeline";

export const SAMPLE_DATASET_ID = "sample";

export interface StoredDataset {
  id: string;
  owner: string;
  name: string;
  fileName: string;
  createdAt: string;
  data: DemoData;
  report: PipelineReport;
}

export type DatasetSummary = Omit<StoredDataset, "data" | "report"> & {
  products: number;
  rows: number;
  asOfDate: string;
};

const DB_NAME = "decisiontwin";
const STORE = "datasets";
const ACTIVE_KEY = "decisiontwin.activeDataset.v1";
export const DATASETS_EVENT = "decisiontwin:datasets";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("owner", "owner");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("Browser storage is unavailable. Private browsing can block it."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("Storage request failed."));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Storage request was aborted."));
    });
  } finally {
    db.close();
  }
}

function notify() {
  window.dispatchEvent(new Event(DATASETS_EVENT));
}

export async function saveDataset(dataset: StoredDataset) {
  await withStore("readwrite", store => store.put(dataset));
  notify();
}

export async function getDataset(id: string): Promise<StoredDataset | null> {
  const result = await withStore<StoredDataset | undefined>(
    "readonly",
    store => store.get(id)
  );
  return result ?? null;
}

export async function deleteDataset(id: string, owner: string) {
  await withStore("readwrite", store => store.delete(id));
  if (getActiveDatasetId(owner) === id) setActiveDatasetId(owner, SAMPLE_DATASET_ID);
  notify();
}

export async function listDatasets(owner: string): Promise<DatasetSummary[]> {
  const all = await withStore<StoredDataset[]>(
    "readonly",
    store => store.index("owner").getAll(owner)
  );

  return all
    .map(({ data, report, ...meta }) => ({
      ...meta,
      products: data.products.length,
      rows: report.rows_read,
      asOfDate: data.as_of_date,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function newDatasetId() {
  return `ds_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getActiveDatasetId(owner: string): string {
  try {
    const map = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? "{}");
    return typeof map[owner] === "string" ? map[owner] : SAMPLE_DATASET_ID;
  } catch {
    return SAMPLE_DATASET_ID;
  }
}

export function setActiveDatasetId(owner: string, id: string) {
  let map: Record<string, string> = {};
  try {
    map = JSON.parse(localStorage.getItem(ACTIVE_KEY) ?? "{}");
  } catch {
    map = {};
  }
  map[owner] = id;
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(map));
  notify();
}
