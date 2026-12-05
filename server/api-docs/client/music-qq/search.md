# QQ 歌曲搜索

GET /api/v1/qq/search/search_by_type

请求示例：

```http
GET /api/v1/qq/search/search_by_type?keyword=海阔天空&search_type=0&page=1&num=10
```

响应原生 code/msg/data，歌曲数组 data.song。搜索元数据不表示用户已取得播放权限。其他搜索类型与参数参考原生 OpenAPI。
