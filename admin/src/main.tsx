import React from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ConfigProvider locale={zhCN} theme={{
    algorithm: theme.darkAlgorithm, token: { colorPrimary: '#78a8fc', colorBgBase: '#10151e', borderRadius: 8 },
  }}><App /></ConfigProvider></React.StrictMode>,
);
