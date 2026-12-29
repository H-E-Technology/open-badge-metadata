# マイクロクレデンシャル記述子の格納ルール（案 0.1）

状態: 案。語彙と本文の言い回しは決まった（評価の方法の 9 種は確定の予定）。本番の公開先は会社が新しく取るドメインで、その名前は未定である。このルールの型、検証、文章を作る関数、JSON-LD コンテキスト、JSON Schema は、このパッケージにある。コンテキストと JSON Schema は、試すための置き場所で配信している。決めていない点は [open-questions.md](open-questions.md) にまとめている。

## 1. 解きたい問題

国内の「マイクロクレデンシャルをデジタル発行するためのガイドライン 3.0」は、学修成果や学習量など 11 の記述子を `criteria.narrative` に 1 つの文章として入れる。

```text
学習量（総学習時間） (Learner effort):
90 時間（90 hours）
```

人は読めるが、受け取った側のウォレットや他のシステムは、「90」という数値や「オンライン」という区分を値として取り出せない。検索、比較、他システムへの取り込みに使えない。

このルールは、同じ 11 記述子を値として取り出せる形でも格納する方法を定める。

## 2. 方針

1. **項目は増やさない。** 記述子の一覧と必須・選択の区分は、マイクロクレデンシャルのフレームワーク 1.0 のままとする。
2. **ガイドライン 3.0 の書き方は守る。** `issuer.name` や `validFrom` などへの割り当ても、`criteria.narrative` の文章も、そのまま残す。このルールを知らないウォレットでも、これまでどおり表示できる。
3. **11 記述子を構造化して 1 か所に併記する。** 置き場所は 3 章、形は 4 章で定める。
4. **正は構造化データとする。** `criteria.narrative` は構造化データから作る（6 章）。両者が食い違うバッジは、このルールに沿っていない。
5. **OB 3.0 の拡張の決まりに従う。** 足す項目は JSON-LD コンテキストと JSON Schema で定義して公開する（5 章）。

対象は、講座そのものを説明する記述子である。学習者ごとに変わる値（取得した単位数、受講した期間）は対象にしない。それらは OB 3.0 本体の `credentialSubject.creditsEarned`、`activityStartDate`、`activityEndDate` に入れる。

## 3. 置き場所

`credentialSubject.achievement.microCredentialDescriptors` に、1 つのオブジェクトとして入れる。

- 取り出す側は、この 1 か所を見ればよい。
- OB 3.0 の `Achievement` は、仕様上、項目を足してよいクラスである。
- 足す項目名が 1 つで済む。OB 3.0 のコンテキストは項目名の再定義を禁じているので、足す名前が少ないほど、将来の版と名前がぶつかる心配が小さい。

## 4. 項目

「テキスト」は、言語タグ（BCP 47）をキーにしたオブジェクトである。例: `{ "ja": "統計学の基礎知識", "en": "Basic statistics knowledge" }`。キーは書かれたとおりに扱う（小文字に直さない）。

| 記述子 | 項目名 | 区分 | 形 |
| --- | --- | --- | --- |
| 学修成果 | `learningOutcomes` | 必須 | 1 件以上の配列。要素は `description`（テキスト、必須）と `alignment`（スキル標準などへの対応、任意。OB 3.0 の `Alignment` と同じ形） |
| 授業言語 | `languages` | 選択 | 言語タグの配列。例: `["ja"]` |
| 授業の方法 | `participation` | 必須 | `mode`（必須。`onsite`、`online`、`hybrid` のどれか）、`timing`（任意。`synchronous`、`asynchronous`、`mixed` のどれか）、`description`（テキスト、任意） |
| 学習量（総学習時間） | `learnerEffort` | 必須 | `totalHours`（必須。10 以上の数値）、`contactHours`（授業時間。任意の 0 以上の数値）、`description`（テキスト、任意） |
| 評価の方法 | `assessments` | 必須 | 1 件以上の配列。要素は `method`（必須。9 種。確定の予定）と `description`（テキスト、任意） |
| 質保証 | `qualityAssurance` | 必須 | `internal`（必須。内部質保証の基準の `name` と、任意の `url`）、`external`（任意の配列。第三者による評価・認証の `name` と、任意の `url`） |
| レベル | `levels` | 選択 | 配列。要素は `framework`（枠組みの名前）、`value`（その枠組みでの値）、`url`（定義のある場所、任意） |
| 証明書 | `certification` | 選択 | テキスト |
| 単位／その他の認定 | `recognitions` | 必須 | 1 件以上の配列。要素は `kind`（必須。`credit`、`continuingEducation`、`other`、`none` のどれか）、`scheme`（単位やポイントの制度名、任意。`amount` を書くときは必須）、`amount`（0 より大きい数値、任意）、`description`（テキスト、任意） |
| （受講）前提条件 | `prerequisites` | 選択 | 配列。要素は `description`（テキスト、必須）と `url`（任意） |
| 積み上げ可能性 | `stackableInto` | 選択 | 配列。要素は積み上げ先の `name`（テキスト、必須）と `url`（任意） |

補足:

