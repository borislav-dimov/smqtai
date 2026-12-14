import { create } from 'zustand';

/** The animated opening: waiting for saved preferences, playing over the app, or gone (screens may show popups). */
export const useSplash = create<{ phase: 'wait' | 'play' | 'done' }>()(() => ({ phase: 'wait' }));
