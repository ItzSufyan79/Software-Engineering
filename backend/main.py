from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import List

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from langchain.prompts import ChatPromptTemplate
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import UnstructuredFileLoader
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.llms import Ollama
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from pydantic import BaseModel


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
VECTORSTORE_DIR = DATA_DIR / "vectorstore"

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3")
EMBEDDING_MODEL = os.getenv(
    "EMBEDDING_MODEL",
    "sentence-transformers/all-MiniLM-L6-v2",
)


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    answer: str
    sources: List[str]


app = FastAPI(title="AI Customer Support System", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def ensure_directories() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    VECTORSTORE_DIR.mkdir(parents=True, exist_ok=True)


def get_embeddings() -> HuggingFaceEmbeddings:
    return HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def get_llm() -> Ollama:
    return Ollama(
        base_url=OLLAMA_BASE_URL,
        model=OLLAMA_MODEL,
        temperature=0.2,
    )


def load_vectorstore() -> FAISS | None:
    index_file = VECTORSTORE_DIR / "index.faiss"
    pkl_file = VECTORSTORE_DIR / "index.pkl"

    if not index_file.exists() or not pkl_file.exists():
        return None

    return FAISS.load_local(
        str(VECTORSTORE_DIR),
        get_embeddings(),
        allow_dangerous_deserialization=True,
    )


def save_vectorstore(documents: List[Document]) -> int:
    existing_store = load_vectorstore()
    if existing_store is None:
        store = FAISS.from_documents(documents, get_embeddings())
    else:
        existing_store.add_documents(documents)
        store = existing_store

    store.save_local(str(VECTORSTORE_DIR))
    return len(documents)


def chunk_documents(filename: str, documents: List[Document]) -> List[Document]:
    if not documents:
        raise HTTPException(status_code=400, detail="The uploaded file did not produce any readable content.")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=150,
        separators=["\n\n", "\n", " ", ""],
    )
    chunked_documents = splitter.split_documents(documents)

    processed_documents: List[Document] = []
    for index, document in enumerate(chunked_documents, start=1):
        content = document.page_content.strip()
        if not content:
            continue

        metadata = dict(document.metadata or {})
        metadata["source"] = filename
        metadata["chunk"] = index
        processed_documents.append(Document(page_content=content, metadata=metadata))

    if not processed_documents:
        raise HTTPException(status_code=400, detail="The uploaded file did not contain readable OCR text.")

    return processed_documents


def load_unstructured_documents(file_path: Path) -> List[Document]:
    loader = UnstructuredFileLoader(
        str(file_path),
        mode="elements",
        strategy="hi_res",
    )
    return loader.load()


@app.on_event("startup")
def on_startup() -> None:
    ensure_directories()


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model": OLLAMA_MODEL}


@app.post("/upload")
async def upload_document(files: List[UploadFile] = File(...)) -> dict:
    ensure_directories()

    if not files:
        raise HTTPException(status_code=400, detail="At least one file is required.")

    all_documents: List[Document] = []
    processed_files: List[str] = []
    temp_paths: List[Path] = []

    try:
        for file in files:
            if not file.filename:
                raise HTTPException(status_code=400, detail="Each uploaded file must have a filename.")

            suffix = Path(file.filename).suffix
            with tempfile.NamedTemporaryFile(
                delete=False,
                dir=UPLOAD_DIR,
                suffix=suffix,
            ) as temp_file:
                temp_path = Path(temp_file.name)
                temp_paths.append(temp_path)
                while chunk := await file.read(1024 * 1024):
                    temp_file.write(chunk)

            raw_documents = load_unstructured_documents(temp_path)
            documents = chunk_documents(file.filename, raw_documents)
            all_documents.extend(documents)
            processed_files.append(file.filename)

        chunk_count = save_vectorstore(all_documents)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to process uploaded files with OCR parsing: {exc}",
        ) from exc
    finally:
        for file in files:
            await file.close()
        for temp_path in temp_paths:
            if temp_path.exists():
                temp_path.unlink()

    return {
        "message": f"Successfully processed {len(processed_files)} document(s) with OCR.",
        "filenames": processed_files,
        "chunks_indexed": chunk_count,
        "files_processed": len(processed_files),
        "success": True,
    }


@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    question = request.message.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    prompt = ChatPromptTemplate.from_template(
        """
You are a friendly, casual AI assistant. Use the provided context to answer the question if it is relevant. If the context is empty or does not contain the answer, just chat normally and answer the user out of your own knowledge.

Context:
{context}

Question:
{question}
        """.strip()
    )

    vectorstore = load_vectorstore()
    docs: List[Document] = []
    context = ""

    if vectorstore is not None:
        docs = vectorstore.similarity_search(question, k=4)
        context = "\n\n".join(
            f"Source: {doc.metadata.get('source', 'unknown')} (chunk {doc.metadata.get('chunk', '?')})\n{doc.page_content}"
            for doc in docs
        )

    llm = get_llm()
    if vectorstore is None:
        answer = llm.invoke(
            prompt.format(context="", question=question)
        ).strip()
    else:
        answer = llm.invoke(
            prompt.format(context=context, question=question)
        ).strip()

    sources: List[str] = []
    for doc in docs:
        source_name = doc.metadata.get("source", "unknown")
        if source_name not in sources:
            sources.append(source_name)

    return ChatResponse(answer=answer, sources=sources)