- オブジェクトには `type` を持たせ、`["MicroCredentialDescriptors"]` にする。`type` の配列には `MicroCredentialDescriptors` だけを 1 つ書ける（ほかの配列と同じく、同じ値は重ねられない）。ほかの値（`"Other"`、`"https://example.org/Other"`、`"Achievement"` など）は並べられない。コンテキストに定義の無い語は、署名の前処理（JSON-LD としての処理）で失敗するか、処理系によっては相対 IRI として扱われ、発行した側の意図と違う型になるためである。JSON Schema では `items` の `const`、`minItems: 1`、`uniqueItems` で同じ決まりを確かめる。
- 表に無い項目名は使えない。項目名の打ち間違いを検証で見つけるためである。
- `alignment`（学修成果の `alignment` と、バッジ本体の `achievement.alignment`）には、OB 3.0 の `Alignment` が定める `type`、`targetName`、`targetUrl`、`targetCode`、`targetDescription`、`targetFramework`、`targetType` だけを書ける。`type` は `["Alignment"]` にし（`Alignment` だけを 1 つ書ける。ほかの値は、構造化データの `type` と同じ理由で並べられない）、`targetName` と `targetUrl` は必須である。ほかの項目は OB 3.0 の JSON-LD コンテキストに定義が無く、署名の前処理（JSON-LD としての処理）で失敗するか、処理系によっては黙って捨てられて署名の対象から外れる。JSON Schema では `additionalProperties: false` で同じ決まりを確かめる。
- `alignment` の `targetType` は、OB 3.0 の `AlignmentTargetType` の値に限る。決まった値（`ceasn:Competency`、`ceterms:Credential`、`CFItem`、`CFRubric`、`CFRubricCriterion`、`CFRubricCriterionLevel`、`CTDL`。大文字小文字を区別する）か、`ext:` で始まる拡張の値（`ext:` の後に、ASCII の英数字、`.`、`-`、`_` を 1 文字以上続ける。例: `ext:Level`）を書く。OB 3.0 本体の JSON Schema は、バッジ本体の `achievement.alignment` の `targetType` を確かめるが、構造化データの中の `alignment` は見ないので、このルールで確かめる。OB 3.0 本体の JSON Schema の拡張の値の `pattern`（`(ext:)[a-z|A-Z|0-9|.|-|_]+`）は先頭に `^` が無く、`ext:` を含む値ならどれでも合う。このルールは値全体を確かめ、文字クラスに書かれた `|` は書き損じと読んで使えないことにしている。この決まりに合う値は、どれも OB 3.0 本体の JSON Schema でも通る。JSON Schema では `anyOf`（`enum` と `pattern`）で同じ決まりを確かめる。
- 選択の配列は、値が無ければ項目ごと省く。空の配列は使えない。
- 配列の順は、JSON-LD では意味を持たない。このルールのコンテキストは、配列を順序の無い集合（コンテナなし）として定義している（5 章）。表示の順は、6 章の文章（`criteria.narrative`）の順で、文章は署名の対象に入るので、署名した後で配列だけを並べ替えたバッジは、文章と一致しなくなり、`validateBadge()` で落ちる（8 章）。順序そのものに意味を持つ配列は無い（授業言語の順も、学修成果の順も、表示の順である）。
- どの配列にも、同じ内容の要素を重ねて書けない（`languages`、`type`、`learningOutcomes`、`assessments`、`qualityAssurance.external`、`levels`、`recognitions`、`prerequisites`、`stackableInto`、`alignment` の `type`）。要素の比べ方は、オブジェクトのキーの順を無視し、テキストの言語タグの大文字小文字を無視する（`{ "ja": "統計" }` と `{ "JA": "統計" }` は同じ）。集合として JSON-LD にすると、同じ文字列は RDF で 1 つに畳まれ（`["ja", "en", "ja"]` と `["ja", "en"]` は同じ RDF になる）、同じ内容のオブジェクトは見分けのつかない空白ノードになる。言語タグは JSON-LD の処理で小文字になるので、大文字小文字だけが違うテキストも同じ値になる。署名で区別できない書き方を残さないためである。中身の一部が同じ要素（説明が同じで `alignment` が違う学修成果、方法が同じで説明が違う評価など）は重ならないので、書ける。
- URL の項目（`alignment.targetUrl`、`qualityAssurance` の `url`、`levels[].url`、`prerequisites[].url`、`stackableInto[].url`）は、スキームが `http` か `https`（小文字）の URL に限る。`javascript:` や `data:` などは使えない。`criteria.narrative` は Markdown として表示されるので、押せるリンクになる URL を限り、6 章の `<URL>` の形で途中が切れないようにするためである。
- このルールの記述子ではないが、ほかのプロファイルの組織の識別子（`eu-microcredential` の `awardingBody[].id` と `qualityAssurance.body.id`、`completion-certificate` の `provider.id`）は、スキームが `http`、`https`、`did`、`urn`（小文字）のものに限る。`did:` は OB 3.0 の発行者で使われる DID（`did:<メソッド名>:…`、メソッド名は小文字の英数字）、`urn:` は法人番号などの URN（`urn:<名前空間>:…`）に使う。`javascript:` や `data:` などは使えない。
- URL の項目と組織の識別子は、RFC 3986 の URI の形で書く。使える文字は ASCII の英数字、`-._~!$&'()*+,;=:@/?#`、`[`、`]`、`%XX`（`XX` は 16 進数 2 桁）だけである。`#`（フラグメントの区切り）は 1 つだけ、`[` と `]` は IPv6 アドレスのホストを囲むときだけ使える。ASCII でない文字（日本語のドメイン名やパスなど）、空白、制御文字（U+0000〜U+001F、U+007F〜U+009F）、`<`、`>`、`\`、`"`、`{`、`}`、`|`、`^`、`` ` `` は、そのままでは使えないので、`%XX`（UTF-8 のバイトごと）で書く。日本語のドメイン名は `xn--` で始まる形（Punycode）で書く。`http://` と `https://` の後のホストは空にできない。ユーザー情報（`https://ユーザー@ホスト/`、`https://ユーザー:パスワード@ホスト/`）は書けない。`https://信頼できる名前@別のホスト/` のように、先頭の文字と違うホストに行くリンクを作れ、URL に書いたパスワードがバッジに残り続けるためである。WHATWG URL Standard も、ユーザー情報のある文字列を正しい URL の文字列としていない。`@` は、パス、クエリ、フラグメントの中では使える。JSON Schema の `format: "uri"` で落ちる値を、この決まりは通さない。
- そのうえで、URL の項目と組織の識別子は、WHATWG URL（`URL.canParse()`）で読める値に限る。たとえば、ポートが 65535 を超える URL は使えない。
- 値は書き換えずに確かめ、JSON Schema では `pattern` で同じ形を確かめる（WHATWG URL で読めるかは確かめない。5 章）。
- `learnerEffort.totalHours` の下限 10 は、フレームワーク 1.0 の条件（1 つのマイクロクレデンシャルの学習量は 10 時間以上）による。フレームワークの上限（学位課程 1 年分）は時間数で決まっていないので、検証しない。
- 数値の項目（`learnerEffort` の `totalHours` と `contactHours`、`recognitions[].amount`）は、0.25 の倍数（小数は `.25`、`.5`、`.75` だけ）で、100000 以下にする。100000 は、学位課程 4 年分（124 単位 × 45 時間 ≒ 5580 時間）より十分大きい、値の誤りを落とすための上限である。どちらも、6 章の文章で数値がどの言語でも同じ文字になるようにするための決まりである（指数表記や丸めの誤差が出ない）。0.1 の刻みにしないのは、0.1 が 2 進数で正確に表せず、JSON Schema の `multipleOf` の結果が検証ツールによって割れるためである。0.1 刻みのポイント（`1.2` CEU など）は `description` に書く。JSON Schema では `multipleOf` と `maximum` で同じ決まりを確かめる。
- このルールの記述子ではないが、ほかのプロファイルの数値の項目（`eu-microcredential` の `notionalWorkload` の `hours` と `ectsCredits`、`completion-certificate` の `totalHours`）にも、同じ決まり（0.25 の倍数、100000 以下）をかけ、0 より大きい値にする。値の誤り（単位の取り違えなど）を見つけるためである。JSON Schema では `multipleOf`、`maximum`、`exclusiveMinimum` で確かめる。
- `recognitions` はフレームワークで必須の記述子なので、単位もポイントも出ない講座は `kind: "none"` を 1 件だけ入れる。ほかの認定とは並べず、`scheme` と `amount` は書かない。
- `recognitions[].amount`（数値）を書くときは、`scheme`（制度名）も書く。6 章の文章では制度名と数値を並べて書く（`UCTS 2`）ので、制度名が無いと、何の数か（大学設置基準の単位か、UCTS か）が分からないためである。制度名だけで数値の無い認定は書ける。JSON Schema では `dependentRequired` で同じ決まりを確かめる。
- テキストの値（テキストの各言語の値、`alignment` の `targetName`、`targetCode`、`targetDescription`、`targetFramework`、`levels` の `framework` と `value`、`recognitions[].scheme`）は 1 行で書く。改行と制御文字（U+0000〜U+001F、U+007F〜U+009F。タブ、LF、CR を含む）、行区切り（U+2028）、段落区切り（U+2029）は使えない。値は `criteria.narrative` の 1 行に入るので、改行を許すと、見出しや空行を値の中に作れてしまい、6 章の書式が崩れるためである。
- テキストの値に、対になっていないサロゲート（U+D800〜U+DFFF のうち、上位と下位の組になっていないもの。JSON では `"\ud800"` のように書ける）は使えない。Unicode の文字ではなく UTF-8 で書けないので、署名や文章の照合（8 章）の結果が処理系によって変わるためである。U+10000 以上の文字（絵文字など）は、対になったサロゲートとして使える。
- テキストの値に、文字の向きを変える制御のうち、値の後ろの文字まで効くもの（埋め込みと上書きの U+202A〜U+202E、分離の U+2066〜U+2069）は使えない。値は `criteria.narrative` の 1 行の中で後ろに URL などが続くので、これを許すと、後ろの文字の並びを入れ替えて見せられる（末尾が `exe.jpg` に見える文字列など）。向きの印（U+200E、U+200F、U+061C）は、右から左に書く言語で要ることがあるので使える。
- テキストの値は、空白でも、表示すると何も見えない文字でもない文字を 1 つ以上含める。空白（全角の空白を含む）だけの値と、何も見えない文字だけの値は使えない。何も見えない文字は、ソフトハイフン（U+00AD）、結合書記素ジョイナー（U+034F）、向きの印（U+061C、U+200E、U+200F）、ハングルの埋め字（U+115F、U+1160、U+3164、U+FFA0）、点字の空白（U+2800）、クメール文字の母音記号（U+17B4、U+17B5）、モンゴル文字の異体字セレクタと母音区切り（U+180B〜U+180F）、幅の無い文字（U+200B〜U+200D、U+2060〜U+2064）、使われなくなった書式の制御（U+206A〜U+206F）、異体字セレクタ（U+FE00〜U+FE0F）、行間注釈の制御（U+FFF9〜U+FFFB）、Unicode が Default_Ignorable_Code_Point とする未割り当ての文字（U+2065、U+FFF0〜U+FFF8）とする。U+0000〜U+FFFF の Default_Ignorable_Code_Point の文字は、使えない向きの制御と、空白として扱う U+FEFF を除いて、すべてこの一覧に入る。これらは値の中では使える（絵文字の U+200D など）。U+FEFF は空白として扱う。U+10000 以上の何も見えない文字（タグ文字など）は、見える文字として数える。前後の空白は取り除かずに、書かれたとおりに扱う（`criteria.narrative` に入れるときの書き方は 6 章）。
- JSON Schema では、テキストの値の 4 つの決まりを `pattern`（`^[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufeff\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2060-\u2065\u206a-\u206f\u2800\u3164\ufe00-\ufe0f\uffa0\ufff0-\ufffb]*(?:[^\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufeff\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2060-\u2065\u206a-\u206f\u2800\u3164\ufe00-\ufe0f\uffa0\ufff0-\ufffb]|[\ud800-\udbff][\udc00-\udfff])(?:[^\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff]|[\ud800-\udbff][\udc00-\udfff])*(?![\s\S])`）で確かめる。`[` の後の空白から `\ufeff` までの並び（` \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufeff`）が空白（ECMAScript の正規表現の `\s` のうち、改行と制御文字でないもの。全角の空白と U+FEFF を含む）、`\u202a-\u202e\u2066-\u2069` が向きの制御、`\u00ad` から `\ufff0-\ufffb` までの並びが何も見えない文字、末尾の `(?![\s\S])` が値の終わりである（`$` を使わない理由は 5 章）。正規表現に `u` フラグを付ける検証ツールでも付けない検証ツールでも、同じ結果になる（`u` フラグがあると U+10000 以上の文字は 1 文字として、無いと上位と下位のサロゲートの組として合う）。先頭の空白と何も見えない文字、最初の見える文字、残り、の順に読む形にしているので、合わない値でも、判定は値の長さに比例する時間で終わる。「見える文字」をどこに当ててもよい書き方（`^[^…]*[^\s…][^…]*$`）は、後戻りが長さの 2 乗になり、長い値 1 つで検証を長く止められる。
- このルールの記述子ではないが、ほかのプロファイルの文字列の項目（`eu-microcredential` の `learner` の `name` と `identifier`、`level` の `framework` と `value`、`completion-certificate` の `certificateNumber` と `grade`）も、テキストの値として、上の 4 つの決まりをかける。空白だけ、何も見えない文字だけの証明書番号や氏名、向きを変える制御の入った値を通さないためである。JSON Schema では同じ `pattern` で確かめる。
- 言語タグは大文字小文字を区別しない（BCP 47）。テキストに、大文字小文字を無視して同じになるキー（`ja` と `JA` など）を並べてはいけない。同じ言語のどちらを表示するかが決まらないためである。
- `languages` には、同じ言語を重ねて書かない。大文字小文字を無視して比べる（`["ja", "JA"]` も重複）。
- `learnerEffort.contactHours`（授業時間）は、`totalHours`（総学習時間）以下にする。
- 上の 3 つのうち、このルールの JSON Schema で確かめるのは、`languages` に書かれたとおりに同じ値が重なること（`uniqueItems`）だけである。大文字小文字を無視した比較と、2 つの項目の値の比較は JSON Schema で書けないので、`validateMetadata()` と `validateBadge()` だけが確かめる。
- 配列の要素の重なり（上の「同じ内容の要素」）は、JSON Schema では `uniqueItems` で確かめる。`uniqueItems` はキーの順を無視して比べるが、言語タグの大文字小文字は区別するので、大文字小文字だけが違うテキストを持つ要素の重なりは、`validateMetadata()` と `validateBadge()` だけが確かめる。
- フレームワークは、質保証の記述子に「本フレームワークに準拠していること」を書くよう求めている。これはガイドライン 3.0 どおり `achievement.alignment` にフレームワークの名前と URL を入れることで示し、ここには重ねて持たない。

