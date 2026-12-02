import React, { useEffect, useState } from 'react';
import { Breadcrumb, Button, Drawer, Layout, Menu, Space } from 'antd';
import type { MenuProps } from 'antd';
import {
  Activity,
  BookOpen,
  FileText,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  ServerCog,
  Settings,
} from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';

const { Header, Sider, Content } = Layout;

interface NavItem {
  key: string;
  path: string;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: readonly NavItem[] = [
  { key: 'overview', path: '/', label: '运行概览', icon: <Activity size={16} /> },
  { key: 'services-cache', path: '/services-cache', label: '子服务与缓存', icon: <ServerCog size={16} /> },
  { key: 'logs', path: '/logs', label: '请求日志', icon: <FileText size={16} /> },
  { key: 'credentials', path: '/credentials', label: '凭据管理', icon: <KeyRound size={16} /> },
  { key: 'settings', path: '/settings', label: '网关配置', icon: <Settings size={16} /> },
  { key: 'api-docs', path: '/api-docs', label: '接口文档', icon: <BookOpen size={16} /> },
];

export const AdminLayout: React.FC = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setCollapsed(true);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const activeNav =
    NAV_ITEMS.find((item) => item.path === location.pathname) ??
    (location.pathname === '/upstream-api-docs' ? NAV_ITEMS.find((i) => i.key === 'api-docs') : undefined);

  const menuItems: MenuProps['items'] = NAV_ITEMS.map((item) => ({
    key: item.key,
    icon: item.icon,
    label: <Link to={item.path}>{item.label}</Link>,
  }));

  const menuNode = (
    <Menu
      theme="light"
      mode="inline"
      selectedKeys={activeNav ? [activeNav.key] : []}
      items={menuItems}
      style={{ borderRight: 0, marginTop: 8 }}
      onClick={() => {
        if (isMobile) setMobileDrawerOpen(false);
      }}
    />
  );

  const brand = (
    <div className="admin-sider-logo">
      <div className="admin-sider-logo-icon">
        <Radio size={18} />
      </div>
      {(!collapsed || isMobile) && <span className="admin-sider-logo-text">Music Gateway</span>}
    </div>
  );

  const breadcrumbs = [
    { title: 'Music Gateway' },
    { title: location.pathname === '/upstream-api-docs' ? '原版接口文档' : (activeNav?.label ?? '控制台') },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          trigger={null}
          width={220}
          collapsedWidth={68}
          style={{
            overflow: 'auto',
            height: '100vh',
            position: 'sticky',
            top: 0,
            left: 0,
            zIndex: 101,
            backgroundColor: '#ffffff',
            borderRight: '1px solid #e2e8f0',
          }}
        >
          {brand}
          {menuNode}
        </Sider>
      )}

      {isMobile && (
        <Drawer
          placement="left"
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          styles={{ body: { padding: 0, backgroundColor: '#ffffff' } }}
          width={230}
        >
          {brand}
          {menuNode}
        </Drawer>
      )}

      <Layout style={{ minWidth: 0 }}>
        <Header className="admin-header">
          <Space size="middle">
            <Button
              type="text"
              icon={isMobile || collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              onClick={() => (isMobile ? setMobileDrawerOpen(true) : setCollapsed((v) => !v))}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38 }}
            />
            <Breadcrumb items={breadcrumbs} />
          </Space>
        </Header>

        <Content className="admin-content-area">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};
