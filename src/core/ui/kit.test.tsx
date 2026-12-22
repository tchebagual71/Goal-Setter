/** The kit's sheet behaviour: when a drag dismisses, how the keyboard inset is read, the busy button. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button, keyboardInset, Panel, SHEET_DISMISS_MAX_PX, SHEET_FLICK_MIN_PX, SHEET_FLICK_VELOCITY, shouldDismissSheet } from './kit';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('shouldDismissSheet', () => {
  it('never dismisses on an upward or zero drag', () => {
    expect(shouldDismissSheet(0, 5, 600)).toBe(false);
    expect(shouldDismissSheet(-200, 5, 600)).toBe(false);
  });
  it('dismisses past 30% of the sheet, capped at the maximum distance', () => {
    expect(shouldDismissSheet(89, 0, 300)).toBe(false);
    expect(shouldDismissSheet(90, 0, 300)).toBe(true);
    // a tall sheet does not need a 30% drag: the cap applies
    expect(shouldDismissSheet(SHEET_DISMISS_MAX_PX - 1, 0, 800)).toBe(false);
    expect(shouldDismissSheet(SHEET_DISMISS_MAX_PX, 0, 800)).toBe(true);
  });
  it('dismisses on a flick, but not on a twitch', () => {
    expect(shouldDismissSheet(SHEET_FLICK_MIN_PX, SHEET_FLICK_VELOCITY, 800)).toBe(true);
    expect(shouldDismissSheet(SHEET_FLICK_MIN_PX - 1, SHEET_FLICK_VELOCITY * 3, 800)).toBe(false);
    expect(shouldDismissSheet(60, SHEET_FLICK_VELOCITY - 0.01, 800)).toBe(false);
  });
});

describe('keyboardInset', () => {
  it('is the part of the layout viewport the keyboard covers', () => {
    expect(keyboardInset(844, 508, 0)).toBe(336);
    // iOS scrolls the visual viewport: what is covered is below its bottom edge
    expect(keyboardInset(844, 508, 100)).toBe(236);
  });
  it('ignores small differences (toolbars, pinch zoom rounding)', () => {
    expect(keyboardInset(844, 800, 0)).toBe(0);
    expect(keyboardInset(844, 844, 0)).toBe(0);
    expect(keyboardInset(844, 900, 0)).toBe(0);
  });
});

describe('Button busy', () => {
  it('announces busy and ignores presses until it is done', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button busy onClick={onClick} sfx={null}>
        Save
      </Button>
    );
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
    rerender(
      <Button onClick={onClick} sfx={null}>
        Save
      </Button>
    );
    expect(b.hasAttribute('aria-busy')).toBe(false);
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Panel drag to dismiss', () => {
  const touch = (y: number, extra: object = {}) => ({ pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: y, bubbles: true, ...extra });
  // A phone: below the width where the sheet becomes a centred dialog.
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: false, media: query }) as MediaQueryList);
  });
  function open(onClose: () => void) {
    render(
      <Panel title="Sheet" onClose={onClose}>
        <p>Body</p>
      </Panel>
    );
    return document.querySelector('.ti-panel__head') as HTMLElement;
  }

  it('closes when the header is dragged far enough down', () => {
    const onClose = vi.fn();
    const head = open(onClose);
    fireEvent.pointerDown(head, touch(100));
    fireEvent.pointerMove(head, touch(140));
    fireEvent.pointerMove(head, touch(320));
    fireEvent.pointerUp(head, touch(320));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('springs back from a short drag, and a mouse never drags the sheet', () => {
    const onClose = vi.fn();
    const head = open(onClose);
    fireEvent.pointerDown(head, touch(100));
    fireEvent.pointerMove(head, touch(120));
    fireEvent.pointerUp(head, touch(120));
    fireEvent.pointerDown(head, touch(100, { pointerType: 'mouse' }));
    fireEvent.pointerMove(head, touch(400, { pointerType: 'mouse' }));
    fireEvent.pointerUp(head, touch(400, { pointerType: 'mouse' }));
    expect(onClose).not.toHaveBeenCalled();
    expect((document.querySelector('.ti-panel') as HTMLElement).style.transform).toBe('');
  });

  it('is a dialog, not a draggable sheet, on a wide screen', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: true, media: query }) as MediaQueryList);
    const onClose = vi.fn();
    const head = open(onClose);
    fireEvent.pointerDown(head, touch(100));
    fireEvent.pointerMove(head, touch(400));
    fireEvent.pointerUp(head, touch(400));
    expect(onClose).not.toHaveBeenCalled();
  });
});
