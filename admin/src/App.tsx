import React from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { RouterProvider } from 'react-router-dom';
import { IframeEmbedGuard } from './guards/IframeEmbedGuard';
import { router } from './router';
import { adminTheme } from './styles/theme';

dayjs.locale('zh-cn');

export const App: React.FC = () => {
  return (
    <ConfigProvider locale={zhCN} theme={adminTheme}>
      <AntdApp>
        <IframeEmbedGuard>
          <RouterProvider router={router} />
        </IframeEmbedGuard>
      </AntdApp>
    </ConfigProvider>
  );
};

export default App;
