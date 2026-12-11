import { useQuery } from '@tanstack/react-query'
import { useProjectRepository } from './projectRepository'

export function useProjectsQuery() {
  const repository = useProjectRepository()
  return useQuery({ queryKey: ['projects'], queryFn: () => repository.listProjects() })
}

export function useCurrentUserQuery() {
  const repository = useProjectRepository()
  return useQuery({ queryKey: ['current-user'], queryFn: () => repository.getCurrentUser(), staleTime: Infinity })
}
