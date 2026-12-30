# Experiment 020 — Arabic comma-role corpus and annotation pilot

## Objective

Build a multi-label reference set for Arabic comma functions. Existing Datalog roles are hypotheses/features only; they are not gold labels. The target is to distinguish enumeration from clause-level punctuation while retaining overlapping functions such as apposition and parenthetical insertion.

## Corpus findings

### 1. AraSeg PA — sentence-boundary supervision

- Dataset: https://huggingface.co/datasets/MBZUAI/AraSEG
- License stated by the dataset card: CC BY-SA 4.0.
- 2,187 MSA documents, 30 sources, 8 genres, 48,250 paragraphs, 121,623 sentences, about 1.45M tokens.
- PA config retains punctuation and paragraph boundaries. Each token has a binary label indicating whether a sentence ends after it.
- 39% of sentence boundaries are word-based; punctuation is sparse/inconsistent and cannot be treated as a complete boundary signal.
- The gold segmentation reuses CAMeL Treebank and BAREC annotations, with manual split/merge correction. Dependent or incomplete clauses are not separate sentences.
- Train/dev/test are document-disjoint. Preserve the official split.

**Important:** AraSeg does not annotate comma functions such as enumeration, apposition, or parenthetical. Its boundary label is an auxiliary sentence-boundary target only.

Measured comma counts in the downloaded PA split:

| Split | Documents | Commas | Sentence boundary after comma | Rate |
|---|---:|---:|---:|---:|
| Train | 1,703 | 45,914 | 8,838 | 19.25% |
| Dev | 222 | 5,771 | 1,319 | 22.86% |
| Test | 262 | 6,131 | 1,195 | 19.49% |
| Total | 2,187 | 57,816 | 11,352 | 19.63% |

All comma tokens in the downloaded AraSeg PA splits are Western `,`; no Arabic `،` tokens occur.

### 2. Arabic Punctuation Dataset (APD), ABC subset — authentic Arabic comma contexts

- Dataset: https://huggingface.co/datasets/asas-ai/arabic_punctuation
- Original citation: Sane Yagi and Ashraf Elnagar, Arabic Punctuation Dataset, Mendeley Data (2024).
- License stated by the Hugging Face dataset card: CC BY 4.0.
- ABC is the manually annotated/verified punctuation gold standard: one chapter from each of 45 non-fiction books by 36 authors across 19 fields; 149K tokens and 13K sentences.
- CBT is translated from English and its punctuation mirrors English; it is not the preferred source for native Arabic punctuation.
- SSAC-UNPC consists of disconnected/shuffled sentences; useful for punctuation statistics, but it loses discourse context.

The public dataset viewer exposes ABC rows. We retrieved the first 9,400 rows: 7,459 belong to ABC and 1,941 to UNPC; 2,594 ABC rows contain an Arabic comma. A deterministic 180-event sample was selected across 15 row-index bands. The viewer does not preserve original file IDs in the row schema, so this is a supplementary annotation/training sample, not a document-disjoint evaluation set.

APD provides punctuation and sentence-structure evidence, not fine-grained comma-role labels.

### 3. BAREC-10M — large-scale syntactic feature resource

- Dataset: https://huggingface.co/datasets/CAMeL-Lab/BAREC-10M
- License stated by the dataset card: CC BY-SA 4.0.
- 20,535 documents, 10,077,169 words, 514,879 sentences.
- Includes document metadata, raw text, morphological/readability annotations, and syntax in CATiB and UD.
- The dataset card explicitly identifies sentence-level morphology and syntactic parsing as automatically generated; do not treat these parses as gold comma-role annotations.

Downloaded `Syntax_UD.zip` and `Metadata.xlsx`. The archive has 20,535 UD `.conllx` files. The ZIP contains UTF-8 Arabic filenames without the UTF-8 flag; the audit script re-decodes CP437 names as UTF-8 before joining to metadata.

Train-only structural scan:
- 18,063/18,063 metadata Train documents matched and parsed.
- 8,880,873 words in those documents.
- 366,285 comma tokens; zero Arabic `،` tokens (the corpus normalizes to Western commas).
- Comma dependency heads are predominantly nominal: NOUN 162,110; ADJ 83,004; PROPN 40,406; VERB 36,423; PRON 23,332.
- A strict immediate-neighbor heuristic was very sparse (10,617 enumeration, 39 apposition, 816 clause-separator candidates). A more useful span-crossing heuristic labels a comma when a relevant dependency arc crosses its token position. It produced weak candidates for clause coordination 178,706; subordinate clauses 44,417; enumeration 72,792; parenthetical 8,500; apposition 790. The same comma may receive multiple weak roles. These are automatically derived candidate counts, not accuracy figures or gold labels; the large counts in particular require manual precision checks.

