import { QueryClient } from '@tanstack/react-query';

/** One app-wide query cache, cleared on sign out so accounts never mix. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5 * 60 * 1000, retry: 1 },
  },
});
