$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'easyDesign 一键启动'

Write-Host '==============================================='
Write-Host '  easyDesign 一键启动（本地优先原型设计工具）'
Write-Host '==============================================='
Write-Host ''

Write-Host '[1/3] 检查运行环境...'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host '  [错误] 未检测到 Node.js，请先安装 Node.js 18+ 后重试：'
    Write-Host '         https://nodejs.org/zh-cn'
    Write-Host ''
    Read-Host '按回车键退出'
    exit 1
}
Write-Host '  Node.js 已就绪。'

Write-Host '[2/3] 检查依赖...'
if (-not (Test-Path (Join-Path $PSScriptRoot 'node_modules'))) {
    Write-Host '  首次运行，正在安装依赖（约 1-2 分钟，仅此一次）...'
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host '  [错误] 依赖安装失败，请检查网络后重试，或手动执行：npm install'
        Write-Host ''
        Read-Host '按回车键退出'
        exit 1
    }
}
Write-Host '  依赖已就绪。'

Write-Host '[3/3] 启动开发服务器并打开浏览器...'
Write-Host '  - 浏览器未自动打开时，请手动访问窗口中提示的 Local 地址'
Write-Host '  - 首次启动需构建预览运行时，请稍候'
Write-Host '  - 使用期间请保持本窗口开启；关闭窗口即停止服务'
Write-Host ''
Write-Host '提示：停止服务请按 Ctrl+C。'
Write-Host ''

npm run start
if ($LASTEXITCODE -ne 0) {
    Write-Host ''
    Write-Host '  [错误] 启动失败。常见原因：端口被占用、依赖不完整（删除 node_modules 后重试）。'
    Read-Host '按回车键退出'
    exit 1
}

Write-Host ''
Write-Host '服务已停止。'
Read-Host '按回车键退出'