### 配列の件数と文字列の長さの上限

配列の件数、テキストの言語の数、文字列の長さには、次の上限がある。`validateMetadata()`、`validateBadge()`、配信する JSON Schema（`schema.json` とプロファイルの JSON Schema）は、どれも同じ上限で確かめる。

| 対象 | 上限 | JSON Schema |
| --- | --- | --- |
| 配列（構造化データのすべての配列と `alignment` の `type`、バッジ本体の `@context`、`type`、`credentialSchema`（配列で書くとき）、`credentialSubject.identifier`、`achievement.alignment`、ほかのプロファイルの配列） | 100 件 | `maxItems` |
| 授業言語（`languages`） | 10 件 | `maxItems` |
| テキストの言語の数（キーの数） | 10 | `maxProperties` |
| テキストの値（テキストの各言語の値、`alignment` の `targetName`、`targetCode`、`targetDescription`、`targetFramework`、`levels` の `framework` と `value`、`recognitions[].scheme`、ほかのプロファイルの文字列の項目）と、バッジ本体の発行機関の名前（`issuer.name`）、名称（`achievement.name`）、内容（`achievement.description`） | 10,000 文字 | `maxLength` |
| URL の項目と、ほかのプロファイルの組織の識別子 | 2,048 文字 | `maxLength` |
| 言語タグ（テキストのキーと `languages` の値） | 2,048 文字 | `maxLength`（テキストのキーは `propertyNames` の `maxLength`） |

