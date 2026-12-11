import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { UnifiedConfig } from '../../../types/index';

export interface SavedEvaluation {
  /** Stable identifier for the saved evaluation configuration. */
  id: string;
  /** User-facing name. Defaults to the description or a timestamped label. */
  name: string;
  /** When the evaluation was last saved (ISO 8601). */
  updatedAt: string;
  /** The full evaluation config captured at save time. */
  config: Partial<UnifiedConfig>;
  /** The eval run id produced by the most recent run of this config, if any. */
  lastEvalId?: string;
}

interface SavedEvaluationsState {
  evaluations: SavedEvaluation[];
  /** Create a new saved evaluation or update an existing one by id. Returns the id. */
  save: (config: Partial<UnifiedConfig>, options?: { id?: string; name?: string }) => string;
  /** Update metadata (e.g. lastEvalId) on an existing saved evaluation. */
  patch: (id: string, updates: Partial<Pick<SavedEvaluation, 'name' | 'lastEvalId'>>) => void;
  remove: (id: string) => void;
  get: (id: string | undefined) => SavedEvaluation | undefined;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `eval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultName(config: Partial<UnifiedConfig>): string {
  const description = typeof config.description === 'string' ? config.description.trim() : '';
  if (description) {
    return description;
  }
  return `Evaluation ${new Date().toLocaleString()}`;
}

export const useSavedEvaluations = create<SavedEvaluationsState>()(
  persist(
    (set, get) => ({
      evaluations: [],
      save: (config, options = {}) => {
        const id = options.id ?? generateId();
        const now = new Date().toISOString();
        const name = options.name?.trim() || defaultName(config);
        const existing = get().evaluations.find((entry) => entry.id === id);
        // Deep clone so later edits to the working config do not mutate the snapshot.
        const snapshot = structuredClone(config);

        set((state) => {
          if (existing) {
            return {
              evaluations: state.evaluations.map((entry) =>
                entry.id === id ? { ...entry, name, updatedAt: now, config: snapshot } : entry,
              ),
            };
          }
          return {
            evaluations: [
              { id, name, updatedAt: now, config: snapshot, lastEvalId: undefined },
              ...state.evaluations,
            ],
          };
        });
        return id;
      },
      patch: (id, updates) => {
        set((state) => ({
          evaluations: state.evaluations.map((entry) =>
            entry.id === id ? { ...entry, ...updates } : entry,
          ),
        }));
      },
      remove: (id) => {
        set((state) => ({
          evaluations: state.evaluations.filter((entry) => entry.id !== id),
        }));
      },
      get: (id) => (id ? get().evaluations.find((entry) => entry.id === id) : undefined),
    }),
    {
      name: 'promptfoo-saved-evaluations',
      version: 1,
    },
  ),
);
