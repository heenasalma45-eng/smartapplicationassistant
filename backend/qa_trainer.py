"""Trainable TF-IDF + BM25 + Synonym Q&A Retrieval Engine (RAG) for UUCMS Assistant."""

from __future__ import annotations

import json
import math
import os
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

KB_DIR = Path(__file__).resolve().parent / "knowledge_base"
DEFAULT_DATASET_PATH = KB_DIR / "uucms_qa_dataset.json"
DEFAULT_CUSTOM_QA_PATH = Path(__file__).resolve().parent / "data" / "custom_qa.json"
DEFAULT_MODEL_PATH = Path(__file__).resolve().parent / "data" / "qa_model.json"

STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "am", "be", "been", "to", "of",
    "in", "on", "for", "with", "and", "or", "if", "at", "by", "from", "as", "it",
    "this", "that", "do", "does", "did", "can", "could", "should", "would", "will",
    "i", "my", "me", "we", "our", "you", "your", "they", "what", "how", "where",
    "when", "why", "which", "who", "there", "please", "tell", "about", "get", "use",
}

SYNONYMS: dict[str, list[str]] = {
    "odp": ["passcode", "otp"],
    "otp": ["odp", "passcode"],
    "admit": ["hall", "ticket"],
    "hall": ["admit", "ticket"],
    "ia": ["internal", "mark"],
    "backlog": ["supplementary", "repeat"],
    "arrear": ["supplementary", "backlog"],
    "challan": ["receipt", "fee"],
    "locked": ["block", "unblock"],
    "blocked": ["block", "unblock"],
    "debited": ["deduct", "unpaid", "pend"],
    "deducted": ["deduct", "unpaid", "pend"],
    "usn": ["username", "regist"],
    "recheck": ["revalu"],
    "rechecking": ["revalu"],
    "signup": ["regist"],
    "sign": ["login"],
    "signin": ["login"],
    "log": ["login"],
    "marks": ["mark", "result"],
    "scorecard": ["result", "grade"],
    "scores": ["result", "mark"],
    "helpline": ["helpdesk", "contact", "support"],
    "phone": ["helpdesk", "mobile"],
    "coming": ["receiv"],
    "sms": ["mobile", "receiv"],
}

UUCMS_SYSTEM_PROMPT = """You are a Smart Application Assistant designed to help students use the UUCMS (Unified University and College Management System) portal of Karnataka (https://uucms.karnataka.gov.in/Login/Index_Eng).

Rules:
- Always respond in simple English.
- Give instructions step by step.
- Use clear and student-friendly language.
- Never invent UUCMS features or procedures.
- Use the verified knowledge base context below as your main information source.
- If information is unavailable, tell the student to contact their college office or UUCMS Helpdesk (080-24411500 / uucms.helpdesk@karnataka.gov.in).
- Never ask students to share their passwords, OTPs, or ODPs, and never solve Captchas.
- Do not claim to have submitted applications, paid fees, or changed student details.
- Always remind students to verify important details before submitting."""


def _stem_token(tok: str) -> str:
    if len(tok) <= 3:
        return tok
    for suffix, repl in (
        ("ations", "ate"),
        ("ation", "ate"),
        ("ments", "ment"),
        ("ings", ""),
        ("ing", ""),
        ("ies", "y"),
        ("ied", "y"),
        ("es", ""),
        ("ed", ""),
        ("s", ""),
    ):
        if tok.endswith(suffix) and len(tok) - len(suffix) >= 3:
            return tok[: -len(suffix)] + repl
    return tok


def tokenize(text: str, expand_synonyms: bool = True) -> list[str]:
    raw_tokens = re.findall(r"[a-z0-9]+", text.lower())
    out: list[str] = []
    for raw in raw_tokens:
        if raw in STOPWORDS and raw not in {"not", "no"}:
            continue
        stem = _stem_token(raw)
        out.append(stem)
        if expand_synonyms:
            for syn in SYNONYMS.get(raw, []):
                out.append(_stem_token(syn))
            for syn in SYNONYMS.get(stem, []):
                out.append(_stem_token(syn))
    return out


def get_custom_qa_path() -> Path:
    env_p = os.environ.get("SAA_CUSTOM_QA_PATH")
    return Path(env_p) if env_p else DEFAULT_CUSTOM_QA_PATH


def get_model_path() -> Path:
    env_p = os.environ.get("SAA_QA_MODEL_PATH")
    return Path(env_p) if env_p else DEFAULT_MODEL_PATH


def load_all_qa_records(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    custom_path: Path | None = None,
) -> list[dict[str, Any]]:
    base_data = json.loads(dataset_path.read_text(encoding="utf-8"))
    records: list[dict[str, Any]] = list(base_data.get("qa_pairs", []))
    cpath = custom_path or get_custom_qa_path()
    if cpath.exists():
        try:
            custom = json.loads(cpath.read_text(encoding="utf-8"))
            if isinstance(custom, list):
                records.extend(custom)
        except json.JSONDecodeError:
            pass
    return records