- 上限が無いと、2 つのことが起きる。JSON Schema の `uniqueItems` は、要素がオブジェクトの配列では要素どうしを総当たりで比べるので、検証の時間が件数の 2 乗で増える（Ajv で、1 万件で約 4 秒、2 万件で約 18 秒）。また、テキストの値などの `pattern` は、とても長い値（V8 で約 800 万文字。言語タグは約 550 万文字）で例外（`RangeError: Maximum call stack size exceeded`）を投げる。上限があれば、どちらも起きない。
- 授業言語の件数は、テキストの言語の数と同じ 10 にしている。どちらも言語を並べるものだからである。
- 長さはコードポイントで数える。JSON Schema の `maxLength` と同じ数え方で、U+10000 以上の文字（絵文字など。UTF-16 では 2 単位）も 1 文字に数える。`validateMetadata()` と `validateBadge()` も同じ数え方をするので、上限の近くでも JSON Schema と結果が割れない（zod の `.max()` は UTF-16 の単位で数えるので使わない）。
- `validateMetadata()` と `validateBadge()` は、上限より長い値を、正規表現に掛ける前に長さで断る。とても長い値でも例外を投げず、`success: false` を返す。エラーの文に値は入れない。テキストの言語の数とキーの長さは、言語ごとの値を確かめる前に断る。
- 10,000 文字を超える内容（長い講座の説明など）は、`achievement.description` にも書けない。
- すべての配列とテキストの言語の数と文字列を上限いっぱいにしたバッジ（JSON で約 380 MB）でも、`validateBadge()` と、`schema.json` の検証（Ajv）は、例外を投げずに数秒以内に終わる。かかる時間は機械によって違う。手元（Apple Silicon、Node 26）ではそれぞれ約 0.6 秒と約 0.55 秒、GitHub Actions の CI（`ubuntu-latest`）ではそれぞれ約 1.1〜1.6 秒と約 0.5〜0.9 秒である。
- テスト（`tests/limits.test.ts`）は、それぞれを 3 回測った中央値が 3 秒未満であることを確かめ、実測を標準エラー出力に書く（CI のログで見られる）。3 秒は目安の時間ではなく、CI の機械の速さの揺れで落ちないよう、CI の実測に 2 倍ほどの余裕をとったしきい値である。

次の文字列には上限を付けない。どれも、このルールは正規表現を掛けないか、長くなりうる部分が 1 種類の文字の繰り返しだけの正規表現を掛け、`uniqueItems` も掛けないので、長い値でも、検証の時間は長さに比例するだけで、例外を投げない。どれかを数百万文字にしても、`validateBadge()` と `validateMetadata()` が例外を投げないことを確かめている（`tests/limits.test.ts`）。

| 項目 | 上限を付けない理由 |
| --- | --- |
| `issuer.id`、`credentialSubject.id`、`credentialSchema` の `id` と `type`、バッジ本体の `type` の値 | OB 3.0・VC から引き継いだ識別子と型で、このルールは空でないことだけを確かめる。DID（`did:jwk` など）は長くなりうるので、上限で正しい値を落とさないようにする |
| `criteria.narrative` | 構造化データから作る文章で、構造化データと一致することを確かめる。長さは構造化データの上限で決まる |
| `validFrom` | 日時の形で確かめる。長くなりうるのは秒の小数の桁だけである |
| `alignment` の `targetType` | 決まった値か、`ext:` の後に英数字と `.`、`-`、`_` を続けた値（OB 3.0 の `AlignmentTargetType`）で確かめる |
| ほかのプロファイルの日付と国コード | 形（`YYYY-MM-DD`、大文字 2 文字）で長さが決まる |

`@context` の値と `credentialSubject.identifier` の要素の中身、このルールが確かめずに通す OB 3.0 本体の項目（`image`、`evidence` など）は、確かめないので、上限も付けない。画像を `data:` の URL で入れた `image` も、そのまま通る。

### OB 3.0 本体の項目を使わない理由

OB 3.0 本体にも近い項目があるが、次の理由で、上の記述子の格納先にはしない。意味が合う場合に併記するのは構わない。

| 本体の項目 | 使わない理由 |
| --- | --- |
| `achievement.inLanguage` | 仕様上は「アチーブメントの言語」で、別言語版を示す `related` と組で使う。バッジの記述に使った言語を指すと読め、授業で使う言語とは限らない。値も 1 つしか持てない |
| `achievement.creditsAvailable` | 数値だけで、どの制度の単位か（大学設置基準、UCTS、ECTS など）を持てない |
| `achievement.alignment` | レベルを入れられるが、`targetUrl` が必須で、URL の無い枠組みを書けない。また、スキルへの対応やフレームワーク準拠の表明と同じ配列に混ざり、どれがレベルかを区別できない |
| `achievement.related` | 仕様上は別言語版や旧版を指すための項目で、積み上げ先を示すものではない |
| 1EdTech の Assessment 拡張 | 評価の種類が `Exam`、`Performance`、`Artifact` の 3 つしかなく、必須項目が多い。拡張自身が草案段階としている |

## 5. このルールに従っていることの示し方

OB 3.0 の仕様（付録 C.1）に従い、発行する側は次を入れる。

- `@context` に、このルールの JSON-LD コンテキストの URL を足す。
- `credentialSchema` に、このルールの JSON Schema の URL を足す。`type` は、OB 3.0 の仕様が定める `1EdTechJsonSchemaValidator2019` にする。
- `@context` に、OB 3.0 の拡張用コンテキスト `https://purl.imsglobal.org/spec/ob/v3p0/extensions.json` も足す。`1EdTechJsonSchemaValidator2019` という値はこのコンテキストで定義されていて、無いと署名の前処理（JSON-LD としての処理）で失敗する。

`@context` の 1 番目は VC 2.0（`https://www.w3.org/ns/credentials/v2`）、2 番目は OB 3.0 のコンテキスト（`https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json`）にする。2 番目に書ける URL はこの 1 つだけで、OB 3.0 の仕様が定める版である。ほかの版は、`validateBadge()` も `schema.json` も落とす。`context-3.0.1.json` は VC 2.0 のコンテキストと組むと、`description` の protected term を定義し直すことになり、JSON-LD の処理で失敗する。`context-3.0.0.json` と `context-3.0.4.json` 以降は配信されていない。

OB 3.0 の拡張用とこのルールのコンテキストは、3 番目以降のどこかに含める。2 つの順は問わず、間にほかのコンテキストがあってもよい。7 章の記載例は、VC 2.0、OB 3.0、OB 3.0 の拡張用、このルール、の順にしている。

受け取る側は、`@context` にこのルールの URL があるかどうかで、構造化データを読めるバッジかを判断できる。版は URL に含める。

### 公開するファイル

| ファイル | 役割 |
| --- | --- |
| `context.json` | JSON-LD コンテキスト。足す項目名は `microCredentialDescriptors` の 1 つだけで、その中の項目名は、この項目の中だけで効く定義にしている。配列はコンテナを付けず、順序の無い集合にしている（下記） |
| `schema.json` | バッジ全体に当てる JSON Schema（Draft 2019-09）。8 章で確かめることを、JSON Schema で書けるかぎり確かめる |
| `test-vectors.json` | 構造化データと、そこから作られる文章の組。TypeScript 以外で文章の生成を実装するときに、結果を突き合わせる。`descriptorsJson`（構造化データを JSON で書いたテキスト）がある例は、そのテキストを JSON として読んだものから文章を作る。`90.0` のような数値の書き方は、JSON に書き出すと残らないためである |

ビルドすると `dist/rule/microcredential/v1/` にできる。公開先の URL と同じ並びにしている。

コンテキストでは、配列の項目に `@container` を付けない（`@list` にしない）。`@list`（RDF のリスト）にすると、要素がオブジェクトの配列は、互いに見分けのつかない空白ノード（リストの節）の連なりになり、要素が 4 つ以上になると、JSON-LD の処理系の既定の上限のまま RDF の正規化（署名の前処理。RDFC-1.0）が止まる。jsonld.js（rdf-canonize の `maxWorkFactor: 1`）では「Maximum deep iterations exceeded」で失敗し、`eddsa-rdfc-2022` の署名も検証もできない。上限は処理系ごとの設定で、検証する側の設定は発行する側が決められないので、上限を上げることでは解決しない。集合にすると、要素は中身で見分けられるので、要素の数によらず既定の上限のまま正規化できる（8 章）。配列の順は署名の対象に入らないが、表示の順は署名される `criteria.narrative` が固定する（4 章）。

