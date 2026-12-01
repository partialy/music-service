import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { SystemConfigPage } from '../pages/system-config/SystemConfigPage';
import { ConfigsPage } from '../pages/configs/ConfigsPage';
import { RequestLogsPage } from '../pages/request-logs/RequestLogsPage';
import { OperationLogsPage } from '../pages/operation-logs/OperationLogsPage';
import { VisitLogsPage } from '../pages/visit-logs/VisitLogsPage';
import { FilesPage } from '../pages/files/FilesPage';
import { MenuManagementPage } from '../pages/menus/MenuManagementPage';
import { UpstreamDocsPage } from '../pages/api-docs/UpstreamDocsPage';
import { ApiDocsPage } from '../pages/api-docs/ApiDocsPage';
import { NotFoundPage } from '../pages/errors/NotFoundPage';
import { DictionariesPage } from '../pages/dictionaries/DictionariesPage';
import { UploadSettingsPage } from '../pages/upload-settings/UploadSettingsPage';

import { MusicOperationsPage } from '../pages/music/MusicOperationsPage';

export const router = createBrowserRouter([
  { path: '/login', element: <Navigate to="/" replace /> },
  {
    path: '/',
    element: <AdminLayout />,
    children: [
      { path: 'music', element: <MusicOperationsPage /> },
      { path: 'upstream-api-docs', element: <UpstreamDocsPage /> },
      {
        index: true,
        element: <DashboardPage />,
      },
      {
        path: 'system-config',
        element: <SystemConfigPage />,
      },
      {
        path: 'configs',
        element: <ConfigsPage />,
      },
      {
        path: 'dictionaries',
        element: <DictionariesPage />,
      },
      {
        path: 'request-logs',
        element: <RequestLogsPage />,
      },
      {
        path: 'operation-logs',
        element: <OperationLogsPage />,
      },
      {
        path: 'visit-logs',
        element: <VisitLogsPage />,
      },
      {
        path: 'files',
        element: <FilesPage />,
      },
      {
        path: 'upload-settings',
        element: <UploadSettingsPage />,
      },
      {
        path: 'menus',
        element: <MenuManagementPage />,
      },
      {
        path: 'api-docs',
        element: <ApiDocsPage />,
      },
    ],
  },
  {
    path: '/404',
    element: <NotFoundPage />,
  },
  {
    path: '*',
    element: <Navigate to="/404" replace />,
  },
], { basename: import.meta.env.BASE_URL });
