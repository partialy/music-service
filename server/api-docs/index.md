# Music Service 接口文档

## 通用约定

- 所有 JSON API 使用 `/api/v1` 前缀。管理接口位于 `/api/v1/admin`。
- 部署侧网关可处理鉴权。
- JSON 返回 `{ code, msg, data, success }`。成功为 `0`，失败为 `-1`。
- 分页使用 `offset` 和 `limit`。

- 音乐接口的 `data` 保留上游返回。业务失败时查看 `success` 和 `msg`，HTTP 200 也可能包含业务失败。
- 在线文档支持对公开只读音乐接口和托管代理发起 GET，并展示 HTTP 状态、响应体和耗时。

---

## 管理端接口（`admin/`）

### 系统管理（`admin/system-config`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取系统日志配置 | `GET` | `/api/v1/admin/system-config` | 由网关处理 | [getSystemConfig.md](admin/system-config/getSystemConfig.md) |
| 保存系统日志配置 | `PUT` | `/api/v1/admin/system-config` | 由网关处理 | [updateSystemConfig.md](admin/system-config/updateSystemConfig.md) |
| 获取请求日志白名单 | `GET` | `/api/v1/admin/system-config/whitelist` | 由网关处理 | [getWhitelist.md](admin/system-config/getWhitelist.md) |
| 新增白名单规则 | `POST` | `/api/v1/admin/system-config/whitelist` | 由网关处理 | [createWhitelistRule.md](admin/system-config/createWhitelistRule.md) |
| 修改白名单规则 | `PUT` | `/api/v1/admin/system-config/whitelist/:id` | 由网关处理 | [updateWhitelistRule.md](admin/system-config/updateWhitelistRule.md) |
| 删除白名单规则 | `DELETE` | `/api/v1/admin/system-config/whitelist/:id` | 由网关处理 | [deleteWhitelistRule.md](admin/system-config/deleteWhitelistRule.md) |

### 普通配置管理（`admin/config`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取普通配置列表 | `GET` | `/api/v1/admin/configs` | 由网关处理 | [getConfigList.md](admin/config/getConfigList.md) |
| 新增普通配置 | `POST` | `/api/v1/admin/configs` | 由网关处理 | [createConfig.md](admin/config/createConfig.md) |
| 修改普通配置 | `PUT` | `/api/v1/admin/configs/:key` | 由网关处理 | [updateConfig.md](admin/config/updateConfig.md) |
| 删除普通配置 | `DELETE` | `/api/v1/admin/configs/:key` | 由网关处理 | [deleteConfig.md](admin/config/deleteConfig.md) |

### 数据字典（`admin/dictionary`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取字典类型与子项列表 | `GET` | `/api/v1/admin/dictionaries` | 由网关处理 | [getDictionaryList.md](admin/dictionary/getDictionaryList.md) |
| 批量获取后台字典选项 | `GET` | `/api/v1/admin/dictionaries/options` | 由网关处理 | [getDictionaryOptions.md](admin/dictionary/getDictionaryOptions.md) |
| 新增字典类型 | `POST` | `/api/v1/admin/dictionaries` | 由网关处理 | [createDictionaryType.md](admin/dictionary/createDictionaryType.md) |
| 批量新增字典类型 | `POST` | `/api/v1/admin/dictionaries/batch` | 由网关处理 | [batchCreateDictionaryTypes.md](admin/dictionary/batchCreateDictionaryTypes.md) |
| 修改字典类型 | `PUT` | `/api/v1/admin/dictionaries/:id` | 由网关处理 | [updateDictionaryType.md](admin/dictionary/updateDictionaryType.md) |
| 新增字典子项 | `POST` | `/api/v1/admin/dictionaries/:id/items` | 由网关处理 | [createDictionaryItem.md](admin/dictionary/createDictionaryItem.md) |
| 批量新增字典子项 | `POST` | `/api/v1/admin/dictionaries/:id/items/batch` | 由网关处理 | [batchCreateDictionaryItems.md](admin/dictionary/batchCreateDictionaryItems.md) |
| 修改字典子项 | `PUT` | `/api/v1/admin/dictionaries/:id/items/:itemId` | 由网关处理 | [updateDictionaryItem.md](admin/dictionary/updateDictionaryItem.md) |

