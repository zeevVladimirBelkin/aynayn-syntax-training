# AynAyn Syntax Training

Research tools for learning compact morphosyntactic ranking weights for the [AynAyn Lookup](https://github.com/zeevVladimirBelkin/aynayn-lookup) chart parser. The initial experiment targets Arabic; the separation of corpus adaptation, feature extraction and optimization is intended to support further languages.

## Design

The repository imports the existing JavaScript parser from a separate checkout rather than maintaining a second grammar. The research workflow now supports both reranking returned full trees and partial fragments and experimental learned scoring during chart pruning, without modifying the production parser. The initial optimizer is a deterministic pairwise linear ranker in JavaScript, with no dependencies or neural runtime. It uses dependency roles, POS, direction, distance, morphological agreement, case, and the original rank. Neither gold annotations nor raw lexical forms are used as input features.

## Run locally

Requirements: Node.js 22.15+, Git, curl, a separate compatible AynAyn checkout (by default ../web_extension). The parser's src/lex files must be clean; each cache records the Git revision. The initial reference revision of the development checkout is 54c6d8edd8b80d028043d5f9b4d5da0ec2db4f5d; a compatible public source snapshot may have a different commit ID.

```sh
npm test
npm run corpora -- padt-train padt-dev
npm run extract -- corpora/ar_padt-ud-train.conllu cache/train.json 300
npm run extract -- corpora/ar_padt-ud-dev.conllu cache/dev.json 200
npm run train -- cache/train.json cache/dev.json models/ranker.json
```

To score a frozen model on a separately extracted cache, use `npm run evaluate -- models/ranker.json cache/test.json`. Do not select model parameters from test results.

Omit the sample size for full-corpus extraction. For another checkout specify the extension path as the fourth extraction argument (use Infinity as the sample size for all sentences). The sampling is deterministic and distributed across the corpus. Development results select the epoch count; PADT-test and PUD-test must not be used for training or tuning. The reported labeled F1 uses orthographic surface tokens, excluding punctuation, root arcs and dependencies internal to a surface token. It is not standard UD LAS. The oracle here maximizes a combined link/case utility per fixed group, not necessarily corpus F1.

## Full-corpus listwise experiment

See [Experiment 002](docs/experiment-002.md) for the reproducible full-corpus workflow, model selection and held-out results. The V2 implementation supports compact sharded caches and a deterministic listwise learner. Its best dev model uses only input-derived structural features (no original-rank feature), improving labeled F1 on PADT-test and PUD-test. It remains a post-hoc research reranker, not a chart-pruning or production implementation.

## Learned chart pruning

See [Experiment 003](docs/experiment-003.md) for the in-memory research adapter and results on full development and test corpora. The hybrid grammar/learned score improves candidate selection within the existing chart limits, but latency is not yet suitable for production.

## Cached scoring and iterative training

See [Experiment 004](docs/experiment-004.md) for the optional cached scorer and retraining on candidates from the learned chart. CPU use fell on a dev sample, and retraining gave mixed results.

## Learning from chart-pruning decisions

See [Experiment 005](docs/experiment-005.md) for bounded collection of rejected and surviving subtrees, pairwise training with fixed grammar offsets, and mixed held-out results. All three corpus oracles improved, but PUD top-tree accuracy did not.

## Separate pruning and final ranking

See [Experiment 006](docs/experiment-006.md) for independent final-tree scoring and dedicated listwise training on the surviving candidate pools. The selected model improves labeled F1 and case accuracy on both previously used test splits relative to Experiment 005.

## Licenses and data

New code in this repository is MPL-2.0 (see LICENSE). The external AynAyn parser remains under its own license; no parser source is copied here.

* [UD Arabic-PADT r2.17](https://github.com/UniversalDependencies/UD_Arabic-PADT/tree/r2.17): Prague Arabic Dependency Treebank; [CC BY-NC-SA 3.0](https://github.com/UniversalDependencies/UD_Arabic-PADT/blob/r2.17/LICENSE.txt). Research use only pending any necessary additional permission.
* [UD Arabic-PUD r2.17](https://github.com/UniversalDependencies/UD_Arabic-PUD/tree/r2.17): [CC BY-SA 3.0](https://github.com/UniversalDependencies/UD_Arabic-PUD/blob/r2.17/LICENSE.txt).

The downloader verifies exact upstream Git blob hashes. Corpus files, feature caches, fitted models and experiment outputs are deliberately ignored by Git. Do not publish PADT-trained weights or integrate them into commercial production until applicable data/derived-artifact licensing has been resolved. MPL-2.0 covers this project's authored code, not external data or fitted artifacts.

The experimental ranking weights are not production-ready. Production integration needs performance optimization, validation of the shared feature schema, and separate tashkeel regression testing.
