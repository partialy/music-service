# Music Service 接口文档

## 通用约定

Go 原生数据模型见 [music-lib 模型约定](client/music-lib/README.md)。

- 所有 JSON API 使用 `/api/v1` 前缀。管理接口位于 `/api/v1/admin`。
- 部署侧网关可处理鉴权。
- JSON 返回 `{ code, msg, data, success }`。成功为 `0`，失败为 `-1`。
- 管理接口分页使用 `offset` 和 `limit`；音乐原生分页使用 `page` 和 `limit`，搜索不提供虚构分页。

- 音乐接口的 `data` 保留上游返回。业务失败时查看 `success` 和 `msg`，HTTP 200 也可能包含业务失败。
- 在线文档支持对公开只读音乐接口和托管代理发起 GET/POST，并展示 HTTP 状态、响应体和耗时。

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

### Go 引擎管理（admin/music）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 引擎状态 | GET | /api/v1/admin/music/engine | 网关 | [查看文档](admin/music/music-engine.md) |
| 创建扫码会话 | POST | /api/v1/admin/music/login/create | 管理令牌 | [查看文档](admin/music/music-login-create.md) |
| 检查扫码会话 | POST | /api/v1/admin/music/login/check | 管理令牌 | [查看文档](admin/music/music-login-check.md) |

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

### Go 音乐 music-lib（client/music-lib）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 平台能力列表 | `GET` | `/api/v1/lib/platform/list` | 无需鉴权 | [查看文档](client/music-lib/platform-list.md) |
| 歌曲搜索 | `GET` | `/api/v1/lib/song/search` | 无需鉴权 | [查看文档](client/music-lib/song-search.md) |
| 歌曲链接解析 | `GET` | `/api/v1/lib/song/parse` | 无需鉴权 | [查看文档](client/music-lib/song-parse.md) |
| 歌曲播放地址 | `POST` | `/api/v1/lib/song/url` | 无需鉴权 | [查看文档](client/music-lib/song-url.md) |
| 指定音质播放地址 | `POST` | `/api/v1/lib/song/url/quality` | 无需鉴权 | [查看文档](client/music-lib/song-url-quality.md) |
| 可用音质 | `GET` | `/api/v1/lib/song/quality` | 无需鉴权 | [查看文档](client/music-lib/song-quality.md) |
| 歌词 | `POST` | `/api/v1/lib/song/lyric` | 无需鉴权 | [查看文档](client/music-lib/song-lyric.md) |
| 热门歌曲 | `GET` | `/api/v1/lib/song/hot` | 无需鉴权 | [查看文档](client/music-lib/song-hot.md) |
| 歌单搜索 | `GET` | `/api/v1/lib/playlist/search` | 无需鉴权 | [查看文档](client/music-lib/playlist-search.md) |
| 歌单曲目 | `GET` | `/api/v1/lib/playlist/tracks` | 无需鉴权 | [查看文档](client/music-lib/playlist-tracks.md) |
| 歌单链接解析 | `GET` | `/api/v1/lib/playlist/parse` | 无需鉴权 | [查看文档](client/music-lib/playlist-parse.md) |
| 推荐歌单 | `GET` | `/api/v1/lib/playlist/recommended` | 无需鉴权 | [查看文档](client/music-lib/playlist-recommended.md) |
| 歌单分类 | `GET` | `/api/v1/lib/playlist/categories` | 无需鉴权 | [查看文档](client/music-lib/playlist-categories.md) |
| 分类歌单 | `GET` | `/api/v1/lib/playlist/category/playlists` | 无需鉴权 | [查看文档](client/music-lib/playlist-category-playlists.md) |
| 个人歌单 | `GET` | `/api/v1/lib/playlist/user` | 无需鉴权 | [查看文档](client/music-lib/playlist-user.md) |
| 专辑搜索 | `GET` | `/api/v1/lib/album/search` | 无需鉴权 | [查看文档](client/music-lib/album-search.md) |
| 专辑曲目 | `GET` | `/api/v1/lib/album/tracks` | 无需鉴权 | [查看文档](client/music-lib/album-tracks.md) |
| 专辑链接解析 | `GET` | `/api/v1/lib/album/parse` | 无需鉴权 | [查看文档](client/music-lib/album-parse.md) |
| 排行榜 | `GET` | `/api/v1/lib/ranking/list` | 无需鉴权 | [查看文档](client/music-lib/ranking-list.md) |
| 榜单曲目 | `GET` | `/api/v1/lib/ranking/tracks` | 无需鉴权 | [查看文档](client/music-lib/ranking-tracks.md) |
| 账号会员状态 | `GET` | `/api/v1/lib/account/vip` | 无需鉴权 | [查看文档](client/music-lib/account-vip.md) |
| 酷狗 Songinfo 地址 | `POST` | `/api/v1/lib/song/url/songinfo` | 无需鉴权 | [查看文档](client/music-lib/song-url-songinfo.md) |

