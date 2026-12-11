import { Badge } from '@app/components/ui/badge';
import { Button } from '@app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@app/components/ui/dialog';
import { EVAL_ROUTES } from '@app/constants/routes';
import { useSavedEvaluations } from '@app/stores/savedEvaluations';
import { formatDataGridDate } from '@app/utils/date';
import { FolderOpen, Play, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import type { SavedEvaluation } from '@app/stores/savedEvaluations';

interface EvalHistoryDialogProps {
  open: boolean;
  currentId?: string;
  onClose: () => void;
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}

function summarize(entry: SavedEvaluation): string {
  const providers = Array.isArray(entry.config.providers) ? entry.config.providers.length : 0;
  const prompts = Array.isArray(entry.config.prompts) ? entry.config.prompts.length : 0;
  const tests = Array.isArray(entry.config.tests) ? entry.config.tests.length : 0;
  return `${providers} ${providers === 1 ? 'provider' : 'providers'} · ${prompts} ${
    prompts === 1 ? 'prompt' : 'prompts'
  } · ${tests} ${tests === 1 ? 'test' : 'tests'}`;
}

export function EvalHistoryDialog({
  open,
  currentId,
  onClose,
  onLoad,
  onDelete,
  onNew,
}: EvalHistoryDialogProps) {
  const evaluations = useSavedEvaluations((state) => state.evaluations);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Evaluation history</DialogTitle>
          <DialogDescription>
            Saved evaluation setups. Load one to continue editing, or start a new one.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto py-2">
          {evaluations.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No saved evaluations yet. Click Save to create your first one.
            </p>
          ) : (
            evaluations.map((entry) => {
              const isCurrent = entry.id === currentId;
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-medium">{entry.name}</p>
                      {isCurrent && (
                        <Badge variant="secondary" className="text-xs">
                          Current
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {summarize(entry)} · Updated {formatDataGridDate(entry.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    {entry.lastEvalId && (
                      <Button asChild variant="ghost" size="sm">
                        <Link to={EVAL_ROUTES.DETAIL(entry.lastEvalId)} aria-label="View last run">
                          <Play className="size-4 mr-1" />
                          Last run
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onLoad(entry.id);
                        onClose();
                      }}
                    >
                      <FolderOpen className="size-4 mr-1" />
                      Load
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(entry.id)}
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      aria-label={`Delete ${entry.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between border-t pt-4">
          <Button variant="outline" onClick={onNew}>
            <Plus className="size-4 mr-1" />
            New evaluation
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