An exact normalized-text overlap audit found 20 documents shared with AraSeg: 14 Train/Train, 5 Dev/Dev, 1 Test/Test. No cross-split exact overlap was found, and none of the 360 AraSeg annotation-seed documents matched the BAREC documents exactly. Continue to exclude exact overlaps if BAREC-derived weak labels are used in later evaluation.

## Annotation pilot prepared

Combined local pilot: **540 comma events**, with Datalog feature rows for all 540.

| Source | Samples | Comma glyph | Boundary label |
|---|---:|---|---|
| AraSeg train | 360 | Western comma | Gold sentence-boundary-after-comma bit |
| APD ABC | 180 | Arabic comma | Not supplied in the row-level viewer data |
| Total | 540 | 360 Western / 180 Arabic | Mixed; source field identifies availability |

AraSeg pilot sampling:
- 120 examples with a sentence boundary after the comma;
- 240 examples without a sentence boundary after the comma;
- 7 genres and 17 source collections represented;
- sampled from Train only; excluded ArabicMMLU, BTEC, Quran, and poetry sources from this initial prose-focused pilot.

APD pilot sampling:
- 180 Arabic-comma examples;
- sampled across 15 bands of the first 9,400 viewer rows, restricted to ABC;
- original file/document IDs are not available in the viewer row schema.

Datalog feature extraction:
- Up to eight tokens on each side of the target comma; full context is retained separately for human annotation.
- 540/540 events produced a feature row.
- AraSeg Datalog role activations: enumeration 146, clause_separator 192, apposition 62, parenthetical 102, other 93; 158 examples received multiple non-other roles.
- APD Datalog role activations: enumeration 65, clause_separator 96, apposition 27, parenthetical 34, other 50; 67 examples received multiple non-other roles.
- These are rule activations only. The softmax-normalized relative-support values are not calibrated probabilities and must not be used as gold labels.

## Multi-label annotation schema

Annotators may select more than one role when functions overlap.

- `ENUMERATION`: separates parallel items or coordinated constituents with a shared syntactic function.
- `CLAUSE_COORDINATION`: separates coordinated or juxtaposed clauses, each with its own predication.
- `SUBORDINATE_CLAUSE`: marks the boundary of a dependent clause relative to its governor.
- `ADVERBIAL_FRAME`: separates a fronted temporal, locative, causal, conditional, or similar frame.
- `APPOSITION`: separates a nominal constituent that renames, identifies, or explains another nominal.
- `PARENTHETICAL`: opens or closes an inserted parenthetical expression or clause.
- `DISCOURSE_MARKER`: separates an introductory/discourse expression from the host clause.
- `OTHER`: formatting, numeric, malformed, or another function outside this inventory.
- `UNCERTAIN`: context is insufficient or the function cannot be decided.

Do not infer a role solely from the current Datalog prediction. Use the full context. Keep AraSeg's sentence-boundary bit separate from manual comma-role labels.

## Annotation protocol

1. The blind workbook's Pilot 60 contains 30 AraSeg examples (10 boundary-positive, 20 boundary-negative) and 30 APD Arabic-comma examples. Two annotators label this sheet independently.
2. Compute per-label agreement (precision/recall/F1 and a suitable multi-label agreement measure); adjudicate disagreements and refine definitions.
3. If agreement is acceptable, annotate the Remaining 480 sheet. Expand to at least 800–1,000 examples with targeted sampling of rare roles.
4. Use document-disjoint splits. APD row IDs are not original document IDs, so APD examples must not form a held-out evaluation split until original file boundaries are recovered.
5. Train a multi-label linear/logistic baseline first, then compare a small tree-based ranker. Report per-role PR/F1, micro/macro F1, calibration, and performance by genre/source and comma glyph.
6. Keep AraSeg Dev/Test locked for the auxiliary sentence-boundary task. Do not use BAREC Dev/Test for weak-label training.
7. Do not ship a model trained only on this 540-item pilot.

## Local artifacts

Research data and generated annotation files are outside Git under:

`syntax-training/corpora/external/araseg/`

Key files:
- `comma-annotation-combined.jsonl`
- `comma-annotation-workbook.xlsx` (blind annotation)
- `comma-annotation-model-evidence.xlsx` (separate Datalog evidence)
- `comma-annotation-seed-with-features.jsonl` (AraSeg)
- `apd-arabic-comma-annotation-seed-with-features.jsonl` (APD)
- `barec-10m/comma-structure-summary.json`
- `barec-10m/araseg-barec-overlap.json`

The blind annotation workbook has full context, separate Yes/No columns for each manual role, confidence, and notes; it intentionally contains no Datalog predictions. Datalog hypotheses/features are in a separate `comma-annotation-model-evidence.xlsx` workbook for post-annotation comparison. The blind workbook includes Pilot 60, Remaining 480, and Guidelines sheets.

Do not commit redistributed source corpus files or the annotation workbook with source excerpts. Preserve attribution and license information with local copies.
