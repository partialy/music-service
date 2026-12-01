import React from 'react';
import { ConfigProvider, App as AntdApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { RouterProvider } from 'react-router-dom';
import { adminTheme } from './styles/theme';
import { router } from './router';
import { SiteSettingsProvider } from './site-settings/SiteSettingsContext';
import { MenuProvider } from './menus/MenuContext';
import { AdminAuthGate } from './auth/AdminAuthGate';

// 配置 dayjs 中文语言
dayjs.locale('zh-cn');

export const App: React.FC = () => {
  return (
    <ConfigProvider locale={zhCN} theme={adminTheme}>
      <AntdApp>
        <AdminAuthGate>
          <SiteSettingsProvider>
            <MenuProvider>
              <RouterProvider router={router} />
            </MenuProvider>
          </SiteSettingsProvider>
        </AdminAuthGate>
      </AntdApp>
    </ConfigProvider>
  );
};

export default App;
