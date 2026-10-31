# koishi-plugin-{{name}}

{{description}}

## 安装

```sh
npm i koishi-plugin-{{name}}
```

在 `koishi.yml` 中添加：

```yaml
plugins:
  {{name}}:
    enabled: true
    limit: 5
```

或在控制台「插件配置」中搜索并启用。

## 配置项

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | 是否启用 |
| `limit` | number | `5` | 单次最多处理的条数 |

## 开发

```sh
npm install
npm run typecheck
npm run build
```
