import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { ApiDocsPage } from '../pages/api-docs/ApiDocsPage';
import { UpstreamDocsPage } from '../pages/api-docs/UpstreamDocsPage';
import { GatewayOverviewPage } from '../pages/dashboard/GatewayOverviewPage';
import { NotFoundPage } from '../pages/errors/NotFoundPage';
import { GatewayLogsPage } from '../pages/gateway-logs/GatewayLogsPage';
import { CredentialsPage } from '../pages/music/CredentialsPage';
import { ServicesCachePage } from '../pages/services-cache/ServicesCachePage';
import { GatewaySettingsPage } from '../pages/system-config/GatewaySettingsPage';

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <AdminLayout />,
      children: [
        { index: true, element: <GatewayOverviewPage /> },
        { path: 'services-cache', element: <ServicesCachePage /> },
        { path: 'logs', element: <GatewayLogsPage /> },
        { path: 'credentials', element: <CredentialsPage /> },
        { path: 'settings', element: <GatewaySettingsPage /> },
        { path: 'api-docs', element: <ApiDocsPage /> },
        { path: 'upstream-api-docs', element: <UpstreamDocsPage /> },
        // 兼容历史旧路径跳转
        { path: 'music', element: <Navigate to="/" replace /> },
        { path: 'request-logs', element: <Navigate to="/logs" replace /> },
        { path: 'system-config', element: <Navigate to="/settings" replace /> },
      ],
    },
    { path: '/404', element: <NotFoundPage /> },
    { path: '*', element: <Navigate to="/404" replace /> },
  ],
  { basename: import.meta.env.BASE_URL },
);
