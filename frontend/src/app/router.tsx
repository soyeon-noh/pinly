import { createBrowserRouter, Navigate } from 'react-router'
import { DEMO_CANVAS_ID, DEMO_PROJECT_ID } from '../features/canvas'
import { CanvasPage } from '../pages/CanvasPage'
import { ProjectRedirect } from '../pages/ProjectRedirect'

export const router = createBrowserRouter([
  {
    // 홈(프로젝트 목록) 화면이 생기기 전까지 루트는 데모 캔버스로 보낸다
    path: '/',
    element: <Navigate to={`/projects/${DEMO_PROJECT_ID}/canvases/${DEMO_CANVAS_ID}`} replace />,
  },
  {
    path: '/projects/:projectId',
    element: <ProjectRedirect />,
  },
  {
    path: '/projects/:projectId/canvases/:canvasId',
    element: <CanvasPage />,
  },
  {
    path: '*',
    element: <p style={{ padding: 24 }}>페이지를 찾을 수 없어요.</p>,
  },
], {
  // vite 의 base 와 같다. 하위 경로 배포(GitHub Pages /pinly/)에서도 주소가 맞게 한다
  basename: import.meta.env.BASE_URL,
})