### Go 音乐 music-proxy（client/music-proxy）

| 接口名称 | 方法 | 路径 | 鉴权 | 文档 |
| :--- | :--- | :--- | :--- | :--- |
| 平台能力列表 | `GET` | `/api/v1/proxy/lib/platform/list` | 无需鉴权 | [查看文档](client/music-proxy/platform-list.md) |
| 歌曲搜索 | `GET` | `/api/v1/proxy/lib/song/search` | 需托管凭据 | [查看文档](client/music-proxy/song-search.md) |
| 歌曲链接解析 | `GET` | `/api/v1/proxy/lib/song/parse` | 需托管凭据 | [查看文档](client/music-proxy/song-parse.md) |
| 歌曲播放地址 | `POST` | `/api/v1/proxy/lib/song/url` | 需托管凭据 | [查看文档](client/music-proxy/song-url.md) |
| 指定音质播放地址 | `POST` | `/api/v1/proxy/lib/song/url/quality` | 需托管凭据 | [查看文档](client/music-proxy/song-url-quality.md) |
| 可用音质 | `GET` | `/api/v1/proxy/lib/song/quality` | 需托管凭据 | [查看文档](client/music-proxy/song-quality.md) |
| 歌词 | `POST` | `/api/v1/proxy/lib/song/lyric` | 需托管凭据 | [查看文档](client/music-proxy/song-lyric.md) |
| 热门歌曲 | `GET` | `/api/v1/proxy/lib/song/hot` | 需托管凭据 | [查看文档](client/music-proxy/song-hot.md) |
| 歌单搜索 | `GET` | `/api/v1/proxy/lib/playlist/search` | 需托管凭据 | [查看文档](client/music-proxy/playlist-search.md) |
| 歌单曲目 | `GET` | `/api/v1/proxy/lib/playlist/tracks` | 需托管凭据 | [查看文档](client/music-proxy/playlist-tracks.md) |
| 歌单链接解析 | `GET` | `/api/v1/proxy/lib/playlist/parse` | 需托管凭据 | [查看文档](client/music-proxy/playlist-parse.md) |
| 推荐歌单 | `GET` | `/api/v1/proxy/lib/playlist/recommended` | 需托管凭据 | [查看文档](client/music-proxy/playlist-recommended.md) |
| 歌单分类 | `GET` | `/api/v1/proxy/lib/playlist/categories` | 需托管凭据 | [查看文档](client/music-proxy/playlist-categories.md) |
| 分类歌单 | `GET` | `/api/v1/proxy/lib/playlist/category/playlists` | 需托管凭据 | [查看文档](client/music-proxy/playlist-category-playlists.md) |
| 专辑搜索 | `GET` | `/api/v1/proxy/lib/album/search` | 需托管凭据 | [查看文档](client/music-proxy/album-search.md) |
| 专辑曲目 | `GET` | `/api/v1/proxy/lib/album/tracks` | 需托管凭据 | [查看文档](client/music-proxy/album-tracks.md) |
| 专辑链接解析 | `GET` | `/api/v1/proxy/lib/album/parse` | 需托管凭据 | [查看文档](client/music-proxy/album-parse.md) |
| 排行榜 | `GET` | `/api/v1/proxy/lib/ranking/list` | 需托管凭据 | [查看文档](client/music-proxy/ranking-list.md) |
| 榜单曲目 | `GET` | `/api/v1/proxy/lib/ranking/tracks` | 需托管凭据 | [查看文档](client/music-proxy/ranking-tracks.md) |
| 酷狗 Songinfo 地址 | `POST` | `/api/v1/proxy/lib/song/url/songinfo` | 需托管凭据 | [查看文档](client/music-proxy/song-url-songinfo.md) |
