import { Bot, FileUp, LoaderCircle, SendHorizontal, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const initialMessages = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "Upload scanned PDFs, images, or other support documents, then ask a question grounded in OCR-extracted context.",
    sources: [],
  },
];

function App() {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState("No document uploaded yet.");
  const [uploadError, setUploadError] = useState("");
  const [selectedFile, setSelectedFile] = useState("");
  const [uploadCount, setUploadCount] = useState(0);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  const handleUpload = async (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) {
      return;
    }

    setUploading(true);
    setUploadError("");
    setUploadCount(files.length);
    setSelectedFile(
      files.length === 1 ? files[0].name : `${files.length} documents selected`,
    );
    setStatus(`Processing ${files.length} document${files.length > 1 ? "s" : ""}...`);

    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });

    try {
      const response = await fetch(`${API_BASE_URL}/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || "Upload failed.");
      }

      setStatus(
        data.message ||
          `Processed ${data.files_processed ?? files.length} document(s) into ${data.chunks_indexed ?? 0} chunks.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      setUploadError(message);
      setStatus("Upload failed.");
    } finally {
      setUploading(false);
      setUploadCount(0);
      event.target.value = "";
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || thinking) {
      return;
    }

    const userMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      sources: [],
    };

    setMessages((current) => [...current, userMessage]);
    setInput("");
    setThinking(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Request failed.");
      }

      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer,
          sources: data.sources || [],
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: error.message || "Something went wrong.",
          sources: [],
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className="min-h-screen bg-night-black bg-khaki-glow px-4 py-8 text-night-porcelain sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl flex-col rounded-[32px] border border-night-porcelain/10 bg-night-porcelain/5 shadow-glow backdrop-blur-xl">
        <header className="flex flex-col gap-4 border-b border-night-porcelain/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-night-khaki/80">
              AI Customer Support System
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-night-porcelain">
              Local RAG Assistant
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-night-porcelain/70">
              Ground answers in scanned PDFs, images, and support documents with OCR, FastAPI, LangChain, FAISS, and Ollama.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-full border border-night-porcelain/15 bg-night-porcelain/10 px-4 py-2 text-sm font-medium text-night-porcelain transition hover:bg-night-porcelain/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="h-4 w-4" />
              )}
              {uploading
                ? `Processing ${uploadCount} document${uploadCount > 1 ? "s" : ""}...`
                : "Upload Knowledge Base"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.pdf,.png,.jpg,.jpeg,.tiff,.bmp,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
              className="hidden"
              onChange={handleUpload}
            />
            <div className="text-right text-xs text-night-porcelain/65">
              <p>{status}</p>
              {uploadError && <p className="mt-1 text-red-300">{uploadError}</p>}
              <p className="mt-1 text-night-khaki/90">
                {selectedFile
                  ? `Selected file: ${selectedFile}`
                  : "Supported: scanned PDFs, images, and common office docs"}
              </p>
            </div>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col px-4 py-4 sm:px-6">
          <div className="flex-1 space-y-4 overflow-y-auto pr-1">
            {messages.map((message) => {
              const isUser = message.role === "user";

              return (
                <div
                  key={message.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-3xl rounded-3xl border px-4 py-4 shadow-lg ${
                      isUser
                        ? "border-night-khaki/40 bg-night-khaki text-night-black"
                        : "border-night-porcelain/10 bg-night-porcelain/10 text-night-porcelain backdrop-blur-xl"
                    }`}
                  >
                    <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.25em]">
                      {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                      <span>{isUser ? "You" : "Assistant"}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-7">{message.content}</p>
                    {!isUser && message.sources?.length > 0 && (
                      <p className="mt-3 text-xs text-night-khaki/90">
                        Sources: {message.sources.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {thinking && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-3 rounded-3xl border border-night-porcelain/10 bg-night-porcelain/10 px-4 py-4 text-sm text-night-porcelain backdrop-blur-xl">
                  <LoaderCircle className="h-4 w-4 animate-spin text-night-khaki" />
                  Llama 3 is generating a grounded response...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-4 flex items-center gap-3 rounded-[28px] border border-night-porcelain/10 bg-night-porcelain/5 p-3 backdrop-blur-xl"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask a customer support question based on your uploaded documents..."
              className="flex-1 bg-transparent px-3 py-2 text-sm text-night-porcelain placeholder:text-night-porcelain/40 focus:outline-none"
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-night-khaki text-night-black transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {thinking ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <SendHorizontal className="h-5 w-5" />}
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}

export default App;
