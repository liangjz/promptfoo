import { useSavedEvaluations } from '@app/stores/savedEvaluations';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EvalHistoryDialog } from './EvalHistoryDialog';

function renderDialog(props: Partial<React.ComponentProps<typeof EvalHistoryDialog>> = {}) {
  const defaultProps = {
    open: true,
    currentId: undefined,
    onClose: vi.fn(),
    onLoad: vi.fn(),
    onDelete: vi.fn(),
    onNew: vi.fn(),
  };
  render(
    <MemoryRouter>
      <EvalHistoryDialog {...defaultProps} {...props} />
    </MemoryRouter>,
  );
  return defaultProps;
}

describe('EvalHistoryDialog', () => {
  beforeEach(() => {
    useSavedEvaluations.setState({ evaluations: [] });
  });

  it('shows an empty state when there are no saved evaluations', () => {
    renderDialog();
    expect(screen.getByText(/no saved evaluations yet/i)).toBeInTheDocument();
  });

  it('lists saved evaluations and loads one when clicked', async () => {
    const user = userEvent.setup();
    const id = useSavedEvaluations.getState().save({
      description: 'Support tone',
      providers: [{ id: 'openai:gpt-4o' }],
      prompts: ['Hi'],
      tests: [{ vars: {} }],
    });

    const props = renderDialog();

    expect(screen.getByText('Support tone')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Load$/i }));

    expect(props.onLoad).toHaveBeenCalledWith(id);
    expect(props.onClose).toHaveBeenCalled();
  });

  it('marks the current evaluation and exposes a link to the last run', () => {
    const id = useSavedEvaluations.getState().save({ description: 'Current one' });
    useSavedEvaluations.getState().patch(id, { lastEvalId: 'eval-42' });

    renderDialog({ currentId: id });

    expect(screen.getByText('Current')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view last run/i })).toHaveAttribute(
      'href',
      '/eval/eval-42',
    );
  });

  it('deletes an evaluation', async () => {
    const user = userEvent.setup();
    const id = useSavedEvaluations.getState().save({ description: 'Disposable' });

    const props = renderDialog();
    await user.click(screen.getByRole('button', { name: 'Delete Disposable' }));

    expect(props.onDelete).toHaveBeenCalledWith(id);
  });
});
