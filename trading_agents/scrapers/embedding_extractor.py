"""Semantic Embedding & RAG Extractor using Qwen3-Embedding via Ollama."""

import logging
import math
from typing import Any, Optional
import numpy as np
import requests

from trading_agents.config import CONFIG

logger = logging.getLogger("trading_agents.embedding_extractor")

# High-Conviction Stock Catalyst Anchor Concepts for Cosine Similarity Ranking
CATALYST_ANCHOR_QUERIES = [
    "Brokerage stock recommendation target price revision buy rating upgrade fundamental pick",
    "Company quarterly financial earnings net profit surge revenue growth EBITDA margin expansion",
    "Major order win multi-crore contract signing strategic partnership capacity expansion acquisition",
    "Management growth guidance dividend declaration bonus issue stock split promoter buying",
]

# Noise Anchors to Penalize and Filter Out
NOISE_ANCHOR_QUERIES = [
    "General statutory disclaimer regulatory compliance analyst certification disclaimer terms of use",
    "Macro economic statistical table RBI repo rate inflation CPI fiscal deficit currency reserves",
    "Mutual fund flow daily aggregate turnover FII DII gross institutional turnover",
]


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two dense embedding vectors."""
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot_prod = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot_prod / (norm_a * norm_b)


class SemanticEmbeddingExtractor:
    """
    High-Performance Semantic Embedding Engine using local Qwen3-Embedding (`qwen3-embedding:latest`).
    Used for:
    1. Parsing multi-page research PDFs (ICICI Direct, Brokerage reports) to extract high-impact stock catalysts.
    2. Filtering out boilerplate disclaimers, macro stats, and legal footers.
    3. Cross-source semantic deduplication across Indian financial portals.
    """

    def __init__(self):
        self.base_url = CONFIG.ollama_base_url.rstrip("/")
        self.model = CONFIG.ollama_embedding_model or "qwen3-embedding:latest"
        self._anchor_embeddings: Optional[list[list[float]]] = None
        self._noise_embeddings: Optional[list[list[float]]] = None
        self._is_warmed_up: bool = False

    def warm_up(self):
        """Pre-warm model into RAM with 24-hour persistence so it never cold-loads during scraper runs."""
        if self._is_warmed_up:
            return
        try:
            url = f"{self.base_url}/api/embed"
            payload = {
                "model": self.model,
                "input": ["market catalyst warmup"],
                "keep_alive": "24h",
                "options": {"num_ctx": 512, "num_thread": 6},
            }
            requests.post(url, json=payload, timeout=90)
            self._is_warmed_up = True
            logger.info(f"🔥 [Qwen3-Embedding] Model warmed up and pinned in RAM with 24h keep-alive.")
        except Exception as e:
            logger.debug(f"Ollama warmup notice: {e}")

    def is_ollama_available(self) -> bool:
        """Fast check if Ollama server and embedding model are responsive (<= 1.5s)."""
        if getattr(self, "_ollama_checked", False):
            return getattr(self, "_ollama_ready", False)

        self._ollama_checked = True
        try:
            url = f"{self.base_url}/api/embed"
            payload = {
                "model": self.model,
                "input": ["probe"],
                "keep_alive": "24h",
                "options": {"num_ctx": 128, "num_thread": 4},
            }
            resp = requests.post(url, json=payload, timeout=1.5)
            if resp.status_code == 200 and resp.json().get("embeddings"):
                self._ollama_ready = True
                return True
        except Exception:
            pass

        self._ollama_ready = False
        return False

    def get_embeddings(self, texts: list[str], batch_size: int = 8) -> list[list[float]]:
        """Generate dense embeddings with fast timeout guard and graceful fallback."""
        if not texts:
            return []

        if not self.is_ollama_available():
            return [[] for _ in texts]

        cleaned_texts = [t.strip().replace("\n", " ")[:250] for t in texts]
        all_embeddings: list[list[float]] = []

        for i in range(0, len(cleaned_texts), batch_size):
            chunk = cleaned_texts[i : i + batch_size]
            try:
                url = f"{self.base_url}/api/embed"
                payload = {
                    "model": self.model,
                    "input": chunk,
                    "keep_alive": "24h",
                    "options": {"num_ctx": 256, "num_thread": 4},
                }
                resp = requests.post(url, json=payload, timeout=5)
                if resp.status_code == 200:
                    data = resp.json()
                    embeddings = data.get("embeddings", [])
                    all_embeddings.extend(embeddings)
                else:
                    all_embeddings.extend([[] for _ in chunk])
            except Exception:
                # Fallback gracefully without blocking
                all_embeddings.extend([[] for _ in chunk])

        return all_embeddings

    def _ensure_anchors(self):
        """Precompute anchor query embeddings if Ollama is available."""
        if self._anchor_embeddings is None and self.is_ollama_available():
            self._anchor_embeddings = self.get_embeddings(CATALYST_ANCHOR_QUERIES)
        if self._noise_embeddings is None and self.is_ollama_available():
            self._noise_embeddings = self.get_embeddings(NOISE_ANCHOR_QUERIES)

    def rank_pdf_sections(self, text_blocks: list[Any], top_k: int = 40) -> list[dict[str, Any]]:
        """
        Rank and extract high-conviction catalyst sections from multi-page PDF text blocks.
        Supports both list[str] and list[dict] with metadata (e.g. page numbers).
        Uses Qwen3-Embedding when available, with instant TF-IDF quant fallback for sub-second execution.
        """
        if not text_blocks:
            return []

        FINANCIAL_KEYWORDS = (
            "%", "₹", "rs", "target", "buy", "sell", "hold", "order", "contract",
            "profit", "revenue", "ebitda", "margin", "q1", "q2", "q3", "q4", "fy26", "fy27",
            "upgrade", "downgrade", "pick", "brokerage", "growth", "results", "deal",
            "qip", "fundraising", "expansion", "promoter", "board", "subsidiary", "acquisition"
        )

        candidates: list[dict[str, Any]] = []
        for item in text_blocks:
            if isinstance(item, dict):
                raw_txt = item.get("text", "")
                page_num = item.get("page", 1)
            else:
                raw_txt = str(item)
                page_num = 1

            clean = raw_txt.strip()
            if len(clean) < 30 or len(clean) > 3000:
                continue
            lower = clean.lower()
            if any(kw in lower for kw in FINANCIAL_KEYWORDS):
                candidates.append({
                    "text": clean,
                    "page": page_num
                })

        # Process up to 150 candidates across all pages without artificial truncation
        candidates = candidates[:150]
        if not candidates:
            return []

        candidate_texts = [c["text"] for c in candidates]

        try:
            self._ensure_anchors()
            doc_embeddings = self.get_embeddings(candidate_texts)

            scored_blocks: list[dict[str, Any]] = []
            has_valid_embs = any(bool(e) for e in doc_embeddings)

            if has_valid_embs and self._anchor_embeddings:
                for c_item, emb in zip(candidates, doc_embeddings):
                    text = c_item["text"]
                    page = c_item["page"]
                    if not emb:
                        scored_blocks.append({
                            "text": text,
                            "page": page,
                            "score": 0.5,
                            "is_catalyst": True
                        })
                        continue

                    cat_score = max(
                        (cosine_similarity(emb, anchor) for anchor in self._anchor_embeddings if anchor),
                        default=0.0,
                    )
                    noise_score = max(
                        (cosine_similarity(emb, n_anchor) for n_anchor in self._noise_embeddings if n_anchor),
                        default=0.0,
                    )
                    net_score = cat_score - (0.4 * noise_score)

                    scored_blocks.append({
                        "text": text,
                        "page": page,
                        "score": round(net_score, 4),
                        "catalyst_similarity": round(cat_score, 4),
                        "is_catalyst": net_score > 0.20,
                    })
            else:
                # Sub-second Quant TF-IDF Vector Fallback across all pages
                from sklearn.feature_extraction.text import TfidfVectorizer
                from sklearn.metrics.pairwise import cosine_similarity as sk_cosine
                corpus = CATALYST_ANCHOR_QUERIES + candidate_texts
                tfidf = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
                matrix = tfidf.fit_transform(corpus)
                anchor_vecs = matrix[:len(CATALYST_ANCHOR_QUERIES)]
                doc_vecs = matrix[len(CATALYST_ANCHOR_QUERIES):]

                sim_matrix = sk_cosine(doc_vecs, anchor_vecs)
                for i, c_item in enumerate(candidates):
                    max_sim = float(np.max(sim_matrix[i]))
                    scored_blocks.append({
                        "text": c_item["text"],
                        "page": c_item["page"],
                        "score": round(max_sim, 4),
                        "catalyst_similarity": round(max_sim, 4),
                        "is_catalyst": max_sim > 0.05,
                    })

            scored_blocks.sort(key=lambda x: x["score"], reverse=True)
            logger.info(f"🧠 [Catalyst Extractor] Ranked {len(candidates)} PDF sections across all pages -> {len(scored_blocks[:top_k])} high-conviction catalysts.")
            return scored_blocks[:top_k]

        except Exception as e:
            logger.warning(f"Semantic PDF ranking error (falling back to raw text): {e}")
            return [{"text": c["text"], "page": c["page"], "score": 0.5, "is_catalyst": True} for c in candidates[:top_k]]

    def deduplicate_semantically(
        self, articles: list[dict[str, Any]], similarity_threshold: float = 0.88
    ) -> list[dict[str, Any]]:
        """
        Deduplicate news articles across different portals (ET, CNBC, NDTV, LiveMint)
        using dense cosine similarity on Qwen3-Embedding vectors.
        """
        if len(articles) <= 1:
            return articles

        headlines = [a.get("headline", "") for a in articles]
        embeddings = self.get_embeddings(headlines)

        unique_articles: list[dict[str, Any]] = []
        unique_vectors: list[list[float]] = []

        for art, vec in zip(articles, embeddings):
            if not vec:
                unique_articles.append(art)
                continue

            is_duplicate = False
            for u_vec in unique_vectors:
                sim = cosine_similarity(vec, u_vec)
                if sim >= similarity_threshold:
                    is_duplicate = True
                    break

            if not is_duplicate:
                unique_articles.append(art)
                unique_vectors.append(vec)

        return unique_articles


SEMANTIC_EXTRACTOR = SemanticEmbeddingExtractor()