### 菜单管理（`admin/menu`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取菜单列表 | `GET` | `/api/v1/admin/menus` | 由网关处理 | [getMenuList.md](admin/menu/getMenuList.md) |
| 整体保存菜单 | `PUT` | `/api/v1/admin/menus` | 由网关处理 | [replaceMenus.md](admin/menu/replaceMenus.md) |

### 站点设置（`admin/site-settings`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取站点设置 | `GET` | `/api/v1/admin/site-settings` | 否 | [getSiteSettings.md](admin/site-settings/getSiteSettings.md) |
| 保存站点基础信息 | `PUT` | `/api/v1/admin/site-settings` | 由网关处理 | [updateSiteSettings.md](admin/site-settings/updateSiteSettings.md) |
| 直接上传站点图标 | `PUT` | `/api/v1/admin/site-settings/:target/icon` | 由网关处理 | [uploadSiteIcon.md](admin/site-settings/uploadSiteIcon.md) |
| 选择文件库图标 | `PUT` | `/api/v1/admin/site-settings/:target/icon-file` | 由网关处理 | [selectSiteIconFile.md](admin/site-settings/selectSiteIconFile.md) |
| 移除站点图标 | `DELETE` | `/api/v1/admin/site-settings/:target/icon` | 由网关处理 | [deleteSiteIcon.md](admin/site-settings/deleteSiteIcon.md) |

### 请求日志（`admin/request-log`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 分页查询请求日志 | `GET` | `/api/v1/admin/request-logs` | 由网关处理 | [getRequestLogList.md](admin/request-log/getRequestLogList.md) |
| 清理请求日志 | `DELETE` | `/api/v1/admin/request-logs` | 由网关处理 | [cleanupRequestLogs.md](admin/request-log/cleanupRequestLogs.md) |

### 操作日志（`admin/operation-log`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 分页查询操作审计日志 | `GET` | `/api/v1/admin/operation-logs` | 由网关处理 | [getOperationLogList.md](admin/operation-log/getOperationLogList.md) |

### 运行状态与备份（`admin/system-status`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取服务器状态 | `GET` | `/api/v1/admin/system-status` | 由网关处理 | [getSystemStatus.md](admin/system-status/getSystemStatus.md) |
| 下载 SQLite 数据库备份 | `POST` | `/api/v1/admin/backups/database` | 由网关处理 | [downloadDatabaseBackup.md](admin/system-status/downloadDatabaseBackup.md) |

### 首页统计（`admin/dashboard`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取首页统计数据 | `GET` | `/api/v1/admin/home` | 由网关处理 | [getHomeDashboard.md](admin/dashboard/getHomeDashboard.md) |

### 访问日志（`admin/visit`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 分页查询访问日志 | `GET` | `/api/v1/admin/visits` | 由网关处理 | [getVisitLogList.md](admin/visit/getVisitLogList.md) |

### 文件管理与上传设置（`admin/file`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 读取上传设置 | `GET` | `/api/v1/admin/upload-settings` | 由网关处理 | [getUploadSettings.md](admin/file/getUploadSettings.md) |
| 保存上传设置 | `PUT` | `/api/v1/admin/upload-settings` | 由网关处理 | [updateUploadSettings.md](admin/file/updateUploadSettings.md) |
| 分页查询文件列表 | `GET` | `/api/v1/admin/files` | 由网关处理 | [getFileList.md](admin/file/getFileList.md) |
| 管理员本地上传文件 | `POST` | `/api/v1/admin/files` | 由网关处理 | [uploadFile.md](admin/file/uploadFile.md) |
| 归档文件 | `DELETE` | `/api/v1/admin/files/:id` | 由网关处理 | [archiveFile.md](admin/file/archiveFile.md) |
| 恢复归档文件 | `PUT` | `/api/v1/admin/files/:id/restore` | 由网关处理 | [restoreFile.md](admin/file/restoreFile.md) |
| 永久删除文件 | `DELETE` | `/api/v1/admin/files/:id/permanent` | 由网关处理 | [deleteFilePermanently.md](admin/file/deleteFilePermanently.md) |

