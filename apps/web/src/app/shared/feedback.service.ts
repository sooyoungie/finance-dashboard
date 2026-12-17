import { inject, Injectable } from '@angular/core';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';

/**
 * The only two things an action needs to say afterwards: it happened, or it
 * can still be taken back.
 *
 * A delete is not sent to the server until the undo window closes, so an undo
 * only has to put the row back on screen: nothing is re-created, and a row's
 * receipts, ids and history survive untouched. A native `confirm` asked a
 * question before doing anything and could not be taken back afterwards; this
 * asks nothing and can be undone.
 */
@Injectable({ providedIn: 'root' })
export class Feedback {
  private readonly snack = inject(MatSnackBar);
  private open: { ref: MatSnackBarRef<unknown>; commit: () => void } | null = null;

  /**
   * @param message what just went away, in plain words ("Transaction deleted")
   * @param commit the real delete, run only if the offer times out
   * @param undo put the row back on screen and restore any counters
   */
  offer(message: string, commit: () => void, undo?: () => void): void {
    // A second delete while the first is still undoable finishes the first
    // one first, so no row can be left hidden under two pending offers.
    this.flush();

    const ref = this.snack.open(message, 'Undo', {
      duration: 6000,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
    const entry = { ref, commit };
    this.open = entry;

    ref.onAction().subscribe(() => {
      if (this.open === entry) {
        this.open = null;
      }
      undo?.();
    });
    ref.afterDismissed().subscribe((event) => {
      // afterDismissed fires for the action too; only a timeout commits.
      if (event.dismissedByAction || this.open !== entry) {
        return;
      }
      this.open = null;
      commit();
    });
  }

  /** Confirms something that cannot be taken back, with no button to press. */
  notice(message: string): void {
    this.snack.open(message, undefined, {
      duration: 4000,
      horizontalPosition: 'center',
      verticalPosition: 'bottom',
    });
  }

  /** Runs any pending delete now, for a page that is about to disappear. */
  flush(): void {
    const entry = this.open;
    this.open = null;
    if (!entry) {
      return;
    }
    entry.ref.dismiss();
    entry.commit();
  }
}