`schema.json` は、同じバッジに `validateBadge()` と同じ結果を返す。ただし、次の決まりは JSON Schema では確かめない。

- `criteria.narrative` が、構造化データから作った文章と一致すること。TypeScript 以外で実装するときは、`test-vectors.json` で文章の生成を突き合わせる。
- URL の項目と組織の識別子が、WHATWG URL（`URL.canParse()`）で読めること（4 章）。RFC 3986 の URI の形は `pattern` で確かめるので、`format: "uri"` を確かめる検証ツールでも、確かめない検証ツールでも、結果は同じになる。
- テキストのキーと `languages` の値を、大文字小文字を無視して比べた重複（4 章）。`languages` に書かれたとおりに同じ値が重なることは、`uniqueItems` で確かめる。
- 配列の要素の重なりのうち、テキストの言語タグの大文字小文字だけが違うもの（4 章）。ほかの重なり（キーの順だけが違うものを含む）は、`uniqueItems` で確かめる。
- `learnerEffort.contactHours` が `totalHours` 以下であること（4 章）。

プロファイルの JSON Schema（`dist/schemas/<id>.json`）も、同じ構造化データに `validateMetadata()` と同じ結果を返す。ただし、上の決まりのうち、そのプロファイルの項目にかかるもの（文章との一致を除く）と、次の決まりは JSON Schema では確かめない。

- `completion-certificate` の受講期間（`period`）で、`startDate` が `endDate` 以前であること。
- `completion-certificate` の修了日（`completedOn`）が、受講期間の開始日（`period.startDate`）以降であること。

これらの JSON Schema では確かめない決まりは、プロファイルの JSON Schema の、その決まりがかかる項目の `description` にも「JSON Schema では確かめない」として書いている（テキストのキーの重複はテキストの項目、URL の読み込みは URL の項目と組織の識別子、`languages` と `learnerEffort` と、配列の要素の重なりはその項目、受講期間は `period`、修了日は `completedOn`）。

公開するときの決まり:

- コンテキストと JSON Schema は、CORS の制限なしで公開する（OB 3.0 の仕様の要件）。
- OB 3.0 の仕様では、検証する側が `credentialSchema` の URL から JSON Schema を取得し、バッジが合っているかを確かめる。URL が開けないと検証に失敗する。
- 公開した版のファイルは書き換えない。項目や語彙を変えるときは、版を上げて別の URL にする。公開した版のファイルの固定と、新しい版を出す手順は [releasing.md](releasing.md) にある。

今の URL は、試すための置き場所（GitHub Pages の `draft/` の下）を指している。3 つのファイルは `https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/` の下で配信している。ここに置いたファイルは書き換えることがある。本番の URL は、会社が新しく取るドメインの下に置く。ドメインの名前は未定である。

### プロファイルの JSON Schema の置き場所

構造化データだけに当てるプロファイルの JSON Schema（パッケージの `dist/schemas/<id>.json`）も、上の 3 つのファイルと同じ公開先の下に置く。

- `$id` は `<公開先>/schemas/<プロファイルの id>/<プロファイルの版>.json` にする。`<公開先>` は `RULE_BASE_URL`（`src/rule.ts`）で、今は `https://h-e-technology.github.io/open-badge-metadata/draft` である。例: `https://h-e-technology.github.io/open-badge-metadata/draft/schemas/microcredential/0.1.0.json`
- `$id` の URL でファイルを開けるように、GitHub Pages にも同じ並びで置く（`scripts/build-site.ts`）。
- プロファイルの版を上げると、`$id` も別の URL になる。公開先が決まって `RULE_BASE_URL` を差し替えると、`$id` もそれに合わせて変わる。
- ルールの版を公開するとき、プロファイルの JSON Schema も公開した版のファイルとして固定する（`published/schemas/<id>/<版>.json`）。公開したプロファイルの版の JSON Schema は書き換えず、プロファイルの版を上げた後も、前の版の `$id` の URL で配信を続ける。固定の仕組みと、プロファイルの版とルールの版の対応は [releasing.md](releasing.md) にある。

### JSON Schema の読み込み方

TypeScript 以外で検証するときは、JSON Schema の検証ツールに次のように読み込む。

| ファイル | ドラフトの版 | Ajv（JavaScript）で読み込むクラス |
| --- | --- | --- |
| `schema.json` | Draft 2019-09 | `Ajv2019`（`ajv/dist/2019`） |
| プロファイルの JSON Schema（`dist/schemas/<id>.json`） | Draft 2020-12 | `Ajv2020`（`ajv/dist/2020`） |

- URL の項目に `format: "uri"` を書いている。Ajv の既定の設定（strict モード）は、知らない `format` があると例外を出すので、ajv-formats を足す（`format` を確かめない `validateFormats: false` でもよい）。URL の項目は `pattern` で RFC 3986 の URI の形を確かめているので、`format` を確かめても確かめなくても、結果は同じになる。
- `schema.json` の `@context` は、1 番目と 2 番目の値を `items`（配列で書く形）で確かめ、3 番目以降にもコンテキストを書けるようにしている。Ajv の strict モードは、3 番目以降を書ける `items` に `strictTuples` の警告を出す（Ajv は、`items` の値の数と `minItems` が同じで、`maxItems` も同じか `additionalItems: false` のときだけ警告を出さない）。警告は読み込みを止めず、検証の結果も変えない。警告を消すには、`strictTuples: false` を足す。
- プロファイルの JSON Schema は、ajv-formats を足した既定の設定で、例外も警告も無く読み込める。
- Ajv は、`allErrors` を付けない既定の設定で使う。既定の設定では、配列の件数や文字列の長さの上限（4 章）で落ちた値に、`uniqueItems` や `pattern` を当てない。`allErrors: true` にすると、上限を超えた値にもすべての決まりを当てるので、上限を大きく超えた配列では検証が長く掛かり（2 万件で 10 秒を超える）、とても長い文字列では `pattern` が例外を投げる。
- `pattern` は、JSON Schema の仕様が求めるとおり、ECMAScript（ECMA-262）の正規表現として読む。ただし、多くの検証ツールは自分の言語の正規表現をそのまま使うので、このルールの `pattern` は、ECMAScript の正規表現（`u` フラグを付けても付けなくても）と Python の `re`（Python の jsonschema が使う `re.search`）で同じ結果になる書き方にしている。テストで、配信するすべての `pattern` をこの 3 通りで当て、結果が同じになることを確かめている（`tests/pattern.test.ts`）。
- そのため、`pattern` に `$`、`\d`、`\s`、`\S`、`\w` を使わない。`$` は、Python では末尾の改行 1 つの前に、Java では末尾の行末（`\n`、`\r\n`、`\r`、U+0085、U+2028、U+2029）の前にも合い、末尾に改行のある値を通してしまうので、値の終わりは `(?![\s\S])`（後ろに文字が無い）で書く。`\d` と `\s` は、合う文字が言語によって違う（Python の `\d` は全角数字に合い、Python の `\s` には U+FEFF が入らない）ので、`[0-9]` と、文字を並べた形で書く。空白は、ECMAScript の `\s` の文字（タブ、LF、VT、FF、CR、空白、U+00A0、U+1680、U+2000〜U+200A、U+2028、U+2029、U+202F、U+205F、U+3000、U+FEFF）とする。発行日（`validFrom`）と日付の項目の `pattern` も、zod が出すもの（`\d` と `$` を使う）ではなく、この書き方にしている。
- Go の `regexp` は、`\uXXXX` の書き方と先読み（`(?!…)`）を読めないので、このルールの JSON Schema を読み込めない。テキストの値の `pattern` は対になっていないサロゲートの範囲（`\ud800-\udfff`）を使い、これは Go の文字列では書けないので、Go で読める書き方にはしない。Go で検証するときは、`pattern` を ECMAScript の正規表現で読む検証ツールを使う。Java の `Pattern` など、ほかの正規表現では確かめていない。

