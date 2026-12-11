import { QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AssetRepositoryContext, CanvasRepositoryContext } from '../features/canvas'
import { CommentRepositoryContext } from '../features/comment'
import { FeedbackRepositoryContext, ProjectLogRepositoryContext } from '../features/feedback'
import { ProjectRepositoryContext } from '../features/project'
import { createQueryClient } from './queryClient'
import { createRepositories } from './repositories'

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  const [repositories] = useState(createRepositories)

  return (
    <QueryClientProvider client={queryClient}>
      <CanvasRepositoryContext value={repositories.canvas}>
        <AssetRepositoryContext value={repositories.asset}>
          <CommentRepositoryContext value={repositories.comment}>
            <FeedbackRepositoryContext value={repositories.feedback}>
              <ProjectLogRepositoryContext value={repositories.projectLog}>
                <ProjectRepositoryContext value={repositories.project}>{children}</ProjectRepositoryContext>
              </ProjectLogRepositoryContext>
            </FeedbackRepositoryContext>
          </CommentRepositoryContext>
        </AssetRepositoryContext>
      </CanvasRepositoryContext>
    </QueryClientProvider>
  )
}
