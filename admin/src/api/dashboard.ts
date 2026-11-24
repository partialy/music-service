import { request } from './client';
import type { ApiResponse } from './types';

export interface VisitTrendPoint {
  day: string;
  visits: number;
}


export interface RequestSuccessPoint {
  hour: number;
  total: number;
  succeeded: number;
  successRate: number | null;
}

export interface DashboardData {
  visits: {
    today: number;
    yesterday: number;
    last7Days: number;
    trend7: VisitTrendPoint[];
    trend30: VisitTrendPoint[];
  };
  requestLogs: {
    total: number;
    successRate: number | null;
    successTrend24: RequestSuccessPoint[];
    sources: Array<{ name: string; count: number }>;
    topPaths: Array<{ path: string; count: number }>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTrend(value: unknown): VisitTrendPoint[] {
  if (!Array.isArray(value)) throw new Error('访问趋势数据格式异常');
  return value.map((item: unknown) => {
    if (!isRecord(item) || typeof item.day !== 'string' || typeof item.visits !== 'number') {
      throw new Error('访问趋势数据格式异常');
    }
    return { day: item.day, visits: item.visits };
  });
}

function parseSuccessTrend(value: unknown): RequestSuccessPoint[] {
  // A frontend deployed before its corresponding backend should keep the rest of the dashboard usable.
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('接口成功率趋势数据格式异常');
  return value.map((item: unknown) => {
    if (!isRecord(item) || typeof item.hour !== 'number' || !Number.isFinite(item.hour) ||
      typeof item.total !== 'number' || typeof item.succeeded !== 'number' ||
      (item.successRate !== null && (typeof item.successRate !== 'number' || !Number.isFinite(item.successRate) ||
        item.successRate < 0 || item.successRate > 100))) {
      throw new Error('接口成功率趋势数据格式异常');
    }
    return { hour: item.hour, total: item.total, succeeded: item.succeeded, successRate: item.successRate };
  });
}

function parseSources(value: unknown): DashboardData['requestLogs']['sources'] {
  if (!Array.isArray(value)) throw new Error('接口来源数据格式异常');
  return value.map((item: unknown) => {
    if (!isRecord(item) || typeof item.name !== 'string' || typeof item.count !== 'number') {
      throw new Error('接口来源数据格式异常');
    }
    return { name: item.name, count: item.count };
  });
}

function parseTopPaths(value: unknown): DashboardData['requestLogs']['topPaths'] {
  if (!Array.isArray(value)) throw new Error('热门接口数据格式异常');
  return value.map((item: unknown) => {
    if (!isRecord(item) || typeof item.path !== 'string' || typeof item.count !== 'number') {
      throw new Error('热门接口数据格式异常');
    }
    return { path: item.path, count: item.count };
  });
}

function parseDashboard(value: unknown): DashboardData {
  if (!isRecord(value) || !isRecord(value.visits) || !isRecord(value.requestLogs)) {
    throw new Error('仪表盘数据格式异常');
  }
  const { visits, requestLogs } = value;
  if (typeof visits.today !== 'number' || typeof visits.yesterday !== 'number' ||
    typeof visits.last7Days !== 'number' || typeof requestLogs.total !== 'number' ||
    (requestLogs.successRate !== null && typeof requestLogs.successRate !== 'number')) {
    throw new Error('仪表盘数据格式异常');
  }
  return {
    visits: {
      today: visits.today, yesterday: visits.yesterday, last7Days: visits.last7Days,
      trend7: parseTrend(visits.trend7), trend30: parseTrend(visits.trend30),
    },
    requestLogs: {
      total: requestLogs.total, successRate: requestLogs.successRate,
      successTrend24: parseSuccessTrend(requestLogs.successTrend24),
      sources: parseSources(requestLogs.sources), topPaths: parseTopPaths(requestLogs.topPaths),
    },
  };
}

export function getDashboard(): Promise<ApiResponse<DashboardData>> {
  return request('/home', parseDashboard);
}
