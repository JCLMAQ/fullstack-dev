import {
  signalStoreFeature,
  SignalStoreFeature,
  withComputed,
  withState,
} from '@ngrx/signals';
import { BusySlice, initialBusySlice } from './with-busy.slice';
import { computed, Signal } from '@angular/core';

export function withBusy(): SignalStoreFeature<
  {
    state: Record<never, never>;
    props: Record<never, never>;
    methods: Record<never, never>;
  },
  {
    state: BusySlice;
    props: {
      isIdle: Signal<boolean>;
    };
    methods: Record<never, never>;
  }
>;
export function withBusy(): SignalStoreFeature {
  return signalStoreFeature(
    withState(initialBusySlice),
    withComputed((store) => ({
      isIdle: computed(() => !store.isBusy),
    })),
  );
}