### 接口文档（`admin/api-docs`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取接口文档目录 | `GET` | `/api/v1/admin/api-docs` | 由网关处理 | [getApiDocsCatalog.md](admin/api-docs/getApiDocsCatalog.md) |
| 获取单个接口文档详情 | `GET` | `/api/v1/admin/api-docs/detail` | 由网关处理 | [getApiDocDetail.md](admin/api-docs/getApiDocDetail.md) |
| 导出完整接口文档 | `GET` | `/api/v1/admin/api-docs/export` | 由网关处理 | [exportApiDocs.md](admin/api-docs/exportApiDocs.md) |

---

### 音乐运营

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 运营概览 | `GET` | `/api/v1/admin/music/overview` | 网关 | [overview.md](admin/music/overview.md) |
| 请求明细 | `GET` | `/api/v1/admin/music/requests` | 网关 | [requests.md](admin/music/requests.md) |
| 平台 Cookie | `GET` | `/api/v1/admin/credentials` | 网关 | [credentials.md](admin/music/credentials.md) |
| 错误分析 | `GET` | `/api/v1/admin/music/errors` | 网关 | [errors.md](admin/music/errors.md) |
| 保存平台 Cookie | `PUT` | `/api/v1/admin/credentials/:platform` | 网关 | [save-credential.md](admin/music/save-credential.md) |
| 停用平台 Cookie | `DELETE` | `/api/v1/admin/credentials/:platform` | 网关 | [disable-credential.md](admin/music/disable-credential.md) |
| 检测平台 Cookie | `POST` | `/api/v1/admin/credentials/:platform/test` | 网关 | [test-credential.md](admin/music/test-credential.md) |

## 客户端 / 公开接口（`client/`）

### 文件上传（`client/upload`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 准备文件上传 | `POST` | `/api/v1/uploads/prepare` | 否 | [prepareUpload.md](client/upload/prepareUpload.md) |
| 上传本地文件 | `POST` | `/api/v1/uploads/local` | 否 | [uploadLocalFile.md](client/upload/uploadLocalFile.md) |
| 登记七牛直传文件 | `POST` | `/api/v1/uploads/complete` | 否 | [completeUpload.md](client/upload/completeUpload.md) |

### 站点信息与图标（`client/site-settings`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 获取公开站点设置 | `GET` | `/api/v1/site-settings` | 否 | [getPublicSiteSettings.md](client/site-settings/getPublicSiteSettings.md) |
| 获取站点图标二进制 | `GET` | `/api/v1/site-settings/:target/icon` | 否 | [getSiteIcon.md](client/site-settings/getSiteIcon.md) |

### 数据字典（`client/dictionary`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 批量获取公开字典选项 | `GET` | `/api/v1/dictionaries` | 否 | [getPublicDictionaryOptions.md](client/dictionary/getPublicDictionaryOptions.md) |

### 文件访问（`client/file`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 读取文件内容 | `GET` | `/api/v1/files/:id/content` | 否 | [getFileContent.md](client/file/getFileContent.md) |

### 访问统计（`client/visit`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 上报页面访问 | `POST` | `/api/v1/visits` | 否 | [reportVisit.md](client/visit/reportVisit.md) |

### 健康检查（`client/health`）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 服务就绪探针 | `GET` | `/api/v1/health` | 否 | [healthCheck.md](client/health/healthCheck.md) |

