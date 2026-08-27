# moc3 测试样本

来源：Live2D 官方 CubismWebSamples 仓库（Hiyori）
https://github.com/Live2D/CubismWebSamples
下载：https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Hiyori/Hiyori.moc3
改名为 `sample.moc3` 放入本目录（已放好，.gitignore 排除不入库）。
同目录 `hiyori.model3.json`（同样不入库）供 T13 交叉验证。
注意：样本受 Live2D 使用条款约束，仅供本地测试。
测试用 `it.skipIf(!existsSync(FIXTURE))` 模式：无 fixture 时自动跳过。
