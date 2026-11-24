# 保存独立 Cookie

PUT /api/v1/admin/credentials/:platform

JSON 请求体为 {"cookie":"调用者合法 Cookie"}。服务端加密保存，不返回 Cookie 内容。

Admin 配置目标与请求映射：

| 配置目标 | 保存接口 |
| --- | --- |
| kg | PUT /api/v1/admin/credentials/kg?adapter=kg |
| wy | PUT /api/v1/admin/credentials/wy?adapter=wy |
| kg-lite | PUT /api/v1/admin/credentials/kg-lite |
| lib-kg | PUT /api/v1/admin/credentials/lib-kg |
| lib-wy、lib-qq、lib-kw 等 | PUT /api/v1/admin/credentials/lib-音源标识 |

Go 支持全部 13 个音源；旧 platform=音源、adapter=lib 参数继续兼容。历史省略 adapter 的接口维持旧 Go 默认配置语义，同音源明确 lib 配置优先于历史默认配置。不在不同适配器或不同音源之间回退。停用和检测使用相同目标（检测在路径后加 /test，query adapter 不变）。

## 保存前格式校验

Admin 输入与服务端保存使用一致规则。普通 Cookie 使用 key=value; key2=value2。允许空值、值中的等号、首尾空格、分隔符周围空格以及单个尾部分号；保存时规范为 key=value; key2=value2，不解码或改写值。拒绝缺少等号、空键名、非法键名、重复键名、双分号/空段、控制字符、全角分隔符、非法值字符以及误粘贴 Cookie:/Set-Cookie: 或响应属性（Path、Domain、Expires、HttpOnly 等）。最大长度 16384 字符。

lib-spotify 兼容单行 JSON 字符串键值配置和 & 分隔配置；lib-apple 兼容符合令牌形状的原始令牌。格式错误返回 HTTP 400 和具体项号/错误原因，不回显任何 Cookie 值，既有配置不会被覆盖。格式检查不等于账号有效性或权益检查，网络检测仍通过原有 /test 接口单独执行。历史已保存配置不会自动修改；重新保存时应用新规则。

## Admin 输入方式

Cookie 类型支持字符串（默认）与键值对。键值对每行由键和值组成，可动态添加、删除；空白键自动忽略，非空键允许空值。保存时按行顺序拼接为 key=value; key2=value2 并使用现有格式校验，至少需要一个非空键。重复键、非法字符、分隔符注入等错误会提示对应行号。切换类型保留各自未保存内容，成功保存后清空输入。接口请求体、加密存储及代理逻辑不变。
