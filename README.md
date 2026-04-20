# AI Customer Support System

Local Retrieval-Augmented Generation stack with:

- `frontend/`: Vite + React + Tailwind CSS chat UI
- `backend/`: FastAPI + LangChain + FAISS + Ollama backend

## Run

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Ollama

```bash
ollama pull llama3
ollama serve
```
