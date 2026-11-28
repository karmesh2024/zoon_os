import { configureStore } from '@reduxjs/toolkit';
import aiSkillsReducer from './slices/aiSkillsSlice';
import developerWorkspaceReducer from './slices/developerWorkspaceSlice';

export const store = configureStore({
  reducer: {
    aiSkills: aiSkillsReducer,
    developerWorkspace: developerWorkspaceReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