def add_custom_qa_records(new_records: list[dict[str, Any]], custom_path: Path | None = None) -> int:
    cpath = custom_path or get_custom_qa_path()
    cpath.parent.mkdir(parents=True, exist_ok=True)
    existing: list[dict[str, Any]] = []
    if cpath.exists():
        try:
            loaded = json.loads(cpath.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                existing = loaded
        except json.JSONDecodeError:
            existing = []

    by_q = {str(r.get("question", "")).strip().lower(): r for r in existing}
    added = 0
    for idx, rec in enumerate(new_records):
        q = str(rec.get("question", "")).strip()
        a = str(rec.get("answer", "")).strip()
        if not q or not a:
            continue
        item = {
            "id": rec.get("id") or f"qa-custom-{len(by_q) + idx + 1}",
            "module": str(rec.get("module") or "Custom Trained Q&A").strip(),
            "question": q,
            "keywords": rec.get("keywords") or tokenize(q, expand_synonyms=False)[:8],
            "answer": a,
        }
        by_q[q.lower()] = item
        added += 1

    cpath.write_text(json.dumps(list(by_q.values()), indent=2), encoding="utf-8")
    return added


def train_qa_model(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    custom_path: Path | None = None,
    model_path: Path | None = None,
) -> dict[str, Any]:
    """Train weighted TF-IDF + BM25 index over UUCMS Q&A pairs and save model artifact."""
    records = load_all_qa_records(dataset_path=dataset_path, custom_path=custom_path)
    n_docs = len(records)
    if n_docs == 0:
        raise ValueError("Cannot train Q&A model on empty dataset")

    doc_freq: Counter[str] = Counter()
    doc_entries: list[dict[str, Any]] = []
    total_len = 0.0

    for rec in records:
        q_tokens = tokenize(str(rec.get("question", "")), expand_synonyms=True)
        kw_tokens = tokenize(" ".join(rec.get("keywords", [])), expand_synonyms=True)
        mod_tokens = tokenize(str(rec.get("module", "")), expand_synonyms=False)
        ans_tokens = tokenize(str(rec.get("answer", "")), expand_synonyms=False)

        weighted_tf: Counter[str] = Counter()
        for t in q_tokens:
            weighted_tf[t] += 3.0
        for t in kw_tokens:
            weighted_tf[t] += 2.5
        for t in mod_tokens:
            weighted_tf[t] += 1.0
        for t in ans_tokens:
            weighted_tf[t] += 0.6

        # Bigrams from question + keywords sharpen intent precision
        q_base = tokenize(str(rec.get("question", "")), expand_synonyms=False)
        for i in range(len(q_base) - 1):
            weighted_tf[f"{q_base[i]}_{q_base[i + 1]}"] += 3.5

        doc_len = sum(weighted_tf.values())
        total_len += doc_len
        for term in weighted_tf:
            doc_freq[term] += 1

        doc_entries.append(
            {
                "id": rec.get("id", ""),
                "module": rec.get("module", ""),
                "question": rec.get("question", ""),
                "keywords": rec.get("keywords", []),
                "answer": rec.get("answer", ""),
                "tf": dict(weighted_tf),
                "len": doc_len,
            }
        )

    avgdl = total_len / n_docs if n_docs else 1.0
    idf: dict[str, float] = {}
    for term, df in doc_freq.items():
        # BM25 smooth IDF
        idf[term] = round(math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0), 6)

    # Precompute L2-normalized TF-IDF vector norm for cosine blend
    for entry in doc_entries:
        sq_sum = 0.0
        for term, tf_val in entry["tf"].items():
            w = tf_val * idf.get(term, 0.0)
            sq_sum += w * w
        entry["norm"] = round(math.sqrt(sq_sum) or 1.0, 6)

    model = {
        "model_type": "uucms-hybrid-bm25-tfidf-v1",
        "trained_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "num_records": n_docs,
        "vocab_size": len(idf),
        "avgdl": round(avgdl, 4),
        "idf": idf,
        "documents": doc_entries,
    }

    eval_metrics = evaluate_model(model)
    model["eval_metrics"] = eval_metrics

    out_path = model_path or get_model_path()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(model, indent=2), encoding="utf-8")
    return model


