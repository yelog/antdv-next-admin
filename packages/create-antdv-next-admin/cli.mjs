import { basename, resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

import pkg from './package.json' with { type: 'json' };
import { createProject } from './project.mjs';

const templates = ['minimal', 'starter', 'full'];
const switches = {
  mock: '本地 Mock',
  skills: 'AI 开发指南与 Skill',
  i18n: '中英日韩四语切换',
  charts: 'ECharts 图表工作台',
  editors: 'TipTap、Milkdown 与 CodeMirror',
};
const help = `用法  npm create antdv-next-admin
      npm create antdv-next-admin@latest [目录] -- [选项]
      create-antdv-next-admin [目录] [选项]
  --template minimal|starter|full    极简布局 / 业务后台（默认） / 完整示例
  --[no-]mock                       本地开发 Mock
  --[no-]skills                     AI 开发指南与 Skill
  --[no-]i18n                       四语资源和切换
  --[no-]charts                     图表工作台
  --[no-]editors                    富文本、Markdown 和代码编辑器
  --interactive                     逐项选择配置
  --version                         显示初始化工具版本
  --help                            显示帮助

Minimal 只含布局和路由。Starter 包含登录、权限、Pro 组件和页面生成器，默认启用 Mock 与 Skill。
Full 增加全部示例，必须保留四语、图表和编辑器。目标目录须为新目录或空目录。`;

async function options(defaultPath) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: {
      template: { type: 'string', short: 't' },
      interactive: { type: 'boolean', short: 'i' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      ...Object.fromEntries(Object.keys(switches).map((key) => [key, { type: 'boolean' }])),
    },
  });
  if (values.help) return console.log(help);
  if (values.version) return console.log(pkg.version);
  if (positionals.length > 1) throw new Error('只接受一个目标目录。');
  const interactive = values.interactive || (!positionals.length && stdin.isTTY);
  if (interactive && !stdin.isTTY) throw new Error('交互选择需要终端。');
  const rl = interactive ? createInterface({ input: stdin, output: stdout }) : undefined;
  try {
    const path = positionals[0] ?? (await rl?.question(`项目目录 (${defaultPath}) `))?.trim() ?? '';
    if (!path && !rl) throw new Error(help);
    const target = resolve(path || defaultPath);
    const template =
      values.template ||
      (
        await rl?.question('模板 minimal 极简布局 / starter 业务后台 / full 完整示例 (starter) ')
      )?.trim() ||
      'starter';
    if (!templates.includes(template)) throw new Error('未知模板 ' + template);
    const features = {};
    for (const [key, title] of Object.entries(switches)) {
      const fullOnly = !['mock', 'skills'].includes(key);
      const enabled = template === 'full' || (template === 'starter' && !fullOnly);
      const fixed = template === 'minimal' || (template === 'full' && fullOnly);
      if (fixed && values[key] !== undefined && values[key] !== enabled) {
        throw new Error(`${template} 模板不支持此配置（${title}），请改用 starter。`);
      }
      let value = values[key];
      if (!fixed && rl && value === undefined) {
        // The terminal can display only one pending question at a time.
        // oxlint-disable-next-line no-await-in-loop
        const answer = (await rl.question(`${title} ${enabled ? '[Y/n]' : '[y/N]'} `)).trim();
        if (answer && !/^(y|yes|n|no)$/i.test(answer)) throw new Error('请输入 y 或 n。');
        if (answer) value = /^y/i.test(answer);
      }
      features[key] = value ?? enabled;
    }
    return { target, template, ...features };
  } finally {
    rl?.close();
  }
}

export async function run(loadTemplate, { checkout } = {}) {
  try {
    const config = await options(checkout ? '../my-admin' : 'my-admin');
    if (!config) return;
    const count = createProject(config, loadTemplate(), checkout);
    console.log(
      '已创建 ' + config.template + ' 项目 ' + basename(config.target) + '（' + count + ' 个文件）',
    );
    if (!config.mock && config.template !== 'minimal')
      console.log('已关闭 Mock，请先按 README 配置真实 API。');
    console.log("\ncd '" + config.target.replaceAll("'", "'\\''") + "'\nnpm ci\nnpm run dev");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
