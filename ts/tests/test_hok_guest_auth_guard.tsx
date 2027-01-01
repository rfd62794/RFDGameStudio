// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { GameSession } from '../src/engine/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const {
  mockOnAuthStateChanged,
  mockUnsubscribe,
  mockSignOut,
  mockDoc,
  mockGetDoc,
  mockSetDoc,
  mockOnSnapshot,
} = vi.hoisted(() => {
  const mockUnsubscribe = vi.fn();
  const mockOnAuthStateChanged = vi.fn((_auth: unknown, cb: (user: unknown) => void) => {
    // Emit signed-out state asynchronously unless cancelled, mimicking Firebase Auth.
    queueMicrotask(() => cb(null));
    return mockUnsubscribe;
  });
  return {
    mockOnAuthStateChanged,
    mockUnsubscribe,
    mockSignOut: vi.fn(),
    mockDoc: vi.fn(),
    mockGetDoc: vi.fn(),
    mockSetDoc: vi.fn(),
    mockOnSnapshot: vi.fn(() => vi.fn()),
  };
});

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: mockOnAuthStateChanged,
  signOut: mockSignOut,
  signInWithPopup: vi.fn(),
  getAuth: vi.fn(() => ({})),
  GoogleAuthProvider: vi.fn(() => ({})),
}));

vi.mock('firebase/firestore', () => ({
  doc: mockDoc,
  getDoc: mockGetDoc,
  setDoc: mockSetDoc,
  onSnapshot: mockOnSnapshot,
  getFirestore: vi.fn(() => ({})),
}));

vi.mock('../src/games/house_of_kings_collab/lib/firebase', () => ({
  app: {},
  auth: {},
  googleProvider: {},
  db: {},
}));

import App from '../src/games/house_of_kings_collab/App';

const dummySession: GameSession = {
  gameId: 'house_of_kings_collab',
  files: { gameId: 'house_of_kings_collab', data: {}, ui: {}, logic: '', engineSource: '' },
  executor: { call: () => [] },
};

async function mountApp() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<App session={dummySession} />);
  });
  // Flush microtask auth callback if attached.
  await act(async () => {
    await Promise.resolve();
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('House of Kings guest mode Firebase guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('never invokes onAuthStateChanged or Firestore when ?guest=1 is active', async () => {
    window.history.replaceState({}, '', '/?guest=1');
    const mounted = await mountApp();
    try {
      expect(mounted.container.querySelector('#hok-guest')).not.toBeNull();
      expect(mounted.container.querySelector('#hok-guest-badge')).not.toBeNull();
      expect(mockOnAuthStateChanged).not.toHaveBeenCalled();
      expect(mockDoc).not.toHaveBeenCalled();
      expect(mockGetDoc).not.toHaveBeenCalled();
      expect(mockSetDoc).not.toHaveBeenCalled();
      expect(mockOnSnapshot).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('attaches Firebase auth when leaving guest mode for sign-in', async () => {
    window.history.replaceState({}, '', '/?guest=1');
    const mounted = await mountApp();
    try {
      expect(mockOnAuthStateChanged).not.toHaveBeenCalled();
      const signInBtn = Array.from(mounted.container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Sign in with Google to play for real')
      );
      expect(signInBtn).toBeDefined();

      await act(async () => {
        signInBtn!.click();
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(mockOnAuthStateChanged).toHaveBeenCalledTimes(1);
      expect(mounted.container.querySelector('#hok-try-guest')).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('unsubscribes Firebase auth when switching from landing into guest mode', async () => {
    const mounted = await mountApp();
    try {
      expect(mockOnAuthStateChanged).toHaveBeenCalledTimes(1);
      const tryGuestBtn = mounted.container.querySelector('#hok-try-guest') as HTMLButtonElement | null;
      expect(tryGuestBtn).not.toBeNull();

      await act(async () => {
        tryGuestBtn!.click();
      });

      expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
      expect(mockOnAuthStateChanged).toHaveBeenCalledTimes(1);
      expect(mounted.container.querySelector('#hok-guest')).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });
});