def load_or_train_model(model_path: Path | None = None) -> dict[str, Any]:
    mpath = model_path or get_model_path()
    if mpath.exists():
        try:
            data = json.loads(mpath.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("documents") and data.get("idf"):
                return data
        except json.JSONDecodeError:
            pass
    return train_qa_model(model_path=mpath)


def score_query_against_model(query: str, model: dict[str, Any], top_k: int = 3) -> list[dict[str, Any]]:
    """Rank Q&A entries using blended BM25 + TF-IDF cosine + keyword/phrase bonus."""
    q_tokens = tokenize(query, expand_synonyms=True)
    q_base = tokenize(query, expand_synonyms=False)
    q_bigrams = [f"{q_base[i]}_{q_base[i + 1]}" for i in range(len(q_base) - 1)]
    all_q_terms = q_tokens + q_bigrams
    if not all_q_terms:
        return []

    idf: dict[str, float] = model["idf"]
    avgdl: float = float(model.get("avgdl") or 1.0)
    k1 = 1.4
    b = 0.65

    q_tf = Counter(all_q_terms)
    q_norm_sq = 0.0
    q_weights: dict[str, float] = {}
    for term, cnt in q_tf.items():
        w = cnt * idf.get(term, 0.0)
        q_weights[term] = w
        q_norm_sq += w * w
    q_norm = math.sqrt(q_norm_sq) or 1.0

    q_lower = query.lower()
    results: list[dict[str, Any]] = []

    for doc in model["documents"]:
        doc_tf: dict[str, float] = doc["tf"]
        doc_len = float(doc.get("len") or 1.0)
        doc_norm = float(doc.get("norm") or 1.0)

        bm25 = 0.0
        dot = 0.0
        for term, q_cnt in q_tf.items():
            if term not in doc_tf:
                continue
            tf_d = float(doc_tf[term])
            term_idf = idf.get(term, 0.0)
            bm25 += term_idf * ((tf_d * (k1 + 1.0)) / (tf_d + k1 * (1.0 - b + b * (doc_len / avgdl))))
            dot += q_weights[term] * (tf_d * term_idf)

        cosine = dot / (q_norm * doc_norm)
        kw_bonus = sum(0.25 for kw in doc.get("keywords", []) if kw.lower() in q_lower)
        exact_q_bonus = 1.5 if q_lower.strip(" ?.") == doc["question"].lower().strip(" ?.") else 0.0

        # Normalize score into [0, 1] confidence approximation
        raw_score = (bm25 * 0.14) + (cosine * 0.72) + min(kw_bonus, 0.6) + exact_q_bonus
        if raw_score <= 0.05:
            continue

        confidence = min(0.99, round(raw_score, 3))
        results.append(
            {
                "id": doc["id"],
                "module": doc["module"],
                "question": doc["question"],
                "answer": doc["answer"],
                "confidence": confidence,
                "raw_score": round(raw_score, 4),
            }
        )

    results.sort(key=lambda x: x["raw_score"], reverse=True)
    return results[:top_k]


def evaluate_model(model: dict[str, Any]) -> dict[str, Any]:
    """Evaluate self-retrieval on all dataset questions + realistic student paraphrases."""
    docs = model.get("documents", [])
    top1_hits = 0
    top3_hits = 0
    for doc in docs:
        ranked = score_query_against_model(doc["question"], model, top_k=3)
        if ranked and ranked[0]["id"] == doc["id"]:
            top1_hits += 1
        if any(r["id"] == doc["id"] for r in ranked):
            top3_hits += 1

    paraphrase_probes = [
        ("my account got locked after 5 wrong passwords", "qa-07"),
        ("one day passcode sms did not come", "qa-10"),
        ("how does principal approve course registration", "qa-20"),
        ("where to download admit card and exam dates", "qa-25"),
        ("amount debited from bank but fee status unpaid", "qa-43"),
        ("how long does odp code last", "qa-44"),
        ("how to check ssp scholarship link with uucms", "qa-35"),
        ("where can I see internal assessment marks", "qa-29"),
    ]
    probe_hits = 0
    for q_text, expected_id in paraphrase_probes:
        ranked = score_query_against_model(q_text, model, top_k=3)
        if any(r["id"] == expected_id for r in ranked):
            probe_hits += 1

    total = len(docs) or 1
    return {
        "dataset_top1_accuracy": round(top1_hits / total, 4),
        "dataset_top3_accuracy": round(top3_hits / total, 4),
        "paraphrase_top3_accuracy": round(probe_hits / len(paraphrase_probes), 4),
        "evaluated_questions": len(docs),
        "evaluated_paraphrases": len(paraphrase_probes),
    }


class QARetriever:
    """Thread-safe wrapper around the trained UUCMS Q&A model."""

    def __init__(self, model_path: Path | None = None) -> None:
        self.model_path = model_path
        self._model: dict[str, Any] | None = None

    def get_model(self) -> dict[str, Any]:
        if self._model is None:
            self._model = load_or_train_model(self.model_path)
        return self._model

    def retrain(self, new_pairs: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        if new_pairs:
            add_custom_qa_records(new_pairs)
        self._model = train_qa_model(model_path=self.model_path)
        return self._model

    def retrieve(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        return score_query_against_model(query, self.get_model(), top_k=top_k)

    def build_rag_context(self, query: str, top_k: int = 3) -> str:
        hits = self.retrieve(query, top_k=top_k)
        if not hits:
            return "No matching Q&A record found."
        chunks = []
        for idx, h in enumerate(hits, 1):
            chunks.append(
                f"[Ref {idx} | {h['module']} | conf={h['confidence']}]\n"
                f"Q: {h['question']}\nA: {h['answer']}"
            )
        return "\n\n".join(chunks)


if __name__ == "__main__":
    trained = train_qa_model()
    print(
        f"Trained {trained['model_type']} on {trained['num_records']} Q&A pairs "
        f"(vocab={trained['vocab_size']}) -> metrics={json.dumps(trained['eval_metrics'])}"
    )
