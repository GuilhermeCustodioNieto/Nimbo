import { type IDBPDatabase, openDB } from "idb";

/** Rascunho local de uma nota com alterações ainda não confirmadas pelo servidor. */
export interface Draft {
  noteId: string;
  content: string;
  /** Versão do servidor sobre a qual o rascunho foi escrito. */
  baseVersion: number;
  updatedAt: number;
}

export interface DraftStore {
  get(noteId: string): Promise<Draft | undefined>;
  put(draft: Draft): Promise<void>;
  delete(noteId: string): Promise<void>;
}

const DB_NAME = "nimbo";
const STORE = "drafts";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "noteId" });
      }
    },
  });
  return dbPromise;
}

/**
 * Rascunhos em IndexedDB. Falhas (modo privado, cota) são silenciosas:
 * o app continua funcionando, apenas sem a recuperação local.
 */
export const indexedDbDrafts: DraftStore = {
  async get(noteId) {
    try {
      return (await (await db()).get(STORE, noteId)) as Draft | undefined;
    } catch {
      return undefined;
    }
  },
  async put(draft) {
    try {
      await (await db()).put(STORE, draft);
    } catch {
      // ignora
    }
  },
  async delete(noteId) {
    try {
      await (await db()).delete(STORE, noteId);
    } catch {
      // ignora
    }
  },
};

/** Limpa todos os rascunhos (ao sair da conta). */
export async function clearDrafts(): Promise<void> {
  try {
    await (await db()).clear(STORE);
  } catch {
    // ignora
  }
}