```ts
import { Ajv2019 } from "ajv/dist/2019.js";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const badgeAjv = new Ajv2019({ strictTuples: false });
addFormats.default(badgeAjv);
const validateBadgeJson = badgeAjv.compile(badgeSchema); // schema.json

const profileAjv = new Ajv2020();
addFormats.default(profileAjv);
const validateMetadataJson = profileAjv.compile(profileSchema); // dist/schemas/<id>.json
```

ajv-formats は CommonJS のパッケージで、関数そのものと、同じ関数を持つ `default` の両方を出している。ES モジュールから既定の import で読むと、TypeScript の `module: "NodeNext"` では、import した値はモジュール全体の型になり、`addFormats(badgeAjv)` は型の誤りになる。`addFormats.default(...)` と書くと、JavaScript、TypeScript の `NodeNext` と `Bundler` のどれでも、型検査を通って動く（`tests/build/packed.test.ts` が、この例を `pnpm pack` の包みを入れたプロジェクトで動かして確かめている）。

この読み込み方で、上の「公開するファイル」で挙げた、JSON Schema では確かめない決まりのほかは、`validateBadge()` と `validateMetadata()` と同じ結果になる。

## 6. `criteria.narrative` の作り方

構造化データから、ガイドライン 3.0 の記載例と同じ書式で作る。

- 記述子ごとに、見出しの行、本文の順に書く。記述子の間は空行で区切る。
- 見出しは `日本語名 (英語名):` とする。日本語名、英語名、並び順はガイドライン 3.0 の記載例に合わせる。
- 配列は、行頭にハイフンと空白を付けた箇条書きにする。
- 値の無い選択記述子は、見出しごと省く。

### 本文の言い回し

区分や数値を本文にするときの書き方は次のとおりで、この版（`v1`）の書き方である。変えるときは版を上げる。同じ構造化データからは、いつも同じ文章ができる。8 章の一致の検証は、この書き方を前提にする。

| 対象 | 書き方 | 例 |
| --- | --- | --- |
| テキスト | 日本語、英語、ほかの言語の順に並べ、2 つ目以降を括弧に入れる。値の記号はエスケープする（下記） | `統計学の基礎知識（Basic statistics knowledge）` |
| 学修成果 | 1 件ごとに箇条書きにする。スキル標準への対応があれば、Markdown のリンクで続ける | `- 統計手法を適用する [名前](<URL>)` |
| 授業言語 | 言語名を読点で並べる。日本語、英語、中国語、韓国語以外は、言語タグのまま書く（下記） | `日本語（Japanese）、英語（English）` |
| 授業の方法 | 区分を日本語と英語で書く。説明があれば次の行に書く | `オンライン、同期（Online, synchronous）` |
| 学習量 | 時間数を日本語と英語で書く。説明があれば次の行に書く | `90 時間、うち授業時間 30 時間（90 hours, including 30 contact hours）` |
| 評価の方法 | 1 件ごとに箇条書きにする。説明があればコロンで続ける | `- プロジェクト・成果物（Project）` |
| 質保証 | 内部、外部の順に箇条書きにする。URL があれば名前の後に書く | `- 内部質保証（Internal）: 質保証委員会による審査` |
| レベル | 「枠組み: 値」を箇条書きにする。URL があれば後に書く | `- 大学の課程: 学士` |
| 単位／その他の認定 | 種類、制度名と数値、説明の順に書く | `- 単位（Credit）: UCTS 2` |
| 前提条件、積み上げ可能性 | 1 件ごとに箇条書きにする。URL があれば後に書く | `- 統計学の基礎知識` |

言語タグの扱い:

- 言語タグの「言語の部分」は、最初の `-` より前の部分を小文字にしたものとする。例: `ja-JP` と `JA` は `ja`、`en-US` は `en`、`zh-Hant-TW` は `zh`。
- テキストを並べるときは、言語の部分が `ja` のもの、`en` のもの、ほかのもの、の順にする。同じ順位の中は、言語タグを書かれたとおりの文字列として、文字コードの順（大文字小文字を区別する）に並べる。例: `{ "en-US": "US", "en-GB": "UK", "ja-JP": "統計" }` は `統計（UK / US）`。
- `jav`（ジャワ語）や `enm`（中英語）は、言語の部分が `ja`、`en` と一致しないので、ほかの言語として扱う。
- 授業言語の名前も、言語の部分で引く。例: `ja-JP` は `日本語（Japanese）`、`zh-Hant` は `中国語（Chinese）`。言語の部分が日本語、英語、中国語、韓国語のどれでもない言語タグは、書かれたとおりに書く（`fr-CA` は `fr-CA`）。
- 授業言語に、言語の部分が同じ言語タグが 2 つ以上あるとき（`["ja", "ja-JP"]`、`["zh-Hans", "zh-Hant"]` など）は、同じ名前が並ばないよう、それぞれの名前の英語の後に言語タグを書かれたとおりに添える。例: `日本語（Japanese, ja）、日本語（Japanese, ja-JP）`。言語の部分が重ならない言語には添えない。並びは書かれたとおりである。検証では、言語タグ全体を大文字小文字を無視して比べた重複だけを落とす（4 章）ので、簡体字と繁体字（`zh-Hans` と `zh-Hant`）のように地域や文字が違うタグは並べられる。
- この書き方で作った文章の例は、照合用データ（`test-vectors.json`）の「地域付きの言語タグ」と「言語の部分が同じ授業言語」にある。

テキストの値と URL の書き方:

