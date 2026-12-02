import React from 'react';
import { Button, Result } from 'antd';
import { Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Result
        status="404"
        title="404"
        subTitle="页面不存在或已被精简移除。"
        extra={
          <Button type="primary" icon={<Home size={16} />} onClick={() => navigate('/')}>
            返回运行概览
          </Button>
        }
      />
    </div>
  );
};
