# 获取首页统计数据

聚合返回访问统计（今日/昨日/近7日及7日/30日趋势）及近7日请求日志聚合指标及最近24小时接口成功率趋势。

## 基本信息

| 属性 | 说明 |
| :--- | :--- |
| 方法 | `GET` |
| 路径 | `/api/v1/admin/home` |
| 鉴权 | 由网关处理 |
| 成功状态码 | `200` |

## 响应示例

```json
{
  "code": 0,
  "msg": "成功",
  "data": {
    "visits": {
      "today": 18,
      "yesterday": 25,
      "last7Days": 142,
      "trend7": [{ "day": "2026-10-20", "visits": 18 }],
      "trend30": [{ "day": "2026-10-20", "visits": 18 }]
    },
    "requestLogs": {
      "total": 320,
      "successRate": 98.5,
      "successTrend24": [{ "hour": 1792454400000, "total": 20, "succeeded": 19, "successRate": 95 }],
      "sources": [{ "name": "localhost:5173", "count": 290 }],
      "topPaths": [{ "path": "/api/v1/site-settings", "count": 120 }]
    }
  },
  "success": true
}
```

successTrend24 固定返回 24 个整点桶（当前小时及之前 23 个小时），hour 为 Unix 毫秒时间戳，按浏览器本地时区展示。统计普通请求日志与独立音乐引擎日志中已记录的请求；HTTP 状态码小于 400 视为成功，与原首页 HTTP 判定一致，不代表上游业务状态成功。无请求时 total=0、succeeded=0、successRate=null，避免误显示 0% 或 100%。示例仅展示一个节点。