- `criteria.narrative` は Markdown として表示される。テキストの値（4 章。テキストの各言語の値、`targetName`、`framework`、`value`、`scheme`）は、文章に入れるときに、ASCII の記号すべての前に `\` を付ける（CommonMark のバックスラッシュエスケープ）。対象は `` !"#$%&'()*+,-./:;<=>?@[\]^_`{|}~ `` の 32 文字（U+0021〜U+002F、U+003A〜U+0040、U+005B〜U+0060、U+007B〜U+007E）である。値が見出し（`#`）、箇条書き（`-`、`+`、`1.`）、強調（`*`、`_`）、リンク（`[`、`]`）、HTML のタグや文字参照（`<`、`&`）などとして読まれない。例: `C++ <入門>` は `C\+\+ \<入門\>` と書く。下の空白の書き方と合わせて、テキストの値は書かれた文字のまま表示される。
- 値の先頭と末尾に続く空白（4 章の空白。U+0020、U+00A0、U+1680、U+2000〜U+200A、U+202F、U+205F、U+3000、U+FEFF）は、1 文字ずつ 10 進の文字参照（`&#` とコードポイントの 10 進と `;`）にする。例: U+0020 は `&#32;`、U+3000（全角の空白）は `&#12288;`、U+00A0 は `&#160;`。`    統計`（先頭に空白 4 つ）は `&#32;&#32;&#32;&#32;統計` と書く。Markdown では、箇条書きの記号の後に空白が 5 つ以上あると中身がコードブロックとして読まれ、段落の先頭と末尾の空白は表示で消えるためである（CommonMark の仕様で取り除くのは空白とタブだが、commonmark.js のように全角の空白なども取り除く処理系がある）。文字参照は、表示するときに元の空白に戻る。文字参照にするのは、値の始まりから最初の空白でない文字の前までと、最後の空白でない文字の後ろから値の終わりまでである。幅の無い文字（U+200B など）は 4 章の空白ではないので、空白、U+200B、空白、`統計` の順に並ぶ値では、先頭の空白だけを `&#32;` にし、U+200B の後ろの空白はそのまま書く。記号のエスケープは、文字参照にしないほかの部分に付ける。
- ほかの文字（英数字、値の中ほどの空白、ASCII でない文字）は、そのまま書く。全角の記号（`＃`、`（` など）もそのまま書く。
- テキストを並べるときの括弧や区切り（`（`、`）`、` / `）、見出し、箇条書きのハイフン、コロンなど、このルールが付ける文字にはエスケープを付けない。テキストを並べるときは、値ごとにエスケープしてから並べる。
- 区分の名前（`対面（Onsite）` など）と数値は、このルールが決めた文字なので、エスケープしない。授業言語の言語タグ（表に無い言語）も、英数字とハイフンだけなので、そのまま書く。
- 学修成果のリンクの文字（`targetName`）も、同じエスケープを付ける。例: `targetName` が `スキル標準 [第2版]` なら `[スキル標準 \[第2版\]](<https://example.org/skills/ds-1>)`。
- URL は `<URL>` の形で書く。名前の後ろに続ける URL（質保証、レベル、前提条件、積み上げ可能性）は Markdown の自動リンクで、エスケープは付けない。自動リンクの中では、バックスラッシュエスケープも文字参照も効かないためである。
- 学修成果のリンク先（`[名前](<URL>)` の `<URL>`）は自動リンクではなく、Markdown のリンクの宛先である。リンクの宛先では、文字参照（`&sol;`、`&#64;`、`&amp;` など）とバックスラッシュエスケープが効く。そのため、URL の `&` の前にだけ `\` を付ける（`&` を `\&` と書く）。例: `targetUrl` が `https://example.org/?a=1&amp;b=2` なら `[名前](<https://example.org/?a=1\&amp;b=2>)`。`\` を付けないと、`https://example.org/?a=1&b=2` へのリンクとして表示される。`https://trusted.example&#64;evil.example/` は `https://trusted.example@evil.example/`（ホストは `evil.example`）へのリンクに、`https://evil.example&sol;.skills.example.jp/` は `https://evil.example/.skills.example.jp/` へのリンクになり、構造化データの URL と別のホストを指す。URL に `\`、`<`、`>`、空白は無い（4 章）ので、ほかの文字には `\` を付けない。
- どちらの形でも、URL の中の `(`、`)`、`%XX`、IPv6 アドレスのホストを囲む `[`、`]` は、そのまま書く。URL に空白、`<`、`>` が無いことは、4 章の決まりで確かめている。表示されるリンク先は、構造化データの URL と同じになる（処理系によっては、IPv6 アドレスを囲む `[`、`]` を `%5B`、`%5D` に書き換えて出す）。
- このパッケージでは、エスケープを `escapeMarkdown()` にまとめている。
- この書き方で作った文章の例は、照合用データ（`test-vectors.json`）の「Markdown のエスケープが要る値」、「先頭と末尾に空白のある値」、「& を含む URL」にある。

数値（`learnerEffort` の `totalHours` と `contactHours`、`recognitions[].amount`）の書き方:

- 10 進で書く。指数表記（`1e+21` など）と桁区切り（`1,000` など）は使わない。4 章の値の範囲（0.25 の倍数、100000 以下）では、値はどの言語でも誤差なく 10 進で書ける。
- 小数部が 0 なら整数で書く。JSON で `90.0` や `9.0e1` と書かれた値も `90` と書く。
- 小数部は、末尾の 0 を付けない。JSON で `10.50` と書かれた値は `10.5` と書く。
- 数値を文字にする各言語の標準の書き方（JavaScript の `String()`、Dart の `toString()` など）は、結果が揃わない（Dart は `90.0` を `"90.0"` にする）。8 章の一致の検証のため、どの言語でもこの書き方で文字にする。
- この書き方で作った文章の例は、照合用データ（`test-vectors.json`）の「JSON での数値の書き方」にある。

区分の日本語名と英語名は、`src/narrative.ts` に表として持っている。

見出しと並び順:

1. 学修成果 (Learning Outcomes)
2. 授業言語 (Language)
3. 授業の方法 (Form of participation)
4. 学習量（総学習時間） (Learner effort)
5. 評価の方法 (Type of assessment)
6. 質保証 (Type of quality assurance)
7. レベル (Level)
8. 証明書 (Certification)
9. 単位/その他認定 (Credit/Other recognition)
10. (受講)前提条件 (Prerequisites needed to enroll)
11. 積み上げ可能性 (Stackability)

## 7. 記載例