### 音乐聚合

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 平台能力 | `GET` | `/api/v1/lib/platform/list` | 无需鉴权 | [查看文档](client/music-lib/platform-list.md) |
| 搜索歌曲 | `GET` | `/api/v1/lib/song/search` | 无需鉴权 | [查看文档](client/music-lib/song-search.md) |
| 播放地址 | `GET` | `/api/v1/lib/song/url` | 无需鉴权 | [查看文档](client/music-lib/song-url.md) |
| 歌词 | `GET` | `/api/v1/lib/song/lyric` | 无需鉴权 | [查看文档](client/music-lib/song-lyric.md) |
| 搜索歌单 | `GET` | `/api/v1/lib/playlist/search` | 无需鉴权 | [查看文档](client/music-lib/playlist-search.md) |
| 歌单曲目 | `GET` | `/api/v1/lib/playlist/tracks` | 无需鉴权 | [查看文档](client/music-lib/playlist-tracks.md) |
| 推荐歌单 | `GET` | `/api/v1/lib/playlist/recommended` | 无需鉴权 | [查看文档](client/music-lib/playlist-recommended.md) |
| 榜单列表 | `GET` | `/api/v1/lib/ranking/list` | 无需鉴权 | [查看文档](client/music-lib/ranking-list.md) |
| 榜单曲目 | `GET` | `/api/v1/lib/ranking/tracks` | 无需鉴权 | [查看文档](client/music-lib/ranking-tracks.md) |

| Bilibili 视频详情 | `GET` | `/api/v1/lib/song/detail` | 无需鉴权 | [查看文档](client/music-lib/song-detail.md) |

### 酷狗原生

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 酷狗搜索 | `GET` | `/api/v1/kg/search` | 无需鉴权 | [查看文档](client/music-kg/search.md) |
| 热门搜索 | `GET` | `/api/v1/kg/search/hot` | 无需鉴权 | [查看文档](client/music-kg/search-hot.md) |
| 搜索联想 | `GET` | `/api/v1/kg/search/suggest` | 无需鉴权 | [查看文档](client/music-kg/search-suggest.md) |
| 默认搜索词 | `GET` | `/api/v1/kg/search/default` | 无需鉴权 | [查看文档](client/music-kg/search-default.md) |
| 酷狗播放地址 | `GET` | `/api/v1/kg/song/url` | 无需鉴权 | [查看文档](client/music-kg/song-url.md) |
| 酷狗播放地址新版 | `GET` | `/api/v1/kg/song/url/new` | 无需鉴权 | [查看文档](client/music-kg/song-url-new.md) |
| 查找酷狗歌词 | `GET` | `/api/v1/kg/search/lyric` | 无需鉴权 | [查看文档](client/music-kg/search-lyric.md) |
| 下载酷狗歌词 | `GET` | `/api/v1/kg/lyric` | 无需鉴权 | [查看文档](client/music-kg/lyric.md) |
| 酷狗专辑详情 | `GET` | `/api/v1/kg/album/detail` | 无需鉴权 | [查看文档](client/music-kg/album-detail.md) |
| 酷狗专辑曲目 | `GET` | `/api/v1/kg/album/songs` | 无需鉴权 | [查看文档](client/music-kg/album-songs.md) |
| 酷狗歌单曲目 | `GET` | `/api/v1/kg/playlist/track/all` | 无需鉴权 | [查看文档](client/music-kg/playlist-track-all.md) |
| 酷狗推荐歌单 | `GET` | `/api/v1/kg/top/playlist` | 无需鉴权 | [查看文档](client/music-kg/top-playlist.md) |
| 酷狗榜单列表 | `GET` | `/api/v1/kg/rank/list` | 无需鉴权 | [查看文档](client/music-kg/rank-list.md) |
| 酷狗榜单曲目 | `GET` | `/api/v1/kg/rank/audio` | 无需鉴权 | [查看文档](client/music-kg/rank-audio.md) |
| 酷狗完整路由清单 | `GET` | `/api/v1/kg/**` | 按接口要求 | [查看文档](client/music-kg/routes.md) |

