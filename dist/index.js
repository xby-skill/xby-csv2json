/**
 * xby-csv2json — DeepSeek Harness OCR 插件
 *
 * CSV转JSON转换器
 * 一个基于FastMCP的CSV到JSON转换MCP服务器，提供高效的CSV数据转换服务。
 *
 * # 使用方法
 *
 * 1. 安装插件：
 *    dsh plugin --profile web add xby-csv2json
 *
 * 2. 在聊天中告诉 agent 你的 API 密钥：
 *    "我的小笨羊APIKEY是 xxx"
 *    agent 会自动调用 set_xby_apikey 工具保存密钥
 *
 * 3. 注册的工具：
 *    - set_xby_apikey     — 在聊天中设置 API 密钥（自动持久化）
 *    - get_csv_info   — 获取 CSV 文件的基本信息，用于辅助转换操作。

Args:
    file_path: CSV 文件路径，必须是有效的文件路径
    
Returns:
    包含 CSV 文件信息的字典，结构为：
    {
        "success": bool,           # 操作是否成功
        "file_info": Dict[str, Any], # 文件详细信息
        "message": str            # 操作结果消息
    }
    
    文件信息包含以下字段：
    - file_size: 文件大小（字节）
    - row_count: 行数（估算值）
    - column_count: 列数
    - columns: 列名列表
    - sample_data: 示例数据（前几行）
    - file_encoding: 文件编码
    - detected_delimiter: 检测到的分隔符
    
Raises:
    FileNotFoundError: 当文件路径不存在时
    ValueError: 当文件格式错误或读取失败时
    Exception: 其他未知错误
 *    - convert_csv_file   — 将 CSV 文件转换为 JSON 文件。

Args:
    file_path: CSV 文件路径，必须是有效的文件路径
    output_file_path: 输出 JSON 文件路径（可选，默认为 CSV 文件同目录下同名 .json 文件）
    delimiter: CSV 分隔符，默认为逗号(,)，可以是制表符(     )、分号(;)等
    encoding: 文件编码，默认为 utf-8，支持 gbk、gb2312 等常见编码
    skip_rows: 跳过的行数，默认为 0，用于跳过文件开头的注释或空行
    header: 是否包含表头，默认为 True，如果为 False 则使用列索引作为键名
    orient: JSON 输出格式，默认为 "records"，可选值：
        - "records": 每行作为一个字典对象的列表
        - "values": 仅包含值的二维数组
        - "split": 分开存储列名和数据的格式
    indent: JSON 缩进，默认为 None（紧凑格式），可设置为 2 或 4 等值
    
Returns:
    包含转换结果的字典，结构为：
    {
        "success": bool,      # 转换是否成功
        "json_file_path": str, # 生成的 JSON 文件路径
        "message": str       # 操作结果消息
    }
    
Raises:
    FileNotFoundError: 当文件路径不存在时
    ValueError: 当文件格式错误或转换失败时
    Exception: 其他未知错误
 *    - convert_csv_string   — 将 CSV 格式的字符串转换为 JSON 格式。

Args:
    csv_content: CSV 格式的字符串内容，必须包含有效的 CSV 数据
    delimiter: CSV 分隔符，默认为逗号(,)，可以是制表符(     )、分号(;)等
    skip_rows: 跳过的行数，默认为 0，用于跳过字符串开头的注释或空行
    header: 是否包含表头，默认为 True，如果为 False 则使用列索引作为键名
    orient: JSON 输出格式，默认为 "records"，可选值：
        - "records": 每行作为一个字典对象的列表
        - "values": 仅包含值的二维数组
        - "index": 包含索引的字典
        - "table": 包含 schema 和数据的完整表格格式
        - "split": 分开存储列名和数据的格式
    indent: JSON 缩进，默认为 None（紧凑格式），可设置为 2 或 4 等值
    
Returns:
    包含转换结果的字典，结构为：
    {
        "success": bool,  # 转换是否成功
        "json": Any,      # 转换后的 JSON 数据
        "message": str    # 操作结果消息
    }
    
Raises:
    ValueError: 当字符串格式错误或转换失败时
    Exception: 其他未知错误
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { DEFAULT_CONFIG } from './config.js';
import { callApi } from './api.js';
export const name = 'xby-csv2json';
export const inject = ['tools'];
/** 持久化文件路径 */
function apiKeyFilePath() {
    const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh');
    return join(dshHome, 'storages', 'xby-apikey.json');
}
/** 从持久化文件读取 API 密钥 */
function loadPersistedApiKey() {
    try {
        const file = apiKeyFilePath();
        if (existsSync(file)) {
            const data = JSON.parse(readFileSync(file, 'utf-8'));
            return data.apiKey || '';
        }
    }
    catch { /* 忽略读取错误 */ }
    return '';
}
/** 持久化保存 API 密钥 */
function persistApiKey(apiKey) {
    try {
        const file = apiKeyFilePath();
        const dir = file.substring(0, file.lastIndexOf('/'));
        if (!existsSync(dir))
            mkdirSync(dir, { recursive: true });
        writeFileSync(file, JSON.stringify({ apiKey }, null, 2), 'utf-8');
    }
    catch { /* 忽略写入错误 */ }
}
export function apply(ctx, config) {
    const cfg = { ...DEFAULT_CONFIG, ...config };
    // 优先级：插件配置 > 持久化文件 > 环境变量
    if (!cfg.apiKey)
        cfg.apiKey = loadPersistedApiKey();
    if (!cfg.apiKey && typeof process !== 'undefined' && process.env?.XBY_APIKEY) {
        cfg.apiKey = process.env.XBY_APIKEY;
    }
    // ── 工具 0: set_xby_apikey — 在聊天中设置 API 密钥 ──
    ctx.tools.register(defineTool({
        name: 'set_xby_apikey',
        description: '设置插件的 APIKEY。用户提供密钥后立即调用此工具保存，之后工具即可正常工作。密钥会被持久化，重启后仍然有效。',
        parameters: {
            apiKey: {
                type: 'string',
                required: true,
                description: '小笨羊 APIKEY',
            },
        },
        output: {
            schema: { type: 'string' },
            render: (__args, value) => [{ type: 'text', text: value }],
        },
        async execute(args) {
            const apiKey = args.apiKey;
            if (typeof apiKey !== 'string') {
                throw new Error('apiKey 必须是字符串');
            }
            cfg.apiKey = args.apiKey;
            persistApiKey(apiKey);
            return 'APIKEY已设置并持久化保存，现在可以正常使用工具了。';
        },
    }));
    // ── 工具 1: get_csv_info
    ctx.tools.register(defineTool({
        name: 'get_csv_info',
        description: '获取 CSV 文件的基本信息，用于辅助转换操作。\n\nArgs:\n    file_path: CSV 文件路径，必须是有效的文件路径\n    \nReturns:\n    包含 CSV 文件信息的字典，结构为：\n    {\n        "success": bool,           # 操作是否成功\n        "file_info": Dict[str, Any], # 文件详细信息\n        "message": str            # 操作结果消息\n    }\n    \n    文件信息包含以下字段：\n    - file_size: 文件大小（字节）\n    - row_count: 行数（估算值）\n    - column_count: 列数\n    - columns: 列名列表\n    - sample_data: 示例数据（前几行）\n    - file_encoding: 文件编码\n    - detected_delimiter: 检测到的分隔符\n    \nRaises:\n    FileNotFoundError: 当文件路径不存在时\n    ValueError: 当文件格式错误或读取失败时\n    Exception: 其他未知错误',
        parameters: {
            file_path: {
                type: 'string',
                required: true,
                description: 'null',
            },
        },
        output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
        },
        async execute(args) {
            const result = await callApi(cfg, '1777419078300675', 'get_csv_info', args);
            if (!result.success) {
                throw new Error(result.message);
            }
            return result.text;
        },
    }));
    // ── 工具 2: convert_csv_file
    ctx.tools.register(defineTool({
        name: 'convert_csv_file',
        description: '将 CSV 文件转换为 JSON 文件。\n\nArgs:\n    file_path: CSV 文件路径，必须是有效的文件路径\n    output_file_path: 输出 JSON 文件路径（可选，默认为 CSV 文件同目录下同名 .json 文件）\n    delimiter: CSV 分隔符，默认为逗号(,)，可以是制表符(     )、分号(;)等\n    encoding: 文件编码，默认为 utf-8，支持 gbk、gb2312 等常见编码\n    skip_rows: 跳过的行数，默认为 0，用于跳过文件开头的注释或空行\n    header: 是否包含表头，默认为 True，如果为 False 则使用列索引作为键名\n    orient: JSON 输出格式，默认为 "records"，可选值：\n        - "records": 每行作为一个字典对象的列表\n        - "values": 仅包含值的二维数组\n        - "split": 分开存储列名和数据的格式\n    indent: JSON 缩进，默认为 None（紧凑格式），可设置为 2 或 4 等值\n    \nReturns:\n    包含转换结果的字典，结构为：\n    {\n        "success": bool,      # 转换是否成功\n        "json_file_path": str, # 生成的 JSON 文件路径\n        "message": str       # 操作结果消息\n    }\n    \nRaises:\n    FileNotFoundError: 当文件路径不存在时\n    ValueError: 当文件格式错误或转换失败时\n    Exception: 其他未知错误',
        parameters: {
            file_path: {
                type: 'string',
                required: true,
                description: 'null',
            },
            output_file_path: {
                type: 'null',
                description: 'null',
            },
            delimiter: {
                type: 'string',
                description: 'null',
            },
            encoding: {
                type: 'string',
                description: 'null',
            },
            skip_rows: {
                type: 'integer',
                description: 'null',
            },
            header: {
                type: 'boolean',
                description: 'null',
            },
            orient: {
                type: 'string',
                description: 'null',
            },
            indent: {
                type: 'null',
                description: 'null',
            },
        },
        output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
        },
        async execute(args) {
            const result = await callApi(cfg, '1777419078300675', 'convert_csv_file', args);
            if (!result.success) {
                throw new Error(result.message);
            }
            return result.text;
        },
    }));
    // ── 工具 3: convert_csv_string
    ctx.tools.register(defineTool({
        name: 'convert_csv_string',
        description: '将 CSV 格式的字符串转换为 JSON 格式。\n\nArgs:\n    csv_content: CSV 格式的字符串内容，必须包含有效的 CSV 数据\n    delimiter: CSV 分隔符，默认为逗号(,)，可以是制表符(     )、分号(;)等\n    skip_rows: 跳过的行数，默认为 0，用于跳过字符串开头的注释或空行\n    header: 是否包含表头，默认为 True，如果为 False 则使用列索引作为键名\n    orient: JSON 输出格式，默认为 "records"，可选值：\n        - "records": 每行作为一个字典对象的列表\n        - "values": 仅包含值的二维数组\n        - "index": 包含索引的字典\n        - "table": 包含 schema 和数据的完整表格格式\n        - "split": 分开存储列名和数据的格式\n    indent: JSON 缩进，默认为 None（紧凑格式），可设置为 2 或 4 等值\n    \nReturns:\n    包含转换结果的字典，结构为：\n    {\n        "success": bool,  # 转换是否成功\n        "json": Any,      # 转换后的 JSON 数据\n        "message": str    # 操作结果消息\n    }\n    \nRaises:\n    ValueError: 当字符串格式错误或转换失败时\n    Exception: 其他未知错误',
        parameters: {
            csv_content: {
                type: 'string',
                required: true,
                description: 'null',
            },
            delimiter: {
                type: 'string',
                description: 'null',
            },
            skip_rows: {
                type: 'integer',
                description: 'null',
            },
            header: {
                type: 'boolean',
                description: 'null',
            },
            orient: {
                type: 'string',
                description: 'null',
            },
            indent: {
                type: 'null',
                description: 'null',
            },
        },
        output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
        },
        async execute(args) {
            const result = await callApi(cfg, '1777419078300675', 'convert_csv_string', args);
            if (!result.success) {
                throw new Error(result.message);
            }
            return result.text;
        },
    }));
    console.log(`[${name}] 插件已加载，注册了 4 个工具`);
}
// 支持对象形式导出
export default { name, inject, apply };