ガイドライン 3.0 の記載例に、構造化データを足したもの。コンテキストと JSON Schema の URL は、試すための置き場所を指している。

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
    "https://purl.imsglobal.org/spec/ob/v3p0/extensions.json",
    "https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/context.json"
  ],
  "id": "http://example.com/credentials/3527",
  "type": ["VerifiableCredential", "OpenBadgeCredential"],
  "issuer": {
    "id": "https://example.com/issuers/876543",
    "type": ["Profile"],
    "name": "サンプル大学 / Sample University",
    "address": { "type": ["Address"], "addressCountry": "JP" }
  },
  "validFrom": "2025-04-01T00:00:00Z",
  "credentialSchema": [
    {
      "id": "https://purl.imsglobal.org/spec/ob/v3p0/schema/json/ob_v3p0_achievementcredential_schema.json",
      "type": "1EdTechJsonSchemaValidator2019"
    },
    {
      "id": "https://h-e-technology.github.io/open-badge-metadata/draft/microcredential/v1/schema.json",
      "type": "1EdTechJsonSchemaValidator2019"
    }
  ],
  "credentialSubject": {
    "id": "did:example:ebfeb1f712ebc6f1c276e12ec21",
    "type": ["AchievementSubject"],
    "achievement": {
      "id": "https://example.com/achievements/data-science-2025",
      "type": ["Achievement"],
      "name": "データサイエンス入門 / Introduction to Data Science",
      "description": "データ分析の基礎を学ぶ講座",
      "achievementType": "MicroCredential",
      "alignment": [
        {
          "type": ["Alignment"],
          "targetName": "Micro-credential Framework v1.0",
          "targetUrl": "https://micro-credential-jwg.org/wp-content/uploads/2024/04/MC_frameworkver1.0.pdf"
        }
      ],
      "criteria": {
        "narrative": "学修成果 (Learning Outcomes):\n- データサイエンスの基本概念を理解する\n- 統計手法を実世界の問題に適用する\n\n授業言語 (Language):\n日本語（Japanese）\n\n授業の方法 (Form of participation):\nオンライン、同期（Online, synchronous）\n\n学習量（総学習時間） (Learner effort):\n90 時間、うち授業時間 30 時間（90 hours, including 30 contact hours）\n\n評価の方法 (Type of assessment):\n- プロジェクト・成果物（Project）\n- 相互評価（Peer assessment）\n\n質保証 (Type of quality assurance):\n- 内部質保証（Internal）: 質保証委員会による審査\n\nレベル (Level):\n- 大学の課程: 学士\n\n単位/その他認定 (Credit/Other recognition):\n- 単位（Credit）: UCTS 2\n- 継続教育ポイント（Continuing education）: PDU 15\n\n(受講)前提条件 (Prerequisites needed to enroll):\n- 統計学の基礎知識"
      },
      "microCredentialDescriptors": {
        "type": ["MicroCredentialDescriptors"],
        "learningOutcomes": [
          { "description": { "ja": "データサイエンスの基本概念を理解する" } },
          { "description": { "ja": "統計手法を実世界の問題に適用する" } }
        ],
        "languages": ["ja"],
        "participation": { "mode": "online", "timing": "synchronous" },
        "learnerEffort": { "totalHours": 90, "contactHours": 30 },
        "assessments": [
          { "method": "project" },
          { "method": "peer-assessment" }
        ],
        "qualityAssurance": {
          "internal": { "name": { "ja": "質保証委員会による審査" } }
        },
        "levels": [{ "framework": "大学の課程", "value": "学士" }],
        "recognitions": [
          { "kind": "credit", "scheme": "UCTS", "amount": 2 },
          { "kind": "continuingEducation", "scheme": "PDU", "amount": 15 }
        ],
        "prerequisites": [{ "description": { "ja": "統計学の基礎知識" } }]
      }
    }
  }
}
```

## 8. 検証で確かめること

- 必須の記述子がそろっていて、4 章の形に合っている。
- `criteria.narrative` が、構造化データから 6 章の書式で作った文章と一致する。
- `achievementType` が `MicroCredential` で、`alignment` にフレームワークが入っている（ガイドライン 3.0 の求め）。
- ガイドライン 3.0 が必須とする OB 3.0 本体の項目（発行機関の名前、発行日、学習者を識別する情報、名称、内容）が入っている。発行日（`validFrom`）は、OB 3.0 本体の DateTimeZ のとおり、タイムゾーン付きの日時（`2025-04-01T00:00:00Z`、`2025-04-01T09:00:00+09:00` など）で書く。秒まで書き、`T` と `Z` は大文字、タイムゾーンは `Z` か `±hh:mm` で書く。うるう秒（`23:59:60`）は使えない。発行機関の名前（`issuer.name`）、名称（`achievement.name`）、内容（`achievement.description`）には、4 章のテキストの値と同じ決まりを、改行とタブを使えるようにしてかける。どれも、このルールを知らないウォレットでも、バッジの名前と発行元としていちばん目立つ場所に表示されるので、構造化データのテキストで落としている見え方の問題を、ここでも起こせないようにする。
  - 空白（4 章の空白）、改行とタブ、何も見えない文字（4 章の一覧）のどれでもない文字を 1 つ以上含める。空白、改行、何も見えない文字だけの値（`"\n"`、`"\u3000"`、`"\u200b"`、`"\u2800"`、`"\u3164"` など）は使えない。
  - 改行（LF、CR、U+2028、U+2029）とタブは使える。内容は複数行になりうるためである。
  - そのほかの制御文字（U+0000〜U+0008、U+000B、U+000C、U+000E〜U+001F、U+007F〜U+009F。NUL、VT、FF、U+0085 を含む）は使えない。
  - 文字の向きを変える制御のうち、値の後ろの文字まで効くもの（U+202A〜U+202E、U+2066〜U+2069）は使えない。`"\u202eFDP.exe"` は `exe.PDF` のように見える。向きの印（U+200E、U+200F、U+061C）は使える。
  - 対になっていないサロゲートは使えない。
  - 前後の空白と改行は取り除かずに、書かれたとおりに扱う。
- `@context` と `credentialSchema` が、5 章のとおりに入っている。`@context` は、1 番目と 2 番目を位置で、拡張用とこのルールのコンテキストを 3 番目以降に含まれているかで確かめる。
- 配列の件数、テキストの言語の数、文字列の長さが、4 章の上限を超えていない。

このパッケージの `validateBadge()` が、上の 6 つを確かめる。`schema.json` は、このうち文章との一致のほかを、JSON Schema で書けるかぎり確かめる（5 章）。署名と、OB 3.0 本体の項目の細かい形（上に書いたことのほか）は確かめない。`schema.json` は、発行日を `format: "date-time"` と、`format` を確かめない検証ツールのための `pattern` で確かめ、名前と内容を `pattern` で確かめる。名前と内容の `pattern` は、4 章のテキストの値の `pattern` と同じ形（先頭の空白と何も見えない文字、最初の見える文字、残り、の順に読む）で、改行とタブ（`\x09\x0a\x0d\u2028\u2029`）を使える文字と先頭の文字に足し、使えない制御文字を `\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f` にしたものである。合わない値でも、判定は値の長さに比例する時間で終わる。

確かめてあること:

- このルールのコンテキストは、VC 2.0 と OB 3.0 のコンテキストと合わせて、JSON-LD の処理系で展開と正規化（署名の前処理）ができる。定義の無い項目名は、処理系が失敗として扱う。OB 3.0 のコンテキスト（`context-3.0.3.json`）は、配信中のものの写し（`tests/vendor/`）を当てている（`tests/jsonld.test.ts`）。写しと配信中のものが同じかは、GitHub Actions で週に 1 回確かめている（`tests/vendor/README.md`）。
- 7 章の記載例と、照合用データの構造化データで組んだバッジは、OB 3.0 本体の JSON Schema と、このルールの JSON Schema の両方を通る。記載例は `examples/microcredential-badge.json` にあり、7 章の JSON と同じ内容である。OB 3.0 本体の JSON Schema は、1EdTech が公開しているものの写し（`tests/vendor/`）を、format の検証も含めて当てている（`tests/ob3-schema.test.ts`）。
- `schema.json` と `validateBadge()`、プロファイルの JSON Schema と `validateMetadata()` は、テストで使う書き換えの例のすべてで同じ結果になる（5 章で挙げた、JSON Schema では確かめない決まりを除く）。JSON Schema は、`format` を確かめない検証ツールと、ajv-formats で `format` も確かめる検証ツールの両方で当てている（`tests/json-schema.test.ts`）。また、`schema.json` は Ajv2019 + ajv-formats の既定の設定で例外を出さず（警告は `@context` の `strictTuples` だけ）、`strictTuples: false` を足すと警告も出さない。プロファイルの JSON Schema は、Ajv2020 + ajv-formats の既定の設定で例外も警告も出さない。
- 照合用データ（`test-vectors.json`）の構造化データは、どれも JSON-LD の処理系で展開できる。照合用データには、4 章のすべての項目（URL の項目と、`alignment` の 7 項目を含む）が入っている。
- 照合用データのすべての構造化データと、それぞれの配列を 1・2・3・4・8 件と上限の件数（4 章。100 件、`languages` は 10 件）にした構造化データ（評価の方法は語彙の 9 区分も）で組んだバッジは、jsonld.js の既定の設定のまま `eddsa-rdfc-2022` で署名して、署名を確かめられる（`tests/signed-arrays.test.ts`）。すべての配列を上限の件数にした構造化データでも、署名して確かめられる。署名した後で、配列の要素を 1 つ消す、足す、書き換えると、署名が通らない。配列だけを並べ替えると、署名は通るが、文章と一致しなくなり `validateBadge()` で落ちる。並べ替えた順に文章を作り直すと、署名が通らない。

## 参考

- [先行事例の調査](prior-art.md)
- [Guidelines for Issuing Micro-credentials Digitally 3.0](https://micro-credential-jwg.org/wp-content/uploads/2025/05/Guideline-for-issuing-micro-credentials-digitally-3.0-20250527.pdf)
- [マイクロクレデンシャルのフレームワーク 1.0](https://micro-credentials.jp/wp-content/uploads/2024/04/MC_frameworkver1.0.pdf)
- [Open Badges Specification 3.0](https://www.imsglobal.org/spec/ob/v3p0/)（付録 C: 拡張とプロファイル）
