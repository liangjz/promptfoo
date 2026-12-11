import { beforeEach, describe, expect, it } from 'vitest';
import { useSavedEvaluations } from './savedEvaluations';

describe('useSavedEvaluations', () => {
  beforeEach(() => {
    useSavedEvaluations.setState({ evaluations: [] });
  });

  it('saves a new evaluation with a snapshot of the config', () => {
    const config = {
      description: 'Tone check',
      providers: [{ id: 'openai:gpt-4o' }],
      prompts: ['Hello'],
      tests: [{ vars: { name: 'a' } }],
    };

    const id = useSavedEvaluations.getState().save(config);

    const saved = useSavedEvaluations.getState().get(id);
    expect(saved?.name).toBe('Tone check');
    expect(saved?.config).toEqual(config);
    expect(useSavedEvaluations.getState().evaluations).toHaveLength(1);
  });

  it('produces independent snapshots that do not mutate after external changes', () => {
    const config = { description: 'A', prompts: ['one'] };
    const id = useSavedEvaluations.getState().save(config);
    config.prompts.push('two');

    expect(useSavedEvaluations.getState().get(id)?.config.prompts).toEqual(['one']);
  });

  it('updates an existing evaluation when saving with the same id', () => {
    const id = useSavedEvaluations.getState().save({ description: 'First' });
    const secondId = useSavedEvaluations
      .getState()
      .save({ description: 'Second' }, { id, name: 'Renamed' });

    expect(secondId).toBe(id);
    const all = useSavedEvaluations.getState().evaluations;
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('Renamed');
    expect(all[0].config.description).toBe('Second');
  });

  it('patches metadata without touching the snapshot', () => {
    const id = useSavedEvaluations.getState().save({ description: 'With run' });
    useSavedEvaluations.getState().patch(id, { lastEvalId: 'eval-123' });

    const saved = useSavedEvaluations.getState().get(id);
    expect(saved?.lastEvalId).toBe('eval-123');
    expect(saved?.config.description).toBe('With run');
  });

  it('removes an evaluation', () => {
    const id = useSavedEvaluations.getState().save({ description: 'Gone' });
    useSavedEvaluations.getState().remove(id);
    expect(useSavedEvaluations.getState().get(id)).toBeUndefined();
    expect(useSavedEvaluations.getState().evaluations).toHaveLength(0);
  });
});
