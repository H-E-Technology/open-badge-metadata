# 脆弱性の知らせ方

このリポジトリのコードや、配信しているファイルに脆弱性を見つけたときは、公開の issue や PR には書かず、GitHub の非公開の脆弱性報告で知らせてください。報告は、リポジトリの管理者だけが読めます。

## 知らせ方

1. リポジトリの「Security」タブを開きます。
2. 「Report a vulnerability」を押し、内容を書いて送ります（[報告の画面](https://github.com/H-E-Technology/open-badge-metadata/security/advisories/new)）。

## 対象

- `main` ブランチのコード（`src/`、`scripts/`、`.github/workflows/` など）
- 配信している JSON-LD コンテキスト、JSON Schema、照合用のデータ（`https://h-e-technology.github.io/open-badge-metadata/draft/` の下）
- npm のパッケージ（公開した後）

## 書いてほしいこと

- 影響を受けるもの（関数、ファイル、URL）と、確かめたコミットか版
- 再現の手順か、入力の例
- 起きること（検証を止められる、検証をすり抜けられる、別のホストへのリンクを作れる、など）
