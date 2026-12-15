# 仅在 Codex 完成原文、差异、讨论及本地验证后，从受信任的 main 调用。
# 该命令只登记审核结论，不能绕过 GitHub 的完整 CI、合并前复核和分支保护。
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateRange(1, 2147483647)][int]$Number,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$ReviewedHead,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$ReviewedBase,
    [switch]$Record
)
$ErrorActionPreference = 'Stop'
$trusted = git rev-parse --verify "${ReviewedBase}:scripts/news/mark-reviewed.ps1"
if ($LASTEXITCODE -or !$trusted) { throw '请先同步已审核的 main 脚本' }
$actual = git hash-object --path=scripts/news/mark-reviewed.ps1 -- $PSCommandPath
if ($LASTEXITCODE -or $actual -cne $trusted) { throw '本机登记脚本与审核基线不一致' }
$repo = 'yufeng97/coding-plan-comparison'
$api = "https://api.github.com/repos/$repo"
$env:GCM_INTERACTIVE = 'Never'
$token = $env:GH_TOKEN
if (!$token) {
    $credential = ("protocol=https`nhost=github.com`n`n" | git credential fill) | ConvertFrom-StringData
    $token = $credential.password
}
if (!$token) { throw '缺少 GitHub 登录凭据' }
$headers = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json' }
$pr = Invoke-RestMethod "$api/pulls/$Number" -Headers $headers
if ($pr.state -ne 'open' -or $pr.head.repo.full_name -ne $repo -or $pr.base.ref -cne 'main' -or
    $pr.head.sha -cne $ReviewedHead -or $pr.base.sha -cne $ReviewedBase) {
    throw '仓库、状态或提交已变化，需要重新审查'
}
$files = @(Invoke-RestMethod "$api/pulls/$Number/files?per_page=100" -Headers $headers | ForEach-Object { $_ })
if (!$files.Count -or $files.Count -ne $pr.changed_files -or $files.Count -gt 2) { throw '请核对 PR 文件列表' }
foreach ($file in $files) {
    if ($file.filename -cnotmatch '^data/news/(curated|decisions)\.json$' -or $file.status -ne 'modified' -or $file.previous_filename) {
        throw '只允许登记对精选与决定 JSON 的修改'
    }
}
$status = @{ context = 'news/ai-review'; state = 'success'; description = "Reviewed base $ReviewedBase" }
if (!$Record) {
    Write-Output "PR #$Number 的提交和文件范围通过预检，未登记审核结论。"
    return
}
$result = Invoke-RestMethod "$api/statuses/$ReviewedHead" -Method Post -Headers $headers -Body ($status | ConvertTo-Json) -ContentType 'application/json'
if ($result.creator.login -ne 'yufeng97' -or $result.state -ne 'success') { throw '审核状态未由仓库所有者登记' }
Write-Output "PR #$Number 已登记 news/ai-review，head $ReviewedHead，base $ReviewedBase"
