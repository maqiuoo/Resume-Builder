# Folio · Resume Builder

把 GitHub 项目与个人经历整理成可编辑的多语言简历。工作台运行在 Node.js 上，发布的简历是一个独立 HTML 页面，可以直接托管在 GitHub Pages。

## 快速开始

使用 Node.js 24 和 npm，在终端执行以下命令。

```bash
git clone https://github.com/maqiuoo/Resume-Builder.git
cd Resume-Builder
npm ci
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。首次进入会载入虚构示例。点击「设置 → 新建空白简历」开始填写，或者点击「AI 生成简历」。手动编辑、模板预览、备份和导出可直接使用。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 同时启动 Vite 前端和 Express API。修改服务端代码或环境变量后重启进程 |
| `npm test` | 使用 Node 测试运行器检查数据、输出格式和外部 API 调用逻辑，外部请求使用模拟响应 |
| `npm run build` | TypeScript 类型检查和前端生产构建 |
| `npm start` | 构建后启动生产服务，运行目录需要保留 server、src 和 dist |

## 从项目生成简历

1. 在「设置」中填入 OpenAI API Key 和模型名，或按下文配置服务端。页面填写的密钥只保留在当前标签页内存中。
2. 点击「AI 生成简历」，选择生成整份简历或追加项目经历。填写个人资料、目标岗位、分工和有依据的指标。只有个人资料时也可以生成。
3. 粘贴 GitHub 仓库网址或 `owner/repo`，每次最多 4 个。默认读取仓库元数据和 README。勾选扩展分析会补充最多两份文档和一份依赖清单。点击「选文件」可改为只使用指定文件的正文及仓库元数据，每个仓库最多 6 个文件。
4. 点击「一键生成」，核对返回的文档来源、简历描述和数字，再应用到编辑器。原始文件内容和个人资料会发往配置的模型提供商。私有仓库需要 GitHub 授权。

文件选择器支持常见文档、源码和项目清单，显示至多 5,000 条候选路径。单个文件应小于 500 KB，每个项目最多提取约 18,000 个字符，按文件均分。较长材料请优先选择介绍项目成果的文档。

## 排版和语言

- **内容** · 可替换或移除头像，拖动排序、隐藏模块，编辑条目和链接。支持学会、论文、奖项、推文及自定义模块。空条目自动折叠。工作经历按换行分点，技能按逗号分标签。
- **模板** · 典雅适合一般求职，侧栏适合技能和链接较多的履历，学术适合长履历与论文，现代适合精选作品。可直接预览当前内容。
- **样式** · 调节主题色、字号和间距，或应用基于内容长度和模块类型的推荐排版。
- **语言** · 支持中文、英文、日文、法文、德文、西班牙文和韩文。每种语言可以保留一份独立简历。可复制后手工修改，也可以将当前版本交给 AI 翻译。翻译包含隐藏模块。勾选要展示的版本，勾选顺序决定网页默认语言。
- **草稿** · 当前工作区保存在浏览器的 localStorage 中，支持本次编辑的撤销和重做。切换设备、清理浏览器数据或更换工作区前，可导出 JSON 并在「设置」中恢复。

## 导出和同步

| 输出 | 使用方式 |
| --- | --- |
| GitHub README | 下载适合 GitHub 个人主页的 README.md，项目采用 GFM 表格 |
| PDF | 在浏览器打印窗口选择「另存为 PDF」，使用 A4 纸并关闭浏览器页眉页脚。建议使用近期 Chrome 或 Edge |
| Markdown | 下载当前语言的纯文本简历，保留标题、列表和外链 |
| 独立网页 | 下载含所选语言、头像和样式的 index.html，支持切换语言和打印。网页使用阅读设备上的本地字体 |
| JSON | 包含全部语言、隐藏内容及样式的可编辑备份 |

### 发布到 GitHub Pages

1. 点击「连接 GitHub」。可选 OAuth，或直接使用[个人访问令牌](https://github.com/settings/personal-access-tokens/new)。公开仓库可匿名读取，遇到 API 配额限制时可连接账号。读取私有文件需要 Contents 读权限。
2. 发布使用本人名下的独立公开仓库。最简单的做法是预先创建一个空仓库，给细粒度令牌授予该仓库的 Contents、Administration、Pages 读写权限。自动创建新仓库还需允许创建仓库并访问新仓库。OAuth App 或经典令牌需要 `repo` 范围。
3. 点击「发布到网页」，选择仓库名称和公开语言，检查联系方式、头像和内容，点击「发布并同步」。默认仓库名 `resume` 对应 `https://<用户名>.github.io/resume/`。选择个人主页地址会使用名为 `<用户名>.github.io` 的仓库。
4. 服务将网页提交到默认分支的根目录并启用 Pages。首次构建可能耗时几分钟。之后编辑完成后再次点击「发布并同步」，内容一致时会跳过提交。网页中的选择器支持多语言，也可直接访问 `#zh`、`#en`、`#ja` 等地址。

如目标已存在其他首页、非兼容 Pages 来源或其他项目文件，请选择新仓库。遇到「已提交，但 Pages 启用失败」时，检查权限及仓库 Pages 设置，再以相同仓库名重试。公开仓库的历史提交会保留旧版内容。

## 可选服务端配置

复制环境变量示例，再按需修改。

```bash
cp .env.example .env
```

| 变量 | 说明 |
| --- | --- |
| `AI_BASE_URL` | 默认 https://api.openai.com/v1 ，服务应支持 Chat Completions 和 JSON Object 模式 |
| `AI_MODEL` | 默认 `gpt-4o-mini`，可在设置中覆盖 |
| `AI_API_KEY` | 可选服务端密钥。配置后能访问该服务的用户可以消耗该密钥的额度，适用于个人或受控环境 |
| `APP_URL` | 浏览器访问服务的完整源地址，默认 http://localhost:3000 |
| `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET` | 在 [GitHub OAuth Apps](https://github.com/settings/developers) 注册应用后填写。回调地址为 `<APP_URL>/api/github/callback` |
| `HOST`、`PORT` | 默认 127.0.0.1 和 3000 |

反向代理需要保留原始 Host，设置 APP_URL 为外部地址。将 TRUSTED_PROXIES 设为可信代理地址或网段，多个值以逗号分隔。代理与服务同机时可以填写 loopback，由代理覆盖 X-Forwarded-For，方便按客户端 IP 限流。默认直接使用连接来源地址。

生产使用时通过 HTTPS 反向代理访问同一个 Node 服务。GitHub 授权使用 HttpOnly Cookie，令牌保存在单进程内存中，8 小时后或服务重启后需重新登录。API Key 和令牌均不写入简历或导出文件。应用服务负责授权和模型调用，GitHub Pages 只需托管发布生成的静态页面。

## 代码入口

- `src/model.ts` 定义草稿、语言和模块的数据约束，`src/main.tsx` 管理编辑历史及预览。
- `src/Editor.tsx`、`src/Panels.tsx`、`src/Dialogs.tsx` 实现编辑、样式、生成、导出与发布。
- `src/render.ts` 和 `src/paper.css` 统一工作台预览、网页和打印的简历排版。
- `server/index.ts` 处理 HTTP 和授权，`server/github.ts` 处理文件获取和发布，`server/ai.ts` 处理模型请求及响应校验。

示例头像来自 [Unsplash](https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d)，示例姓名、任职经历和数值仅用于演示排版。
