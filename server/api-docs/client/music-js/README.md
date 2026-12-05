# KG / KG Lite / WY 通用原生代理

## 路径

普通代理与托管代理均按原版路径转发，不再要求逐个注册业务接口。

| 引擎 | 直连 | 托管代理 |
| --- | --- | --- |
| KG | /kg/**、/api/v1/kg/** | /proxy/kg/**、/api/v1/proxy/kg/** |
| KG Lite | /kg-lite/**、/api/v1/kg-lite/** | /proxy/kg-lite/**、/api/v1/proxy/kg-lite/** |
| WY | /wy/**、/api/v1/wy/** | /proxy/wy/**、/api/v1/proxy/wy/** |

接口名、参数、业务请求方法与原版一致。统一目录中的单独接口文档只作为常用示例，不是全量路由清单。其他接口查看 Admin 的原版接口文档 /upstream-api-docs。无需为上游新增普通接口修改网关路由。

## 请求与响应

- 原始查询字符串（含重复参数）、请求方法、JSON、表单、multipart、二进制等请求体直接送到固定子服务。请求体上限 100 MiB，响应上限和超时沿用已有环境变量。
- Cookie、Authorization、自定义业务请求头原样转发；兼容 X-Music-Credential（非空时作为显式 Cookie 覆盖）。原版 query/body Cookie 继续由上游解释，优先使用调用者凭据。
- 直接返回原生响应体、Content-Type 和 HTTP 状态，JSON 保留原始文本及大整数。WY 业务状态读取顶层 code，KG、KG Lite 读取顶层 status 和 error_code。无内容、HEAD 保持无响应体。
- 仅直连多条 Set-Cookie 分开返回，移除原子服务 Domain，并把 Path 映射到当前代理前缀，避免 KG、KG Lite、WY 和直连/托管路径之间串 Cookie。浏览器根路径限定的 __Host- Cookie 不转发。原版的其他 Cookie 属性保留。
- HTTP 跳转不自动跟随；同一子服务的 Location 重写到对应代理前缀。连接级头、Host、长度、压缩等由代理处理，不转发网关内部令牌。非 JSON 活动内容使用沙箱隔离，原版交互文档仍走 /upstream-docs。
- WY 原始任意 API/解密工具路由（/api、/eapi/decrypt）不对外代理；调用者的网络 proxy/PAC 配置不会传到实际网络请求，避免将网关用作网络跳板。

## 托管 Cookie

普通代理永远不读取服务端 Cookie。托管代理首先尊重调用者提供的 Cookie、Authorization、X-Music-Credential，以及原版 query/body Cookie。

没有调用者凭据时，仅对现有已确认只读查询及允许的参数注入对应引擎的服务端 Cookie（GET/HEAD/POST；POST 支持 JSON 或 URL 编码表单）。此时不返回包含凭据的响应，不自动写回服务端 Cookie，不跨引擎回退。需要托管凭据但尚未配置时返回 503。

全部 /api/v1/proxy/ 路径不返回 Set-Cookie（即使使用调用者 Cookie）。其他原版接口照常转发，但不注入共享账号；账号操作、登录、上传及授权歌曲地址等使用调用者自身合法凭据或上游匿名模式。特殊业务处理或共享账号授权策略才使用白名单，不影响普通原生路由。

## 示例

```http
GET /api/v1/kg/search?keywords=晴天
Cookie: token=YOUR_OWN_COOKIE
```

```http
POST /api/v1/wy/search
Content-Type: application/json

{"keywords":"晴天","type":1}
```

```http
GET /api/v1/proxy/kg-lite/search?keywords=晴天
```

第三个示例无调用者凭据时读取 kg/adapter=kg-lite 专属托管 Cookie。仅在可信局域网或具备访问控制的 HTTPS 网关后使用；不要把服务端账号 Cookie、管理令牌及日志暴露给外部用户。