### 音乐托管代理

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 搜索歌曲（lib 代理） | `GET` | `/api/v1/proxy/lib/song/search` | 需托管 Cookie | [查看文档](client/music-proxy/lib-song-search.md) |
| 播放地址（lib 代理） | `GET` | `/api/v1/proxy/lib/song/url` | 需托管 Cookie | [查看文档](client/music-proxy/lib-song-url.md) |
| 歌词（lib 代理） | `GET` | `/api/v1/proxy/lib/song/lyric` | 需托管 Cookie | [查看文档](client/music-proxy/lib-song-lyric.md) |
| 搜索歌单（lib 代理） | `GET` | `/api/v1/proxy/lib/playlist/search` | 需托管 Cookie | [查看文档](client/music-proxy/lib-playlist-search.md) |
| 歌单曲目（lib 代理） | `GET` | `/api/v1/proxy/lib/playlist/tracks` | 需托管 Cookie | [查看文档](client/music-proxy/lib-playlist-tracks.md) |
| 推荐歌单（lib 代理） | `GET` | `/api/v1/proxy/lib/playlist/recommended` | 需托管 Cookie | [查看文档](client/music-proxy/lib-playlist-recommended.md) |
| 榜单列表（lib 代理） | `GET` | `/api/v1/proxy/lib/ranking/list` | 需托管 Cookie | [查看文档](client/music-proxy/lib-ranking-list.md) |
| 榜单曲目（lib 代理） | `GET` | `/api/v1/proxy/lib/ranking/tracks` | 需托管 Cookie | [查看文档](client/music-proxy/lib-ranking-tracks.md) |
| 酷狗搜索（kg 代理） | `GET` | `/api/v1/proxy/kg/search` | 需托管 Cookie | [查看文档](client/music-proxy/kg-search.md) |
| 热门搜索（kg 代理） | `GET` | `/api/v1/proxy/kg/search/hot` | 需托管 Cookie | [查看文档](client/music-proxy/kg-search-hot.md) |
| 搜索联想（kg 代理） | `GET` | `/api/v1/proxy/kg/search/suggest` | 需托管 Cookie | [查看文档](client/music-proxy/kg-search-suggest.md) |
| 默认搜索词（kg 代理） | `GET` | `/api/v1/proxy/kg/search/default` | 需托管 Cookie | [查看文档](client/music-proxy/kg-search-default.md) |
| 酷狗播放地址（kg 代理） | `GET` | `/api/v1/proxy/kg/song/url` | 需托管 Cookie | [查看文档](client/music-proxy/kg-song-url.md) |
| 酷狗播放地址新版（kg 代理） | `GET` | `/api/v1/proxy/kg/song/url/new` | 需托管 Cookie | [查看文档](client/music-proxy/kg-song-url-new.md) |
| 查找酷狗歌词（kg 代理） | `GET` | `/api/v1/proxy/kg/search/lyric` | 需托管 Cookie | [查看文档](client/music-proxy/kg-search-lyric.md) |
| 下载酷狗歌词（kg 代理） | `GET` | `/api/v1/proxy/kg/lyric` | 需托管 Cookie | [查看文档](client/music-proxy/kg-lyric.md) |
| 酷狗专辑详情（kg 代理） | `GET` | `/api/v1/proxy/kg/album/detail` | 需托管 Cookie | [查看文档](client/music-proxy/kg-album-detail.md) |
| 酷狗专辑曲目（kg 代理） | `GET` | `/api/v1/proxy/kg/album/songs` | 需托管 Cookie | [查看文档](client/music-proxy/kg-album-songs.md) |
| 酷狗歌单曲目（kg 代理） | `GET` | `/api/v1/proxy/kg/playlist/track/all` | 需托管 Cookie | [查看文档](client/music-proxy/kg-playlist-track-all.md) |
| 酷狗推荐歌单（kg 代理） | `GET` | `/api/v1/proxy/kg/top/playlist` | 需托管 Cookie | [查看文档](client/music-proxy/kg-top-playlist.md) |
| 酷狗榜单列表（kg 代理） | `GET` | `/api/v1/proxy/kg/rank/list` | 需托管 Cookie | [查看文档](client/music-proxy/kg-rank-list.md) |
| 酷狗榜单曲目（kg 代理） | `GET` | `/api/v1/proxy/kg/rank/audio` | 需托管 Cookie | [查看文档](client/music-proxy/kg-rank-audio.md) |
| 代理平台能力 | `GET` | `/api/v1/proxy/lib/platform/list` | 无需鉴权 | [查看文档](client/music-proxy/lib-platform-list.md) |
| Bilibili 视频详情（代理） | `GET` | `/api/v1/proxy/lib/song/detail` | 需托管 Cookie | [查看文档](client/music-proxy/lib-song-detail.md) |
