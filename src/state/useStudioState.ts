import { useReducer, type Dispatch } from 'react';
import { INITIAL_STUDIO_STATE, isDefaultTunables, studioReducer, type StudioAction } from './studioReducer';

export function useStudioState() {
  const [state, dispatch] = useReducer(studioReducer, INITIAL_STUDIO_STATE);
  return { state, dispatch, canReset: !isDefaultTunables(state) };
}

export type StudioDispatch = Dispatch<StudioAction>;
